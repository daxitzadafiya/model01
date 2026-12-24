import type { Metadata } from 'next'
import { permanentRedirect } from 'next/navigation'
import PropertyDetailsPage from '@/components/PropertyDetail/PropertyDetailsPage'
import { isLocale } from '@/i18n/config'
import { getPropertySlugs } from '@/utilities/getPropertySlugs'
import { defaultPropertySlug, propertyBase } from '@/utilities/propertyPaths'
import { generatePropertyDetailMeta } from '@/utilities/generateCRMDetailMeta'

type Args = {
  params: Promise<{
    locale: string
    slug?: string
  }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { locale, slug = '' } = await paramsPromise
  return generatePropertyDetailMeta(decodeURIComponent(slug), locale)
}

export default async function LegacyPropertyPage({ params, searchParams }: Args) {
  const { locale, slug } = await params
  if (isLocale(locale) && slug) {
    const base = propertyBase(await getPropertySlugs(), locale)
    if (base !== defaultPropertySlug) {
      const query = new URLSearchParams()
      for (const [key, value] of Object.entries(await searchParams)) {
        if (Array.isArray(value)) value.forEach((item) => query.append(key, item))
        else if (value !== undefined) query.set(key, value)
      }
      permanentRedirect(
        `/${locale}/${encodeURIComponent(base)}/${encodeURIComponent(slug)}${query.size ? '?' + query : ''}`,
      )
    }
  }
  return <PropertyDetailsPage />
}
