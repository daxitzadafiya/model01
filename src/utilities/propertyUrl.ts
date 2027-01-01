import { defaultDetailSlugs } from './detailPaths'
import type { Locale } from '@/i18n/config'
import { isLocale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'
import {
  buildCRMLocaleCandidates,
  getCRMLocalizedTextForLocale,
  getLocalizedText,
  isCRMTruthy,
} from '@/utilities/localizedValue'

export type PropertyListingMode = 'sale' | 'rent'

type LocalizedUrlMap = Record<string, string>

type PropertyUrlMaps = {
  urlsWithoutDomain?: Record<string, LocalizedUrlMap>
  propertyUrls?: Record<string, LocalizedUrlMap>
}

const PROPERTY_URL_KEYS = {
  sale: 'sale_url',
  rent: 'rent_url',
} as const

const PROPERTY_DETAILS_PATH = '/' + defaultDetailSlugs.properties
const PROJECT_DETAILS_PATH = '/' + defaultDetailSlugs.projects

/** Extract numeric CRM reference from a URL slug (e.g. `luxury-villa-in-calpe_618268` → `618268`). */
export function extractReferenceFromSlug(slug: string): string {
  const segment = decodeURIComponent(slug).split('?')[0]?.split('/').pop() ?? slug
  const match = segment.match(/_(\d+)$/)
  if (match) return match[1]
  return segment.replace(/^_/, '').trim()
}

function readPropertyUrlMaps(property: Record<string, unknown>): PropertyUrlMaps {
  const urlsWithoutDomain = property.urls_without_domain
  const propertyUrls = property.property_urls

  return {
    urlsWithoutDomain:
      urlsWithoutDomain &&
      typeof urlsWithoutDomain === 'object' &&
      !Array.isArray(urlsWithoutDomain)
        ? (urlsWithoutDomain as Record<string, LocalizedUrlMap>)
        : undefined,
    propertyUrls:
      propertyUrls && typeof propertyUrls === 'object' && !Array.isArray(propertyUrls)
        ? (propertyUrls as Record<string, LocalizedUrlMap>)
        : undefined,
  }
}

function pickLocalizedUrlValue(
  urlMap: LocalizedUrlMap | undefined,
  locale: string,
): string | undefined {
  if (!urlMap || typeof urlMap !== 'object') return undefined

  const candidates = buildCRMLocaleCandidates(locale)
  const entries = Object.entries(urlMap)

  for (const candidate of candidates) {
    const direct = urlMap[candidate]
    if (typeof direct === 'string' && direct.trim()) return direct.trim()

    const match = entries.find(([key]) => key.toLowerCase() === candidate.toLowerCase())
    if (match && typeof match[1] === 'string' && match[1].trim()) {
      return match[1].trim()
    }
  }

  const fallback = urlMap.en ?? urlMap.EN
  return typeof fallback === 'string' && fallback.trim() ? fallback.trim() : undefined
}

function normalizeCrmUrlPath(value: string): string {
  const trimmed = value.trim().split('?')[0] ?? ''
  if (!trimmed) return ''

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const pathname = new URL(trimmed).pathname
      return pathname.replace(/^\/+/, '')
    } catch {
      return trimmed
    }
  }

  return trimmed.replace(/^\/+/, '')
}

function extractSlugFromCrmPath(path: string): string | undefined {
  const normalized = normalizeCrmUrlPath(path)
  if (!normalized) return undefined

  const slug = normalized.split('/').filter(Boolean).pop()
  return slug || undefined
}

function isBareReferenceSlug(slug: string): boolean {
  return /^_\d+$/.test(slug)
}

/** Listing rows from Optima are often `{ property: { ... } }` without top-level identity fields. */
function ensureFlatPropertyRecord(property: Record<string, unknown>): Record<string, unknown> {
  const nested = property.property
  if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return property

  const inner = nested as Record<string, unknown>
  const hasTopLevelIdentity =
    property.reference != null || property._id != null || property.id != null
  const hasNestedIdentity = inner.reference != null || inner._id != null || inner.id != null

  if (hasNestedIdentity && !hasTopLevelIdentity) return inner

  return property
}

function pickPropertyReference(property: Record<string, unknown>): string | undefined {
  const referenceRaw = property.reference ?? property.id
  if (typeof referenceRaw === 'number' && Number.isFinite(referenceRaw)) {
    return String(referenceRaw)
  }
  if (typeof referenceRaw === 'string' && referenceRaw.trim()) {
    return referenceRaw.trim()
  }
  return undefined
}

// Projects retain their separate title-first, ASCII-only slug rules.
function projectTitleSlug(property: Record<string, unknown>, locale: string): string | undefined {
  const reference = pickPropertyReference(property)
  if (!reference) return undefined

  // Check perma_link (language-wise, no fallback to other languages)
  const permaLink = getCRMLocalizedTextForLocale(property.perma_link, locale).trim()
  if (permaLink) {
    const slug = permaLink
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (slug) return `${slug}_${reference}`
  }
   // Fall back to title (language-wise, no fallback to other languages)
   const title = getCRMLocalizedTextForLocale(property.title, locale).trim()
   if (title) {
     const slug = title
       .normalize('NFKD')
       .replace(/[\u0300-\u036f]/g, '')
       .toLowerCase()
       .replace(/[^a-z0-9]+/g, '-')
       .replace(/^-+|-+$/g, '')
     if (slug) return `${slug}_${reference}`
   }
 
   // Final fallback to reference only
   return `_${reference}`
}

