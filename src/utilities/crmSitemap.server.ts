import type { ContentSlugs } from './contentPaths'
import { localizedPropertyHref } from './propertyPaths'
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
import {
  buildCRMProjectsSearchParams,
  mapConstructionToPropertyRecord,
} from '@/utilities/crmProjects'
import { buildCRMLocaleCandidates, isCRMTruthy } from '@/utilities/localizedValue'
import { resolveProjectDetailHref, resolvePropertyDetailHref } from '@/utilities/propertyUrl'

export const catalogs = ['properties', 'projects'] as const
type Catalog = (typeof catalogs)[number]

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

const titleFields = [
  'sale_title',
  'title',
  'project_name',
  'perma_link',
  'rental_title',
  'rent_title',
  'property_name',
  'name',
  'display_name',
]

const sitemapPropertyFields = Object.fromEntries(
  [
    ...titleFields,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function resolveLocalizedCatalogHref(
  catalog: Catalog,
  row: Record<string, unknown>,
  locale: Locale,
  defaultLocale: Locale,
  propertySlugs: ContentSlugs = {},
): string | undefined {
  const keys = new Set(buildCRMLocaleCandidates(locale, false).map((key) => key.toLowerCase()))
  const matches = (value: unknown) =>
    isRecord(value)
      ? Object.fromEntries(
          Object.entries(value).filter(
            ([key, text]) =>
              keys.has(key.toLowerCase().replace(/-/g, '_')) &&
              typeof text === 'string' &&
              text.trim(),
          ),
        )
      : {}

  const localized = { ...row }
  let hasLocalizedUrlOrTitle = false
  for (const field of titleFields) {
    const value = row[field]
    const translated = matches(value)
    if (Object.keys(translated).length) {
      localized[field] = translated
      hasLocalizedUrlOrTitle = true
    } else {
      const shared = locale === defaultLocale && typeof value === 'string' && value.trim()
      localized[field] = shared ? value : undefined
      if (shared) hasLocalizedUrlOrTitle = true
    }
  }

  for (const field of ['urls_without_domain', 'property_urls']) {
    const maps = row[field]
    if (!isRecord(maps)) continue
    const sale = matches(maps.sale_url)
    const rent = matches(maps.rent_url)
    localized[field] = { sale_url: sale, rent_url: rent }
    if (Object.keys(sale).length || Object.keys(rent).length) hasLocalizedUrlOrTitle = true
  }

  // Detail pages can serve the same CRM record under every enabled locale.
  // Give translated slugs priority and let the public resolver handle missing translations.
  const record = hasLocalizedUrlOrTitle ? localized : row
  if (catalog === 'properties') {
    const href = resolvePropertyDetailHref(record, locale)
    return href && localizedPropertyHref(href, propertySlugs)
  }
  return resolveProjectDetailHref(mapConstructionToPropertyRecord(record, locale), locale)
}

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
  propertySlugs: ContentSlugs = {},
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
          const href = resolveLocalizedCatalogHref(catalog, row, locale, defaultLocale, propertySlugs)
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
