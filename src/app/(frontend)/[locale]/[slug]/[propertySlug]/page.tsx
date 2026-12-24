import PostPage, { generatePostMetadata } from '@/components/PostPage'
import { notFound } from 'next/navigation'
import ProjectDetailsPage from '@/components/ProjectDetail/ProjectDetailsPage'
import PropertyDetailsPage from '@/components/PropertyDetail/PropertyDetailsPage'
import { isLocale } from '@/i18n/config'
import { detailKindForParent } from '@/utilities/detailPaths'
import {
  generateProjectDetailMeta,
  generatePropertyDetailMeta,
} from '@/utilities/generateCRMDetailMeta'
import { getDetailSlugs } from '@/utilities/getDetailSlugs'

type Args = { params: Promise<{ locale: string; slug: string; propertySlug: string }> }

async function readRoute({ params }: Args) {
  const { locale, slug, propertySlug } = await params
  if (!isLocale(locale)) notFound()
  const kind = detailKindForParent(slug, locale, await getDetailSlugs())
  if (!kind) notFound()
  return { locale, propertySlug, kind }
}

export async function generateMetadata(args: Args) {
  const { locale, propertySlug, kind } = await readRoute(args)
  if (kind === 'posts') return generatePostMetadata({ locale, slug: propertySlug })
  const generate = kind === 'projects' ? generateProjectDetailMeta : generatePropertyDetailMeta
  return generate(decodeURIComponent(propertySlug), locale)
}

export default async function LocalizedDetailPage(args: Args) {
  const { kind, locale, propertySlug } = await readRoute(args)
  if (kind === 'posts') return <PostPage locale={locale} slug={propertySlug} />
  return kind === 'projects' ? <ProjectDetailsPage /> : <PropertyDetailsPage />
}
