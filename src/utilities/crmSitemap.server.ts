import type { DetailSlugs } from './detailPaths'
import { createHash } from 'node:crypto'

import type { Locale } from '@/i18n/locales'
import type { PropertyListBlock } from '@/payload-types'
import { DEFAULT_PROPERTY_FILTER_OPTIONS } from '@/utilities/propertyFilterOptions.shared'
import {
  getFromCRM,
  getFromCRMContactWithQueryUsingUserKey,
  postToCRM,
} from '@/utilities/crmApi.server'
import {
  buildCRMListingQuery,
  extractCRMList,
  extractCRMTotal,
  shouldUseCRMPropertiesPost,
  unwrapCRMPropertyRecord,
} from '@/utilities/crmProperties'
import { crmListingBodyToSearchParams } from '@/utilities/crmPropertiesGetParams'
import { buildCRMProjectsSearchParams } from '@/utilities/crmProjects'
import {
  catalogTitleFields,
  resolveLocalizedCatalogHref,
  type Catalog,
} from '@/utilities/localizedCatalogHref'
import { isCRMTruthy } from '@/utilities/localizedValue'

export { resolveLocalizedCatalogHref }

export const catalogs = ['properties', 'projects'] as const

const PAGE_SIZE = 100
const PROJECTED_PROPERTY_PAGE_SIZE = 500
const MAX_CONCURRENT_PAGES = 4

export const propertySitemapSlugs = [
  'property-for-sale',
  'property-for-rent',
  'holiday-rentals',
] as const
export type PropertySitemapListing = Pick<
  PropertyListBlock,
  'listingPreset' | 'crmCity' | 'crmQueryJson'
> & {
  slug: (typeof propertySitemapSlugs)[number]
}
type CatalogSource = PropertySitemapListing | { slug: 'projects' }

async function fetchCatalogPage(source: CatalogSource, page: number) {
  const init = { signal: AbortSignal.timeout(60_000) }
  if (source.slug === 'projects') {
    return getFromCRMContactWithQueryUsingUserKey(
      'constructions',
      buildCRMProjectsSearchParams({ page, pageSize: PAGE_SIZE }),
      init,
    )
  }

  const preset = source.listingPreset
  const usePost = shouldUseCRMPropertiesPost({ preset })
  const selectSitemapFields = usePost && preset !== 'custom'
  const body = buildCRMListingQuery({
    preset,
    crmCity: source.crmCity,
    crmQueryJson: source.crmQueryJson,
    page,
    pageSize: selectSitemapFields ? PROJECTED_PROPERTY_PAGE_SIZE : PAGE_SIZE,
    sortParams: { ...DEFAULT_PROPERTY_FILTER_OPTIONS.sortOptions[0].sort, reference: 1 },
  })
  // Request totals for complete pagination. Listing pages normally suppress them.
  const query = { ...(body.query as Record<string, unknown>) }
  delete query.remove_count
  const listing = {
    ...body,
    query,
    options: selectSitemapFields
      ? { ...(body.options as Record<string, unknown>), select: sitemapPropertyFields }
      : body.options,
  }
  return usePost
    ? postToCRM('commercial_properties', listing, init)
    : getFromCRM('properties', crmListingBodyToSearchParams(listing), init)
}

async function readCatalogPage(source: CatalogSource, page: number) {
  const response = await fetchCatalogPage(source, page)
  if (!response.ok) throw new Error(`CRM ${source.slug} page ${page} failed (${response.status})`)
  const data: unknown = await response.json()
  return {
    page,
    rows: extractCRMList(data, { rejectInvalidResponse: true }),
    total: extractCRMTotal(data, 0, { ignoreCount: true }),
  }
}

// Share the request limit across sources so the short rental queries can run
// alongside the larger property feeds without increasing CRM traffic at once.
function createCatalogPageReader(): typeof readCatalogPage {
  let available = MAX_CONCURRENT_PAGES
  const waiting: (() => void)[] = []

  return async (source, page) => {
    if (available > 0) {
      available--
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve))
    }

    try {
      return await readCatalogPage(source, page)
    } finally {
      const next = waiting.shift()
      if (next) next()
      else available++
    }
  }
}

