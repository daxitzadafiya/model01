import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { defaultLocale, localeCodes } from '@/i18n/config'
import type { ContentSlugs } from '@/utilities/contentPaths'
import PostPage, { generatePostMetadata } from '@/components/PostPage'
import { redirectLegacyDetail, type LegacyDetailArgs } from '@/utilities/redirectLegacyDetail'

export async function generateMetadata({ params }: LegacyDetailArgs) {
  return generatePostMetadata(await params)
}

export async function generateStaticParams() {
  const payload = await getPayload({ config: configPromise })
  const posts = await payload.find({
    collection: 'posts',
    draft: false,
    locale: 'all',
    fallbackLocale: false,
    limit: 1000,
    overrideAccess: false,
    pagination: false,
    select: {
      slug: true,
    },
  })

  return posts.docs.flatMap((doc) => {
    const slugs = doc.slug as ContentSlugs | undefined
    return localeCodes.flatMap((locale) => {
      const slug = slugs?.[locale] || slugs?.[defaultLocale]
      return slug ? [{ locale, slug }] : []
    })
  })
}

export default async function LegacyPostPage(args: LegacyDetailArgs) {
  await redirectLegacyDetail('posts', args)
  return <PostPage {...await args.params} />
}
