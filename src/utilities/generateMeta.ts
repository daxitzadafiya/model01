import { postPath } from './contentPaths'
import { getDetailSlugs } from './getDetailSlugs'
import { defaultLocale } from '@/i18n/locales'
import type { Metadata } from 'next'

import type { Media, Page, Post, Config } from '../payload-types'

import type { LanguageMenuItem, Locale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'
import { getCachedGlobal } from '@/utilities/getGlobals'

import { getContentPaths } from './getContentPaths'
import { buildLanguageAlternates } from './buildLanguageAlternates'
import { formatPageTitle, getAppName } from './getAppName'
import { mergeOpenGraph } from './mergeOpenGraph'
import { getServerSideURL } from './getURL'

const getImageURL = (image?: Media | Config['db']['defaultIDType'] | null) => {
  const serverUrl = getServerSideURL()

  let url = serverUrl + '/website-template-OG.webp'

  if (image && typeof image === 'object' && 'url' in image) {
    const ogUrl = image.sizes?.og?.url

    url = ogUrl ? serverUrl + ogUrl : serverUrl + image.url
  }

  return url
}

function resolveDocPath(doc: Partial<Page> | Partial<Post> | null | undefined): string {
  if (!doc?.slug) return '/'
  const slug = Array.isArray(doc.slug) ? doc.slug.join('/') : String(doc.slug)
  if (!slug || slug === 'home') return '/'
  return `/${slug}`
}

export const generateMeta = async (args: {
  doc: Partial<Page> | Partial<Post> | null
  locale?: Locale
  languageMenu?: readonly LanguageMenuItem[]
  collection?: 'pages' | 'posts'
}): Promise<Metadata> => {
  const { doc, locale, languageMenu = [], collection = 'pages' } = args

  const logo = await getCachedGlobal('logo', 0)()
  const appName = getAppName(logo)
  const ogImage = getImageURL(doc?.meta?.image)
  const title = formatPageTitle(doc?.meta?.title, appName)
  const paths = doc?.id && languageMenu.length ? await getContentPaths(collection, doc.id) : {}
  const path =
    collection === 'posts' && doc?.slug
      ? (locale && paths[locale]) ||
        postPath(doc.slug, locale ?? defaultLocale, (await getDetailSlugs()).posts)
      : resolveDocPath(doc)
  const localizedPath = locale ? withLocalePrefix(path, locale) : path

  return {
    description: doc?.meta?.description,
    alternates: locale
      ? buildLanguageAlternates(path, locale, languageMenu, (code) => {
          const target = paths[code]
          return target && withLocalePrefix(target, code)
        })
      : { canonical: localizedPath },
    openGraph: mergeOpenGraph({
      description: doc?.meta?.description || '',
      images: ogImage
        ? [
            {
              url: ogImage,
            },
          ]
        : undefined,
      siteName: appName,
      title,
      url: localizedPath,
    }),
    title,
  }
}
