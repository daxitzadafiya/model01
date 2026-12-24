import { readPostListing } from './postListing'
import { cache } from 'react'
import type { DetailSlugs } from './detailPaths'
import type { Payload } from 'payload'
import type { ContentSlugs } from './contentPaths'

export async function readDetailSlugs(payload: Payload): Promise<DetailSlugs> {
  const { docs } = await payload.find({
    collection: 'pages',
    where: {
      pageType: { in: ['propertyDetails', 'projectDetails'] },
      _status: { equals: 'published' },
    },
    locale: 'all',
    fallbackLocale: false,
    depth: 0,
    limit: 2,
    draft: false,
    overrideAccess: false,
    select: { slug: true, pageType: true },
  })
  const slugs: DetailSlugs = { posts: await readPostListing(payload) }
  for (const doc of docs) {
    const kind = doc.pageType === 'projectDetails' ? 'projects' : 'properties'
    slugs[kind] = (doc.slug as ContentSlugs | undefined) ?? {}
  }
  return slugs
}

export const getDetailSlugs = cache(async () => {
  const { getPayload } = await import('payload')
  const { default: config } = await import('@payload-config')
  return readDetailSlugs(await getPayload({ config }))
})
