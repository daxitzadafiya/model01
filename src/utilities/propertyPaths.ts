import { isLocale, type Locale } from '@/i18n/config'
import type { ContentSlugs } from './contentPaths'

export const defaultPropertySlug = 'property-details'

export function validPropertySlug(value: string) {
  return (
    /^[\p{L}\p{M}\p{N}_-]+$/u.test(value) &&
    !isLocale(value) &&
    !['home', 'project-details', 'posts', 'search', 'download'].includes(value)
  )
}

export function propertyBase(slugs: ContentSlugs, locale: Locale) {
  const slug = slugs[locale]
  return slug && validPropertySlug(slug) ? slug : defaultPropertySlug
}

// Only replace the parent segment. Preserve CRM encoding, listing context and booking dates.
export function localizedPropertyHref(href: string, slugs: ContentSlugs, target?: Locale) {
  const [, locale, parent, ...rest] = href.split('/')
  if (!isLocale(locale) || !rest.length) return href
  const current = propertyBase(slugs, locale)
  if (
    parent !== defaultPropertySlug &&
    parent !== current &&
    parent !== encodeURIComponent(current)
  )
    return href
  const next = target ?? locale
  return `/${next}/${encodeURIComponent(propertyBase(slugs, next))}/${rest.join('/')}`
}
