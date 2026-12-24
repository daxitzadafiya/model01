import { permanentRedirect } from 'next/navigation'
import { isLocale } from '@/i18n/config'
import { getDetailSlugs } from './getDetailSlugs'
import { defaultDetailSlugs, detailBase, type DetailKind } from './detailPaths'

export type LegacyDetailArgs = {
  params: Promise<{
    locale: string
    slug?: string
  }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function redirectLegacyDetail(
  kind: DetailKind,
  { params, searchParams }: LegacyDetailArgs,
) {
  const { locale, slug } = await params
  if (!isLocale(locale) || !slug) return
  const base = detailBase(await getDetailSlugs(), locale, kind)
  if (base === defaultDetailSlugs[kind]) return
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item))
    else if (value !== undefined) query.set(key, value)
  }
  permanentRedirect(
    `/${locale}/${encodeURIComponent(base)}/${encodeURIComponent(decodeURIComponent(slug))}${query.size ? '?' + query : ''}`,
  )
}
