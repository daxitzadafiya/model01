import { notFound } from 'next/navigation'
import PropertyDetailsPage from '@/components/PropertyDetail/PropertyDetailsPage'
import { isLocale } from '@/i18n/config'
import { generatePropertyDetailMeta } from '@/utilities/generateCRMDetailMeta'
import { getPropertySlugs } from '@/utilities/getPropertySlugs'
import { validPropertySlug } from '@/utilities/propertyPaths'

type Args = { params: Promise<{ locale: string; slug: string; propertySlug: string }> }

async function readRoute({ params }: Args) {
  const { locale, slug, propertySlug } = await params
  if (!isLocale(locale)) notFound()
  let parent: string
  try {
    parent = decodeURIComponent(slug).normalize('NFC')
  } catch {
    notFound()
  }
  // A visitor may edit only the locale prefix. Match any published translation
  // of this page while keeping the requested locale for CRM content and metadata.
  const slugs = await getPropertySlugs()
  if (
    !validPropertySlug(parent) ||
    !Object.values(slugs).some((value) => value?.normalize('NFC') === parent)
  ) {
    notFound()
  }
  return { locale, propertySlug }
}

export async function generateMetadata(args: Args) {
  const { locale, propertySlug } = await readRoute(args)
  return generatePropertyDetailMeta(propertySlug, locale)
}

export default async function LocalizedPropertyPage(args: Args) {
  await readRoute(args)
  return <PropertyDetailsPage />
}
