import type { Metadata } from 'next'

import { RelatedPosts } from '@/blocks/RelatedPosts/Component'
import { PayloadRedirects } from '@/components/PayloadRedirects'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { draftMode } from 'next/headers'
import React, { cache } from 'react'

import type { Post } from '@/payload-types'

import { PostBody } from '@/heros/PostBody'
import { PostHero } from '@/heros/PostHero'
import { generateMeta } from '@/utilities/generateMeta'
import type { LanguageMenuItem, Locale } from '@/i18n/config'
import { localeCodes } from '@/i18n/config'
import { getActiveLocale } from '@/i18n/getLanguageMenu'
import { LivePreviewListener } from '@/components/LivePreviewListener'
import { t } from '@/utilities/translate'

export async function generateStaticParams() {
  const payload = await getPayload({ config: configPromise })
  const posts = await payload.find({
    collection: 'posts',
    draft: false,
    limit: 1000,
    overrideAccess: false,
    pagination: false,
    select: {
      slug: true,
    },
  })

  return localeCodes.flatMap((locale) =>
    posts.docs.map(({ slug }) => ({
      locale,
      slug,
    })),
  )
}

type Args = {
  params: Promise<{
    locale: string
    slug?: string
  }>
}

export default async function Post({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const params = await paramsPromise
  const { locale } = await getActiveLocale(params.locale)
  const { slug = '' } = params
  const decodedSlug = decodeURIComponent(slug)
  const url = '/posts/' + decodedSlug
  const post = await queryPostBySlug({ slug: decodedSlug, locale })

  if (!post) return <PayloadRedirects url={url} locale={locale} />

  const [authorLabel, datePublishedLabel, relatedPostsTitle, readMoreLabel, backLabel] =
    await Promise.all([
      t('post.authorLabel', locale, 'Author'),
      t('post.datePublishedLabel', locale, 'Date Published'),
      t('post.relatedPostsTitle', locale, 'Related Articles'),
      t('blog.readMore', locale, 'Read More'),
      t('post.backToBlog', locale, 'Back to Blog'),
    ])

  const relatedPosts = post.relatedPosts?.filter(
    (relatedPost): relatedPost is Post => typeof relatedPost === 'object',
  )

  return (
    <article className="bg-surface-sand">
      <PayloadRedirects disableNotFound url={url} locale={locale} />

      {draft && <LivePreviewListener />}

      <PostHero
        post={post}
        authorLabel={authorLabel}
        datePublishedLabel={datePublishedLabel}
        backLabel={backLabel}
      />

      <PostBody content={post.content} />

      {relatedPosts && relatedPosts.length > 0 && (
        <RelatedPosts docs={relatedPosts} readMoreLabel={readMoreLabel} title={relatedPostsTitle} />
      )}
    </article>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const params = await paramsPromise
  const { locale, languageMenu } = await getActiveLocale(params.locale)
  const { isEnabled: draft } = await draftMode()
  const { slug = '' } = params
  const decodedSlug = decodeURIComponent(slug)
  const post = await queryPostBySlug({ slug: decodedSlug, locale })

  const publishedLanguages: LanguageMenuItem[] = []
  if (post && !draft) {
    const payload = await getPayload({ config: configPromise })
    const { docs } = await payload.find({
      collection: 'posts',
      depth: 0,
      draft: false,
      locale: 'all',
      fallbackLocale: false,
      overrideAccess: false,
      pagination: false,
      limit: 1,
      select: { content: true },
      where: { id: { equals: post.id } },
    })
    const contentByLocale = docs[0]?.content as Partial<Record<Locale, Post['content']>> | undefined
    publishedLanguages.push(...languageMenu.filter(({ locale: code }) => contentByLocale?.[code]))
  }

  return generateMeta({ doc: post, locale, languageMenu: publishedLanguages, collection: 'posts' })
}

const queryPostBySlug = cache(async ({ slug, locale }: { slug: string; locale: Locale }) => {
  const { isEnabled: draft } = await draftMode()

  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'posts',
    depth: 2,
    draft,
    locale,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: {
      slug: {
        equals: slug,
      },
    },
  })

  return result.docs?.[0] || null
})
