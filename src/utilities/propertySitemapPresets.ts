import type { Payload } from 'payload'
import type { PropertyListBlock } from '@/payload-types'

const presets = ['forSale', 'forRent', 'forHoliday'] as const
export type PropertySitemapPreset = (typeof presets)[number]

export async function getPropertySitemapPresets(payload: Payload): Promise<PropertySitemapPreset[]> {
  const sources = new Map<PropertyListBlock['listingPreset'], Set<string>>()
  for (let page = 1; ; page++) {
    const result = await payload.find({
      collection: 'pages',
      draft: false,
      overrideAccess: false,
      depth: 0,
      page,
      limit: 100,
      sort: 'id',
      select: { slug: true, layout: true },
      where: { _status: { equals: 'published' } },
    })

    for (const doc of result.docs) {
      for (const block of doc.layout ?? []) {
        if (block.blockType !== 'propertyListBlock') continue
        const preset = block.listingPreset ?? 'forSale'
        const pages = sources.get(preset) ?? new Set<string>()
        pages.add(doc.slug ? `/${doc.slug}` : `page ID ${doc.id}`)
        sources.set(preset, pages)
      }
    }
    if (!result.hasNextPage) break
  }

  const found = presets.filter((preset) => sources.has(preset))
  if (!found.length) throw new Error('No published sale, rent or holiday rental blocks found')
  for (const preset of found) {
    const pages = sources.get(preset)
    if (pages) {
      console.log(`Published sitemap pages [${preset}]: ${[...pages].join(', ')}`)
    }
  }
  return found
}
