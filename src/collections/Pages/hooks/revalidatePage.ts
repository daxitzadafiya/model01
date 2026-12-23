import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { isLocale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'
import { revalidateCachePath, revalidateCacheTag } from '@/utilities/cacheRevalidation'

import type { Page } from '../../../payload-types'

async function revalidatePagePath(path: string, locale?: string): Promise<void> {
  await revalidateCachePath(path)
  if (isLocale(locale)) await revalidateCachePath(withLocalePrefix(path, locale))
  await revalidateCacheTag('global_header')
  await revalidateCacheTag('global_footer')
  await revalidateCacheTag('pages-sitemap')
}

export const revalidatePage: CollectionAfterChangeHook<Page> = async ({
  doc,
  previousDoc,
  req: { payload, context, locale },
}) => {
  if (!context.disableRevalidate) {
    if (doc._status === 'published') {
      const path = doc.slug === 'home' ? '/' : `/${doc.slug}`

      payload.logger.info(`Revalidating page at path: ${path}`)

      await revalidatePagePath(path, locale)
    }

    if (
      previousDoc?._status === 'published' &&
      (doc._status !== 'published' || previousDoc.slug !== doc.slug)
    ) {
      const oldPath = previousDoc.slug === 'home' ? '/' : `/${previousDoc.slug}`

      payload.logger.info(`Revalidating old page at path: ${oldPath}`)

      await revalidatePagePath(oldPath, locale)
    }
  }
  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Page> = async ({
  doc,
  req: { context, locale },
}) => {
  if (!context.disableRevalidate) {
    const path = doc?.slug === 'home' ? '/' : `/${doc?.slug}`
    await revalidatePagePath(path, locale)
  }

  return doc
}
