import { ProjectDetailPageClient } from '@/components/ProjectDetail/ProjectDetailPageClient'
import { getContactForm } from '@/utilities/getContactForm'

export default async function ProjectDetailsPage() {
  const contactForm = await getContactForm()

  return <ProjectDetailPageClient contactForm={contactForm} />
}
