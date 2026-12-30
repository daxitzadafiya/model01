'use client'

import { notFound, useParams } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'

import { ProjectDetailView } from '@/components/ProjectDetail/ProjectDetailView'
import { Skeleton } from '@/components/ui/skeleton'
import { normalizeCRMAmenities } from '@/utilities/crmAmenities'
import { normalizeCRMPropertyFeatures } from '@/utilities/crmPropertyFeatures'
import {
  fetchCRMProjectDetail,
  fetchCRMProjectRelatedProperties,
  normalizeCRMProject,
  PROPERTY_DETAIL_IMAGE_SIZE,
  type NormalizedCRMProject,
} from '@/utilities/crmProjects'
import { fetchCRMSimilarProjects } from '@/utilities/crmSimilarProjects'
import { resolveCRMPropertyDocuments } from '@/utilities/crmPropertyDocuments'
import type { Form } from '@/payload-types'
import {
  extractPropertyInquiryContext,
  type PropertyInquiryContext,
} from '@/utilities/propertyInquiry'
import { resolveCRMPropertyVideos } from '@/utilities/crmPropertyVideo'
import { extractReferenceFromSlug } from '@/utilities/propertyUrl'
import { buildCatalogDetailPaths, type CatalogDetailPaths } from '@/utilities/localizedCatalogHref'
import { useRouteLocale } from '@/utilities/useRouteLocale'
import { formatPageTitle } from '@/utilities/getAppName'

function ProjectDetailSkeleton() {
  return (
    <main className="pt-20 md:pt-24 lg:pt-28 bg-surface-bright">
      <div className="max-w-max-width mx-auto px-margin-mobile md:px-margin-desktop">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 mb-16">
          <Skeleton className="lg:col-span-7 xl:col-span-8 aspect-[4/3] rounded-lg" />
          <div className="lg:col-span-5 xl:col-span-4 space-y-6 py-2">
            <Skeleton className="h-4 w-48 rounded" />
            <Skeleton className="h-16 w-full rounded" />
            <Skeleton className="h-8 w-40 rounded" />
            <Skeleton className="h-12 w-56 rounded" />
            <Skeleton className="h-32 w-full rounded" />
          </div>
        </div>
      </div>
    </main>
  )
}

type Props = {
  contactForm?: Form | null
}

