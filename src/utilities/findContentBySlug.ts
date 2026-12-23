import type { Payload } from 'payload'

import { defaultLocale, localeCodes, type Locale } from '@/i18n/locales'
import type { ContentSlugs } from './contentPaths'

type Options = {
  payload: Payload
  locale: Locale
  slug: string
  draft: boolean
}

export async function findContentBySlug<C extends 'pages' | 'posts'>(
  collection: C,
  { payload, locale, slug, draft }: Options,
) {
  const access = { collection, draft, overrideAccess: draft }
  const read = {
    ...access,
    locale,
    limit: 1,
    pagination: false,
    ...(collection === 'posts' ? { depth: 2 } : {}),
  }
  const where = { slug: { equals: slug } }
  const direct = await payload.find({ ...read, where })
  if (direct.docs[0]) return direct.docs[0]

  // A visitor may change only the language prefix. Resolve the original
  // document by ID, then read its content and relationships in the URL locale.
  const matches = await payload.find({
    collection: collection as 'pages' | 'posts',
    draft,
    overrideAccess: draft,
    locale: 'all',
    fallbackLocale: false,
    depth: 0,
    limit: localeCodes.length,
    select: { slug: true },
    where,
  })
  const id = resolveSlugAlias(matches.docs, slug)
  if (id == null) return null

  const localized = await payload.find({ ...read, where: { id: { equals: id } } })
  return localized.docs[0] ?? null
}

export function resolveSlugAlias(
  docs: { id: number; slug?: string | ContentSlugs | null }[],
  slug: string,
) {
  // Slugs are unique per language. Prefer English on a collision and never
  // guess between multiple documents sharing another language's slug.
  const english = docs.find(
    (doc) => typeof doc.slug === 'object' && doc.slug?.[defaultLocale] === slug,
  )
  return english?.id ?? (docs.length === 1 ? docs[0].id : undefined)
}
