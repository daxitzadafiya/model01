import { defaultLocale, localeCodes, type Locale } from '@/i18n/locales'
import { unwrapCRMPropertyRecord } from '@/utilities/crmProperties'
import { mapConstructionToPropertyRecord } from '@/utilities/crmProjects'
import { localizedDetailHref, type DetailSlugs } from '@/utilities/detailPaths'
import { isRecord, selectCatalogSlugFields } from './catalogSlugFields'
import {
  extractReferenceFromSlug,
  resolveProjectDetailHref,
  resolvePropertyDetailHref,
  type PropertyListingMode,
} from '@/utilities/propertyUrl'

export { catalogTitleFields } from './catalogSlugFields'

export type Catalog = 'properties' | 'projects'
export type CatalogDetailPaths = Partial<Record<Locale, string>>

export function resolveLocalizedCatalogHref(
  catalog: Catalog,
  row: Record<string, unknown>,
  locale: Locale,
  defaultLocale: Locale,
  detailSlugs: DetailSlugs = {},
  listingMode?: PropertyListingMode,
): string | undefined {
  const href =
    catalog === 'properties'
      ? resolvePropertyDetailHref(row, locale, { listingMode })
      : resolveProjectDetailHref(
          mapConstructionToPropertyRecord(
            selectCatalogSlugFields(row, locale, defaultLocale),
            locale,
          ),
          locale,
        )
  return href && localizedDetailHref(href, detailSlugs)
}

/**
 * Per-locale detail paths for the language switcher. When no title is available in a
 * locale, the slug is a bare reference (`_${reference}`) — without any title prefix
 * carried over from other languages.
 */
export function buildCatalogDetailPaths(
  catalog: Catalog,
  record: Record<string, unknown>,
  reference: string,
  listingMode?: PropertyListingMode,
): CatalogDetailPaths {
  // Mapped project records carry a `name` flattened for one locale; use the source row.
  const row =
    catalog === 'projects' && isRecord(record._raw) ? unwrapCRMPropertyRecord(record._raw) : record

  const paths: CatalogDetailPaths = {}
  for (const locale of localeCodes) {
    const href = resolveLocalizedCatalogHref(catalog, row, locale, defaultLocale, {}, listingMode)
    if (!href) continue
    const slug = href.split('/').pop() ?? ''
    if (extractReferenceFromSlug(slug) !== reference) continue
    paths[locale] = href
  }
  return paths
}
