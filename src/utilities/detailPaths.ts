import { defaultLocale, isLocale, type Locale } from '@/i18n/config'
import type { ContentSlugs } from './contentPaths'

export const defaultDetailSlugs = {
  properties: 'property-details',
  projects: 'project-details',
  posts: 'posts',
}
export type DetailKind = keyof typeof defaultDetailSlugs
export type DetailSlugs = Partial<Record<DetailKind, ContentSlugs>>

export function validDetailSlug(value: string, kind: DetailKind) {
  return (
    /^[\p{L}\p{M}\p{N}_-]+$/u.test(value) &&
    !isLocale(value) &&
    !['home', 'search', 'download'].includes(value) &&
    !Object.entries(defaultDetailSlugs).some(([other, slug]) => other !== kind && value === slug)
  )
}

export function detailBase(slugs: DetailSlugs, locale: Locale, kind: DetailKind) {
  const slug = slugs[kind]?.[locale] || (kind === 'posts' && slugs.posts?.[defaultLocale])
  return slug && validDetailSlug(slug, kind) ? slug : defaultDetailSlugs[kind]
}

// Prefer a direct match. A visitor may change only the language prefix.
export function detailKindForParent(parent: string, locale: Locale, slugs: DetailSlugs) {
  let decoded: string
  try {
    decoded = decodeURIComponent(parent).normalize('NFC')
  } catch {
    return undefined
  }
  const kinds: DetailKind[] = ['properties', 'projects', 'posts']
  const direct = kinds.find(
    (kind) =>
      detailBase(slugs, locale, kind).normalize('NFC') === decoded ||
      defaultDetailSlugs[kind] === decoded,
  )
  if (direct) return direct
  const aliases = kinds.filter(
    (kind) =>
      validDetailSlug(decoded, kind) &&
      Object.values(slugs[kind] ?? {}).some((value) => value?.normalize('NFC') === decoded),
  )
  return aliases.length === 1 ? aliases[0] : undefined
}

export function localizedDetailHref(href: string, slugs: DetailSlugs, target?: Locale) {
  const [, locale, parent, ...rest] = href.split('/')
  if (!isLocale(locale) || !rest.length) return href
  const kind = detailKindForParent(parent, locale, slugs)
  if (!kind) return href
  const next = target ?? locale
  return `/${next}/${encodeURIComponent(detailBase(slugs, next, kind))}/${rest.join('/')}`
}

function readCatalogDetail(path: string, slugs: DetailSlugs) {
  const [, locale, parent, slug, ...extra] = path.split('/')
  if (!isLocale(locale) || !parent || !slug || extra.length) return undefined
  const kind = detailKindForParent(parent, locale, slugs)
  if (kind !== 'properties' && kind !== 'projects') return undefined
  return { locale, kind, slug, reference: slug.match(/_(\d+)$/)?.[1] ?? slug }
}

/**
 * Accept an alternate-language path only when it points at the same property or
 * project as the current path. A locale without a translated title uses a bare
 * reference slug (`_${reference}`) and is a valid alternate.
 */
export function matchCatalogDetailAlternate(
  currentPath: string,
  alternatePath: string,
  slugs: DetailSlugs,
  target: Locale,
) {
  const current = readCatalogDetail(currentPath, slugs)
  const alternate = readCatalogDetail(alternatePath, slugs)
  if (!current || !alternate) return undefined
  if (alternate.locale !== target || alternate.kind !== current.kind) return undefined
  if (alternate.reference !== current.reference) return undefined
  return alternatePath
}
