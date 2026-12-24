import { cache } from 'react'
import type { Payload } from 'payload'
import type { ContentSlugs } from './contentPaths'

export async function readPropertySlugs(payload: Payload): Promise<ContentSlugs> {
  const { docs } = await payload.find({
    collection: 'pages',
    where: { pageType: { equals: 'propertyDetails' }, _status: { equals: 'published' } },
    locale: 'all',
    fallbackLocale: false,
    depth: 0,
    limit: 1,
    draft: false,
    overrideAccess: false,
    select: { slug: true },
  })
  return (docs[0]?.slug as ContentSlugs | undefined) ?? {}
}

export const getPropertySlugs = cache(async () => {
  const { getPayload } = await import('payload')
  const { default: config } = await import('@payload-config')
  return readPropertySlugs(await getPayload({ config }))
})
