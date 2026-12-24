import { detailBase } from './detailPaths'
import { defaultLocale, type Locale } from '@/i18n/locales'

export type ContentSlugs = Partial<Record<Locale, string | null>>

export function contentPath(
  collection: 'pages' | 'posts',
  slugs: ContentSlugs | undefined,
  locale: Locale,
  postSections?: ContentSlugs,
) {
  const slug = slugs?.[locale] || slugs?.[defaultLocale]
  if (!slug) return undefined
  if (collection === 'pages' && slug === 'home') return '/'
  return collection === 'posts'
    ? postPath(slug, locale, postSections)
    : `/${encodeURIComponent(slug)}`
}

export function postPath(slug: string, locale: Locale, posts?: ContentSlugs) {
  const section = detailBase({ posts }, locale, 'posts')
  return `/${encodeURIComponent(section)}/${encodeURIComponent(slug)}`
}