export const ProjectDetailPageClient: React.FC<Props> = ({ contactForm }) => {
  const params = useParams<{ propertySlug?: string; slug: string; locale?: string }>()
  // URL locale only — avoids double fetch from optimistic language-switch context update.
  const activeLocale = useRouteLocale()
  const [loading, setLoading] = useState(true)
  const [notFoundState, setNotFoundState] = useState(false)
  const loadSeqRef = useRef(0)
  const [project, setProject] = useState<ReturnType<typeof normalizeCRMProject> | null>(null)
  const [amenities, setAmenities] = useState<ReturnType<typeof normalizeCRMAmenities>>([])
  const [features, setFeatures] = useState<ReturnType<typeof normalizeCRMPropertyFeatures> | null>(
    null,
  )
  const [videos, setVideos] = useState<ReturnType<typeof resolveCRMPropertyVideos>>([])
  const [documents, setDocuments] = useState<ReturnType<typeof resolveCRMPropertyDocuments>>([])
  const [inquiry, setInquiry] = useState<PropertyInquiryContext>({})
  const [latitude, setLatitude] = useState<number | undefined>()
  const [longitude, setLongitude] = useState<number | undefined>()
  const [relatedProjects, setRelatedProjects] = useState<NormalizedCRMProject[]>([])
  const [similarProjectsLoading, setSimilarProjectsLoading] = useState(false)
  const [localePaths, setLocalePaths] = useState<{
    reference: string
    paths: CatalogDetailPaths
  } | null>(null)

  const slug = decodeURIComponent(params.propertySlug ?? params.slug ?? '')

  useEffect(() => {
    if (!slug) {
      setNotFoundState(true)
      setLoading(false)
      return
    }

    const reference = extractReferenceFromSlug(slug)
    if (!reference) {
      setNotFoundState(true)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    const loadSeq = ++loadSeqRef.current

    const load = async () => {
      setLoading(true)
      setNotFoundState(false)
      setRelatedProjects([])
      setSimilarProjectsLoading(false)

      try {
        const raw = await fetchCRMProjectDetail(reference, {
          locale: activeLocale,
          similarCommercials: 'exclude_similar',
          init: { signal: controller.signal },
        })
        if (controller.signal.aborted || loadSeq !== loadSeqRef.current) return

        if (!raw) {
          if (loadSeq === loadSeqRef.current) setNotFoundState(true)
          return
        }

        // Pedro: separate commercial-construction fetch for Availability table units.
        const relatedProperties = await fetchCRMProjectRelatedProperties(reference, {
          signal: controller.signal,
        })
        if (controller.signal.aborted || loadSeq !== loadSeqRef.current) return

        const normalized = normalizeCRMProject(raw, activeLocale, {
          attachmentImageSize: PROPERTY_DETAIL_IMAGE_SIZE,
          relatedProperties,
        })

        if (controller.signal.aborted || loadSeq !== loadSeqRef.current) return

        setProject(normalized)
        setLocalePaths({
          reference,
          paths: buildCatalogDetailPaths('projects', raw, reference),
        })
        setInquiry({
          ...extractPropertyInquiryContext(raw, {
            reference: normalized.reference,
            displayReference: normalized.displayReference,
            id: normalized.id,
          }),
          kind: 'project',
        })
        const detailSource = raw
        setVideos(resolveCRMPropertyVideos(detailSource, activeLocale))
        setDocuments(
          resolveCRMPropertyDocuments(detailSource, {
            locale: activeLocale,
            context: 'construction',
          }),
        )
        setAmenities(normalizeCRMAmenities(detailSource))
        setFeatures(normalizeCRMPropertyFeatures(detailSource))
        setLatitude(normalized.latitude)
        setLongitude(normalized.longitude)
        document.title = formatPageTitle(normalized.title)

        setSimilarProjectsLoading(true)
        void (async () => {
          try {
            const similar = await fetchCRMSimilarProjects({
              project: normalized.raw ?? raw,
              limit: 5,
              locale: activeLocale,
              signal: controller.signal,
            })
            if (!controller.signal.aborted && loadSeq === loadSeqRef.current) {
              setRelatedProjects(similar)
            }
          } catch (similarError) {
            if ((similarError as Error).name !== 'AbortError') {
              console.error('Failed to load similar projects', similarError)
              if (!controller.signal.aborted && loadSeq === loadSeqRef.current) {
                setRelatedProjects([])
              }
            }
          } finally {
            if (!controller.signal.aborted && loadSeq === loadSeqRef.current) {
              setSimilarProjectsLoading(false)
            }
          }
        })()
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
        if (loadSeq !== loadSeqRef.current) return
        console.error('Failed to load project detail', error)
        setNotFoundState(true)
      } finally {
        if (!controller.signal.aborted && loadSeq === loadSeqRef.current) {
          setLoading(false)
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [slug, activeLocale])

  // Read by the language switcher to translate the detail slug.
  const localePathsMarker =
    localePaths && slug && localePaths.reference === extractReferenceFromSlug(slug) ? (
      <span hidden data-content-paths={JSON.stringify(localePaths.paths)} />
    ) : null

  if (loading) {
    return (
      <>
        {localePathsMarker}
        <ProjectDetailSkeleton />
      </>
    )
  }
  if (notFoundState || !project) notFound()

  return (
    <>
      {localePathsMarker}
      <ProjectDetailView
        contactForm={contactForm}
        inquiry={inquiry}
        project={project}
        amenities={amenities}
        features={features}
        videos={videos}
        documents={documents}
        latitude={latitude}
        longitude={longitude}
        relatedProjects={relatedProjects}
        similarProjectsLoading={similarProjectsLoading}
      />
    </>
  )
}
