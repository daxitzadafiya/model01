import PropertyDetailsPage from '@/components/PropertyDetail/PropertyDetailsPage'
import { generatePropertyDetailMeta } from '@/utilities/generateCRMDetailMeta'
import { redirectLegacyDetail, type LegacyDetailArgs } from '@/utilities/redirectLegacyDetail'

export async function generateMetadata({ params }: LegacyDetailArgs) {
  const { locale, slug = '' } = await params
  return generatePropertyDetailMeta(decodeURIComponent(slug), locale)
}

export default async function LegacyPropertyPage(args: LegacyDetailArgs) {
  await redirectLegacyDetail('properties', args)
  return <PropertyDetailsPage />
}