const sitemapPropertyFields = Object.fromEntries(
  [
    ...catalogTitleFields,
    '_id',
    'id',
    'reference',
    'archived',
    'sale',
    'rent',
    'urls_without_domain',
    'property_urls',
    'created_at',
    'updated_at',
    'updatedAt',
  ].map((field) => [field, 1]),
)

function formatLastModified(value: unknown): string | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  const input = typeof value === 'string' ? value.trim() : value
  if (!input) return undefined

  const epoch = Number(input)
  const date = Number.isFinite(epoch)
    ? new Date(epoch < 1_000_000_000_000 ? epoch * 1_000 : epoch)
    : new Date(input)
  if (
    Number.isFinite(date.getTime()) &&
    date.getUTCFullYear() >= 1970 &&
    date.getUTCFullYear() < 10_000
  ) {
    return date.toISOString()
  }
}

async function* readCatalogRows(source: CatalogSource, readPage: typeof readCatalogPage) {
  const pageSignatures = new Set<string>()
  let received = 0
  let expected = 0
  let lastPageSize = PAGE_SIZE

  catalogPages: for (let nextPage = 1; ; ) {
    const remainingPages = Math.ceil((expected - received) / lastPageSize)
    const batchSize = Math.min(MAX_CONCURRENT_PAGES, Math.max(1, remainingPages))
    const pages = await Promise.all(
      Array.from({ length: batchSize }, (_, index) => readPage(source, nextPage + index)),
    )
    nextPage += batchSize

    for (const { page, rows, total } of pages) {
      expected = Math.max(expected, total)
      if (!rows.length) {
        if (received < expected) {
          throw new Error(
            `CRM ${source.slug} page ${page} was empty after ${received} of ${expected} rows`,
          )
        }
        break catalogPages
      }

      const signature = createHash('sha256').update(JSON.stringify(rows)).digest('hex')
      if (pageSignatures.has(signature)) throw new Error(`CRM ${source.slug} repeated page ${page}`)
      pageSignatures.add(signature)
      received += rows.length
      lastPageSize = rows.length

      yield* rows

      if (expected > 0 && received >= expected) break catalogPages
    }
  }
}

export async function buildCatalogPaths(
  catalog: Catalog,
  locales: readonly Locale[],
  defaultLocale: Locale,
  listings: readonly PropertySitemapListing[],
  detailSlugs: DetailSlugs = {},
): Promise<Map<Locale, Map<string, string | undefined>>> {
  const paths = new Map(locales.map((locale) => [locale, new Map<string, string | undefined>()]))
  const sources: readonly CatalogSource[] =
    catalog === 'projects' ? [{ slug: 'projects' }] : listings

  const readPage = createCatalogPageReader()
  await Promise.all(
    sources.map(async (source) => {
      console.log(`Fetching CRM sitemap source: ${source.slug}`)
      const startedAt = performance.now()
      let count = 0
      for await (const raw of readCatalogRows(source, readPage)) {
        count++
        const row = unwrapCRMPropertyRecord(raw)
        if (isCRMTruthy(row.archived)) continue

        const lastmod =
          formatLastModified(row.updated_at) ??
          formatLastModified(row.updatedAt) ??
          formatLastModified(raw.updated_at) ??
          formatLastModified(raw.updatedAt)

        for (const [locale, localePaths] of paths) {
          const href = resolveLocalizedCatalogHref(catalog, row, locale, defaultLocale, detailSlugs)
          if (!href) continue

          const previous = localePaths.get(href)
          if (!localePaths.has(href) || (lastmod && (!previous || lastmod > previous))) {
            localePaths.set(href, lastmod)
          }
        }
      }
      const seconds = ((performance.now() - startedAt) / 1_000).toFixed(1)
      console.log(`Fetched ${count} CRM sitemap rows from ${source.slug} in ${seconds}s`)
    }),
  )

  return paths
}
