import ProjectDetailsPage from '@/components/ProjectDetail/ProjectDetailsPage'
import { generateProjectDetailMeta } from '@/utilities/generateCRMDetailMeta'
import { redirectLegacyDetail, type LegacyDetailArgs } from '@/utilities/redirectLegacyDetail'

export async function generateMetadata({ params }: LegacyDetailArgs) {
  const { locale, slug = '' } = await params
  return generateProjectDetailMeta(decodeURIComponent(slug), locale)
}

export default async function LegacyProjectPage(args: LegacyDetailArgs) {
  await redirectLegacyDetail('projects', args)
  return <ProjectDetailsPage />
}
