import { defaultLocale, type Locale } from '@/i18n/locales'

export type ContentSlugs = Partial<Record<Locale, string | null>>

export function contentPath(
  collection: 'pages' | 'posts',
  slugs: ContentSlugs | undefined,
  locale: Locale,
) {
  const slug = slugs?.[locale] || slugs?.[defaultLocale]
  if (!slug) return undefined
  if (collection === 'pages' && slug === 'home') return '/'
  return `${collection === 'posts' ? '/posts' : ''}/${encodeURIComponent(slug)}`
}
