import { readPostListing } from './postListing'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { cache } from 'react'
import { localeCodes, type Locale } from '@/i18n/locales'
import { contentPath, type ContentSlugs } from './contentPaths'

export const getContentPaths = cache(async (collection: 'pages' | 'posts', id: number) => {
  const payload = await getPayload({ config: configPromise })
  const result = await payload.find({
    collection,
    depth: 0,
    locale: 'all',
    fallbackLocale: false,
    overrideAccess: false,
    limit: 1,
    select: { slug: true },
    where: { id: { equals: id } },
  })
  const slugs = result.docs[0]?.slug as ContentSlugs | undefined
  const sections = collection === 'posts' ? await readPostListing(payload) : undefined
  const paths: Partial<Record<Locale, string>> = {}
  for (const locale of localeCodes) {
    const path = contentPath(collection, slugs, locale, sections)
    if (path) paths[locale] = path
  }
  return paths
})
