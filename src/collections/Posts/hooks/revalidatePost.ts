import { postPath } from '@/utilities/contentPaths'
import { readPostListing } from '@/utilities/postListing'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { isLocale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'
import { revalidateCachePath, revalidateCacheTag } from '@/utilities/cacheRevalidation'

import type { Post } from '../../../payload-types'

async function revalidatePostPath(path: string, locale?: string): Promise<void> {
  await revalidateCachePath(path)
  if (isLocale(locale)) await revalidateCachePath(withLocalePrefix(path, locale))
  await revalidateCacheTag('global_header')
  await revalidateCacheTag('global_footer')
  await revalidateCacheTag('posts-sitemap')
}

export const revalidatePost: CollectionAfterChangeHook<Post> = async ({
  doc,
  previousDoc,
  req: { payload, context, locale },
}) => {
  if (!context.disableRevalidate) {
    if (doc._status === 'published') {
      const path = isLocale(locale)
        ? postPath(doc.slug, locale, await readPostListing(payload))
        : `/posts/${doc.slug}`

      payload.logger.info(`Revalidating post at path: ${path}`)

      await revalidatePostPath(path, locale)
    }

    if (
      previousDoc?._status === 'published' &&
      (doc._status !== 'published' || previousDoc.slug !== doc.slug)
    ) {
      const oldPath = isLocale(locale)
        ? postPath(previousDoc.slug, locale, await readPostListing(payload))
        : `/posts/${previousDoc.slug}`

      payload.logger.info(`Revalidating old post at path: ${oldPath}`)

      await revalidatePostPath(oldPath, locale)
    }
  }
  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Post> = async ({
  doc,
  req: { payload, context, locale },
}) => {
  if (!context.disableRevalidate) {
    const path = isLocale(locale)
      ? postPath(doc.slug, locale, await readPostListing(payload))
      : `/posts/${doc.slug}`

    await revalidatePostPath(path, locale)
  }

  return doc
}
