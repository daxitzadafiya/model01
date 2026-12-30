import { defaultLocale as siteDefaultLocale } from '@/i18n/locales'
import { buildCRMLocaleCandidates } from '@/utilities/localizedValue'

export const catalogTitleFields = [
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function selectCatalogSlugFields(
  row: Record<string, unknown>,
  locale: string,
  defaultLocale: string = siteDefaultLocale,
): Record<string, unknown> {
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
  for (const field of catalogTitleFields) {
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
  return hasLocalizedUrlOrTitle ? localized : row
}
