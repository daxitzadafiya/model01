import { readPostListing } from './postListing'
import { postPath } from './contentPaths'
import { defaultLocale } from '@/i18n/locales'
import { isLocale } from '@/i18n/config'
import type { PreviewSearchParams } from '@/app/(frontend)/next/preview/route'
import type { PayloadRequest } from 'payload'

type Props = {
  collection: 'pages' | 'posts'
  slug: string
  req: PayloadRequest
}

export const generatePreviewPath = async ({ collection, slug, req }: Props) => {
  if (slug === undefined || slug === null) {
    return null
  }

  // Encode to support slugs with special characters
  const path =
    collection === 'posts'
      ? postPath(
          slug,
          isLocale(req.locale) ? req.locale : defaultLocale,
          await readPostListing(req.payload),
        )
      : `/${encodeURIComponent(slug)}`

  const prefix = isLocale(req.locale) ? `/${req.locale}` : ''
  const encodedParams = new URLSearchParams({
    path: prefix + path,
    previewSecret: process.env.PREVIEW_SECRET || '',
  } satisfies PreviewSearchParams)

  const url = `/next/preview?${encodedParams.toString()}`

  return url
}