function getLocalizedUrlPath(
  maps: PropertyUrlMaps,
  locale: string,
  mode: PropertyListingMode,
): string | undefined {
  const urlKey = PROPERTY_URL_KEYS[mode]

  const pathWithoutDomain = pickLocalizedUrlValue(maps.urlsWithoutDomain?.[urlKey], locale)
  if (pathWithoutDomain) return normalizeCrmUrlPath(pathWithoutDomain)

  const fullUrl = pickLocalizedUrlValue(maps.propertyUrls?.[urlKey], locale)
  if (fullUrl) return normalizeCrmUrlPath(fullUrl)

  return undefined
}

/** Prefer sale URL slug when property is for sale, otherwise rent URL slug. */
export function resolvePropertyListingMode(property: Record<string, unknown>): PropertyListingMode {
  if (isCRMTruthy(property.sale)) return 'sale'
  if (isCRMTruthy(property.rent)) return 'rent'
  return 'sale'
}

function getProjectUrlSlug(
  property: Record<string, unknown>,
  locale: string,
  mode: PropertyListingMode = 'sale',
): string | undefined {
  const maps = readPropertyUrlMaps(property)
  const primaryPath = getLocalizedUrlPath(maps, locale, mode)
  const primarySlug = primaryPath ? extractSlugFromCrmPath(primaryPath) : undefined

  if (primarySlug && !isBareReferenceSlug(primarySlug)) {
    return primarySlug
  }

  const alternateMode: PropertyListingMode = mode === 'sale' ? 'rent' : 'sale'
  const alternatePath = getLocalizedUrlPath(maps, locale, alternateMode)
  const alternateSlug = alternatePath ? extractSlugFromCrmPath(alternatePath) : undefined

  if (alternateSlug && !isBareReferenceSlug(alternateSlug)) {
    return alternateSlug
  }

  return undefined
}

function localizeDetailHref(href: string, locale: string): string {
  return isLocale(locale) ? withLocalePrefix(href, locale as Locale) : href
}

const propertyIn: Record<Locale, string> = {
  en: 'in',
  de: 'in',
  el: 'σε',
  fr: 'à',
  es: 'en',
  it: 'a',
  nl: 'in',
  fi: 'kohteessa',
  ru: 'в',
  pl: 'w',
  uk: 'у',
  ro: 'în',
  tr: 'içinde',
  hu: 'itt',
  sv: 'i',
  cs: 'v',
  pt: 'em',
  sr: 'u',
  bg: 'в',
  hr: 'u',
  da: 'i',
}

function propertySlugText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

/** Resolve the entire property segment in one language and one listing mode. */
export function getPropertyDetailSlug(
  property: Record<string, unknown>,
  locale: string,
  mode: PropertyListingMode = resolvePropertyListingMode(property),
): string | undefined {
  let reference = pickPropertyReference(property)
  const localized = (value: unknown) =>
    typeof value === 'string' ? '' : getCRMLocalizedTextForLocale(value, locale)
  const sale = mode === 'sale'
  const permalink = localized(sale ? property.perma_link : property.rental_perma_link)
  const maps = readPropertyUrlMaps(property)
  const urlKey = PROPERTY_URL_KEYS[mode]

  for (const source of [
    permalink,
    localized(maps.urlsWithoutDomain?.[urlKey]),
    localized(maps.propertyUrls?.[urlKey]),
  ]) {
    if (!source) continue
    const path = source.match(/^\[.*\]\((.*)\)$/)?.[1] ?? source
    const segment = extractSlugFromCrmPath(path.split('#')[0])
    if (!segment) continue
    let slug: string
    try {
      slug = decodeURIComponent(segment)
    } catch {
      continue
    }
    if (isBareReferenceSlug(slug)) {
      reference ??= slug.slice(1)
      continue
    }
    const suffix = slug.match(/_([0-9]+)$/)?.[1]
    const name = suffix ? slug.slice(0, -suffix.length - 1) : slug
    const normalized = propertySlugText(name)
    if (!normalized) continue
    const prefix = /^[\p{L}\p{M}\p{N}_-]+$/u.test(name) ? name : normalized
    const ref = suffix ?? reference
    if (ref) return `${prefix}_${ref}`
  }

  if (!reference) return undefined
  const title = propertySlugText(localized(sale ? property.title : property.rental_title))
  if (title) return `${title}_${reference}`

  const type = propertySlugText(localized(property.type_one_value))
  const location = propertySlugText(localized(property.location_value))
  const language = locale.toLowerCase().split(/[-_]/)[0]
  if (type && location && isLocale(language)) {
    return `${type}-${propertySlugText(propertyIn[language])}-${location}_${reference}`
  }
  return `_${reference}`
}

export function resolvePropertyDetailHref(
  property: Record<string, unknown>,
  locale: string,
  options?: { listingMode?: PropertyListingMode },
): string | undefined {
  const slug = getPropertyDetailSlug(
    ensureFlatPropertyRecord(property),
    locale,
    options?.listingMode,
  )
  if (!slug) return undefined
  return localizeDetailHref(`${PROPERTY_DETAILS_PATH}/${encodeURIComponent(slug)}`, locale)
}

/**
 * Public project href — `/{locale}/project-details/{slug}_{id}`.
 * Uses perma_link / title + numeric reference when CRM sale_url maps are absent.
 */
export function resolveProjectDetailHref(
  property: Record<string, unknown>,
  locale: string,
): string | undefined {
  const flatProperty = ensureFlatPropertyRecord(property)

  const slug = projectTitleSlug(flatProperty, locale) ?? getProjectUrlSlug(flatProperty, locale)
  const reference = pickPropertyReference(flatProperty)
  if (!slug && !reference) return undefined
  const segment = slug ? encodeURIComponent(slug) : `_${reference}`
  return localizeDetailHref(`${PROJECT_DETAILS_PATH}/${segment}`, locale)
}

export { PROJECT_DETAILS_PATH, PROPERTY_DETAILS_PATH }
