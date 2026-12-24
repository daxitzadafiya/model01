import { readDetailSlugs } from '@/utilities/getDetailSlugs'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import 'dotenv/config'
import { getServerSideSitemap, type ISitemapField } from 'next-sitemap'
import { getPayload, type Payload } from 'payload'

import { contentPath, type ContentSlugs } from '@/utilities/contentPaths'
import { getSiteContentLocales } from '@/i18n/getSiteContentLocales'
import { getSiteDefaultLocale } from '@/i18n/getSiteDefaultLocale'
import type { Locale } from '@/i18n/locales'
import { getOptimaCrmSettings } from '@/settings/optimaCrm/server'
import {
  buildCatalogPaths,
  catalogs,
  propertySitemapSlugs,
  type PropertySitemapListing,
} from '@/utilities/crmSitemap.server'
import {
  buildSitemapIndex,
  getSitemapSnapshotPath,
  sitemapFilePattern,
} from '@/utilities/sitemapSnapshots'

const siteUrlInput =
  process.env.NEXT_PUBLIC_SERVER_URL ||
  'https://model01.optimasit.com/'
const siteUrl = new URL(
  /^https?:\/\//i.test(siteUrlInput) ? siteUrlInput : `https://${siteUrlInput}`,
).origin

async function getContentEntries(
  payload: Payload,
  collection: 'pages' | 'posts',
  locales: readonly Locale[],
  postSections?: ContentSlugs,
): Promise<Map<Locale, ISitemapField[]>> {
  const entries = new Map(locales.map((locale) => [locale, [] as ISitemapField[]]))

  for (let page = 1; ; page++) {
    const result = await payload.find({
      collection,
      locale: 'all',
      fallbackLocale: false,
      page,
      draft: false,
      overrideAccess: false,
      depth: 0,
      limit: 250,
      sort: 'id',
      where: { _status: { equals: 'published' }, ...(collection === 'pages' ? { pageType: { not_in: ['propertyDetails', 'projectDetails'] } } : {}) },
      select: { slug: true, updatedAt: true },
    })

    for (const doc of result.docs) {
      for (const [locale, localeEntries] of entries) {
        const path = contentPath(collection, doc.slug as ContentSlugs | undefined, locale, postSections)
        if (!path) continue
        const suffix = path === '/' ? '' : path
        localeEntries.push({ loc: `${siteUrl}/${locale}${suffix}`, lastmod: doc.updatedAt })
      }
    }

    if (!result.hasNextPage) return entries
  }
}

async function prepareSitemap(filename: string, entries: ISitemapField[]) {
  if (entries.length > 50_000) throw new Error(`${filename} exceeds the sitemap URL limit`)
  const xml = await (await getServerSideSitemap(entries)).text()
  if (Buffer.byteLength(xml) > 52_428_800) {
    throw new Error(`${filename} exceeds the sitemap size limit`)
  }

  return { filename, xml, count: entries.length }
}

async function writeSnapshot(filename: string, contents: string) {
  const target = getSitemapSnapshotPath(filename)
  const existing = await readFile(target, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return undefined
  })
  if (existing === contents) return

  const temporary = `${target}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, contents, { flag: 'wx' })
    await rename(temporary, target)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function getPropertySitemapListings(payload: Payload): Promise<PropertySitemapListing[]> {
  const { docs } = await payload.find({
    collection: 'pages',
    draft: false,
    overrideAccess: false,
    depth: 0,
    pagination: false,
    select: { slug: true, layout: true },
    where: {
      slug: { in: [...propertySitemapSlugs] },
      _status: { equals: 'published' },
    },
  })

  return propertySitemapSlugs.flatMap((slug) => {
    const page = docs.find((doc) => doc.slug === slug)
    const blocks = page?.layout?.filter((block) => block.blockType === 'propertyListBlock')
    if (!blocks?.length) throw new Error(`Published /${slug} is missing a Property List block`)

    return blocks.flatMap(({ listingPreset, crmCity, crmQueryJson }) => {
      const preset = listingPreset ?? 'forSale'
      if (preset === 'favorites' || preset === 'projects') {
        throw new Error(`/${slug} has an unsupported property sitemap preset: ${preset}`)
      }
      if (preset === 'cityWise' && (crmCity == null || !Number.isFinite(Number(crmCity)))) {
        return []
      }
      return [{ slug, listingPreset: preset, crmCity, crmQueryJson }]
    })
  })
}

async function refreshSitemaps() {
  const { default: config } = await import('@payload-config')
  const payload = await getPayload({ config, disableOnInit: true })

  try {
    const [siteLocales, defaultLocale, detailSlugs] = await Promise.all([
      getSiteContentLocales(payload),
      getSiteDefaultLocale(payload),
      readDetailSlugs(payload),
    ])
    const locales = [...new Set(siteLocales)]
    const files: Awaited<ReturnType<typeof prepareSitemap>>[] = []

    for (const collection of ['pages', 'posts'] as const) {
      const content = await getContentEntries(payload, collection, locales, detailSlugs.posts)
      for (const [locale, entries] of content) {
        files.push(await prepareSitemap(`sitemap-${collection}-${locale}.xml`, entries))
      }
    }

    const [listings] = await Promise.all([
      getPropertySitemapListings(payload),
      getOptimaCrmSettings(),
    ])
    for (const catalog of catalogs) {
      const paths = await buildCatalogPaths(catalog, locales, defaultLocale, listings, detailSlugs)
      for (const [locale, localePaths] of paths) {
        const entries = [...localePaths.keys()].sort().map(
          (path): ISitemapField => ({
            loc: new URL(path, siteUrl).href,
            lastmod: localePaths.get(path),
            changefreq: 'weekly',
          }),
        )
        files.push(await prepareSitemap(`sitemap-${catalog}-${locale}.xml`, entries))
      }
    }

    const indexEntries: { loc: string; lastmod: string }[] = []
    const directory = dirname(getSitemapSnapshotPath('sitemap.xml'))
    await mkdir(directory, { recursive: true })
    for (const { filename, xml, count } of files) {
      await writeSnapshot(filename, xml)
      const { mtime } = await stat(getSitemapSnapshotPath(filename))
      indexEntries.push({ loc: `${siteUrl}/${filename}`, lastmod: mtime.toISOString() })
      console.log(`Refreshed ${filename} with ${count} URLs`)
    }
    await writeSnapshot('sitemap.xml', buildSitemapIndex(indexEntries))

    const currentFiles = new Set(files.map(({ filename }) => filename))
    for (const filename of await readdir(directory)) {
      if (sitemapFilePattern.test(filename) && !currentFiles.has(filename)) {
        await rm(getSitemapSnapshotPath(filename), { force: true })
      }
    }
  } finally {
    try {
      await payload.destroy()
    } finally {
      const client = payload.db.client
      if (client && 'close' in client && typeof client.close === 'function') client.close()
    }
  }
}

try {
  console.log('Preparing sitemap refresh...')
  await refreshSitemaps()
  // This command owns the process. Exit after cleanup and flushing output so open HTTP
  // connections from the CRM requests cannot keep the command running.
  process.stdout.write('Sitemap refresh complete.\n', () => process.exit(0))
} catch (error) {
  console.error('Sitemap refresh failed', error)
  process.stderr.write('', () => process.exit(1))
}
