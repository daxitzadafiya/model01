import type { Payload } from 'payload'
import { cache } from 'react'
import { defaultLocale } from '@/i18n/locales'
import type { ContentSlugs } from './contentPaths'

// Match Intellegal: a home-page feed must never own article URLs.
export const readPostListing = cache(async (payload: Payload): Promise<ContentSlugs> => {
  const { docs } = await payload.find({
    collection: 'pages',
    locale: 'all',
    fallbackLocale: false,
    draft: false,
    depth: 0,
    overrideAccess: false,
    pagination: false,
    sort: 'createdAt',
    where: {
      _status: { equals: 'published' },
      pageType: { not_in: ['propertyDetails', 'projectDetails'] },
      'layout.blockType': { equals: 'blogPostsBlock' },
    },
    select: { slug: true },
  })
  for (const doc of docs) {
    const slugs = doc.slug as ContentSlugs | undefined
    if (slugs && slugs[defaultLocale] !== 'home') return slugs
  }
  return {}
})
