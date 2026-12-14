'use client'

import { isLocale, type Locale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'
import { useSiteLocale } from '@/utilities/useSiteLocale'

import Link from 'next/link'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { DocumentDownloadProvider } from '@/components/DocumentDownload/DocumentDownloadProvider'
import { Building2, MapPin, Receipt } from 'lucide-react'

import { DetailReference } from '@/components/DetailReference'
import {
  PropertyDetailFavoriteButton,
  PropertyDetailFooterActions,
} from '@/components/PropertyDetail/PropertyDetailActions'
import { PropertyDetailAmenities } from '@/components/PropertyDetail/PropertyDetailAmenities'
import { PropertyDetailEnergy } from '@/components/PropertyDetail/PropertyDetailEnergy'
import { PropertyDetailFeatures } from '@/components/PropertyDetail/PropertyDetailFeatures'
import { PropertyDetailGallery } from '@/components/PropertyDetail/PropertyDetailGallery'
import { PropertyDetailInquiryForm } from '@/components/PropertyDetail/PropertyDetailInquiryForm'
import { PropertyHolidayBooking } from '@/components/PropertyDetail/PropertyHolidayBooking'
import { PropertyHolidayAvailabilityPanel } from '@/components/PropertyDetail/PropertyHolidayAvailabilityPanel'
import { PropertyDetailMap } from '@/components/PropertyDetail/PropertyDetailMap'
import { PropertyDetailRelated } from '@/components/PropertyDetail/PropertyDetailRelated'
import { PropertyDetailSpecs } from '@/components/PropertyDetail/PropertyDetailSpecs'
import { PropertyDetailVideo } from '@/components/PropertyDetail/PropertyDetailVideo'
import { PropertyDetailDescription } from '@/components/PropertyDetail/PropertyDetailDescription'
import { PropertyDetailDocuments } from '@/components/PropertyDetail/PropertyDetailDocuments'
import type { CRMAmenity, CRMPropertyEnergy } from '@/utilities/crmAmenities'
import type { CRMPropertyFeatures } from '@/utilities/crmPropertyFeatures'
import { hasCRMPropertyFeatures } from '@/utilities/crmPropertyFeatures'
import type { CRMPropertyDocumentGroup } from '@/utilities/crmPropertyDocuments'
import type { CRMPropertyVideoItem } from '@/utilities/crmPropertyVideo'
import type { Form } from '@/payload-types'
import {
  type NormalizedCRMProperty,
  type NormalizedListProperty,
} from '@/utilities/crmProperties'
import type { PropertyInquiryContext } from '@/utilities/propertyInquiry'
import type { CRMPropertyBooking, RentalSeason } from '@/utilities/holidayRentalPricing'
import {
  DEFAULT_MINIMUM_STAY,
  formatHolidayNightlyRate,
} from '@/utilities/holidayRentalPricing'
import {
  parseHolidayGuestCount,
  resolveHolidayPriceDisplay,
  resolveMaxHolidayGuests,
  clampHolidayGuestCount,
} from '@/utilities/crmHoliday'
import { withRentalPriceFromPrefix } from '@/utilities/localizePropertyPrice'
import { useLocalizedPropertyPrice, useTranslation } from '@/utilities/translateClient'
import { formateTitle } from '@/utilities/formateTitle'

type Props = {
  contactForm?: Form | null
  inquiry: PropertyInquiryContext
  property: NormalizedCRMProperty
  amenities: CRMAmenity[]
  features?: CRMPropertyFeatures | null
  energy: CRMPropertyEnergy | null
  relatedProperties: NormalizedListProperty[]
  similarPropertiesLoading?: boolean
  showSimilarSoldBadge?: boolean
  brochureUrl?: string
  videos?: CRMPropertyVideoItem[]
  documents?: CRMPropertyDocumentGroup[]
  latitude?: number
  longitude?: number
  portfolioHref?: string
  isHolidayRental?: boolean
  rentalSeasons?: RentalSeason[]
  bookings?: CRMPropertyBooking[]
  bookingsRefreshing?: boolean
  onRefreshBookings?: () => Promise<void>
  /** CRM `minimum_stay.saty_number` — defaults to 1 when absent. */
  minimumStay?: number
  /** CRM `security_deposit` from view-by-ref. */
  securityDeposit?: number
  holidayArrival?: string
  holidayDeparture?: string
  holidayGuests?: string
}

export const PropertyDetailView: React.FC<Props> = ({
  contactForm,
  inquiry,
  property,
  amenities,
  features = null,
  energy,
  relatedProperties,
  similarPropertiesLoading = false,
  showSimilarSoldBadge = false,
  brochureUrl,
  videos = [],
  documents = [],
  latitude,
  longitude,
  portfolioHref,
  isHolidayRental = false,
  rentalSeasons = [],
  bookings = [],
  bookingsRefreshing = false,
  onRefreshBookings,
  minimumStay = DEFAULT_MINIMUM_STAY,
  securityDeposit,
  holidayArrival = '',
  holidayDeparture = '',
  holidayGuests = '2',
}) => {
  const locationSubtitle = [property.city, property.region].filter(Boolean).join(', ')
  const bedroomSingular = useTranslation('propertyDetail.specs.bedroomSingular', 'Bedroom')
  const bedroomPlural = useTranslation('propertyDetail.specs.bedroomPlural', 'Bedrooms')
  const bathSingular = useTranslation('propertyDetail.specs.bathSingular', 'Bath')
  const bathPlural = useTranslation('propertyDetail.specs.bathPlural', 'Baths')
  const refPrefixLabel = useTranslation('propertyDetail.map.refPrefix', 'Ref:')
  const livingAreaLabel = useTranslation('propertyDetail.specs.livingArea', 'Living Area')
  const bedroomsLabel = useTranslation('propertyDetail.specs.bedrooms', 'Bedrooms')
  const bathroomsLabel = useTranslation('propertyDetail.specs.bathrooms', 'Bathrooms')
  const propertyTypeLabel = useTranslation('propertyDetail.specs.propertyType', 'Property Type')
  const yearBuiltLabel = useTranslation('propertyDetail.specs.yearBuilt', 'Construction Year')
  const annualCostsLabel = useTranslation('propertyDetail.annualCosts', 'Annual Property Costs')
  const communityFeesLabel = useTranslation('propertyDetail.communityFees', 'Community fees / year')
  const realEstateTaxLabel = useTranslation('propertyDetail.realEstateTax', 'Real estate tax / year')
  const siteLocale = useSiteLocale()
  const locale: Locale = isLocale(siteLocale) ? siteLocale : 'en'
  const homeLabel = useTranslation('homeLabel', 'Home')
  const propertiesLabel = useTranslation('propertiesLabel', 'Properties')
  const soldBadgeLabel = useTranslation('propertyList.card.sold', 'Sold')
  const reservedBadgeLabel = useTranslation('propertyList.card.reserved', 'Reserved')
  const listHref = withLocalePrefix(portfolioHref || '/', locale)
  const selectDatesLabel = useTranslation(
    'propertyDetail.holiday.selectDatesForPrice',
    'Select dates to view price',
  )
  const [liveArrival, setLiveArrival] = useState(holidayArrival)
  const [liveDeparture, setLiveDeparture] = useState(holidayDeparture)
  const [liveGuests, setLiveGuests] = useState(holidayGuests)
  const [apiStayPrice, setApiStayPrice] = useState<{ total: number; nights: number } | null>(null)
  const hasHolidayStayDates = Boolean(liveArrival.trim() && liveDeparture.trim())

  const handleStayPriceChange = useCallback(
    (price: { total: number; nights: number } | null) => {
      setApiStayPrice(price)
    },
    [],
  )

  const holidayHeroPrice = useMemo(() => {
    if (!isHolidayRental) return property.price

    if (!hasHolidayStayDates) {
      return withRentalPriceFromPrefix(property.price)
    }

    // Prefer CRM calculate-rental-price total (includes cleaning), same as booking panel.
    if (apiStayPrice && apiStayPrice.nights > 0 && apiStayPrice.total > 0) {
      return formatHolidayNightlyRate(apiStayPrice.total / apiStayPrice.nights)
    }

    // Fallback while CRM price loads: local seasons + cleaning from bookings.
    const resolved = resolveHolidayPriceDisplay({
      property: {
        st_rental: true,
        rental_seasons: rentalSeasons,
        bookings,
        minimum_stay: { saty_number: minimumStay },
      },
      periodFrom: liveArrival.trim(),
      periodTo: liveDeparture.trim(),
      guests: liveGuests,
      variant: 'detail',
    })
    return resolved.label || property.price
  }, [
    apiStayPrice,
    bookings,
    hasHolidayStayDates,
    isHolidayRental,
    liveArrival,
    liveDeparture,
    liveGuests,
    minimumStay,
    property.price,
    rentalSeasons,
  ])

  const displayPrice = useLocalizedPropertyPrice(holidayHeroPrice)
  const statusBadgeDisplay =
    property.statusBadgeLabel === 'SOLD'
      ? soldBadgeLabel
      : property.statusBadgeLabel === 'RESERVED'
        ? reservedBadgeLabel
        : undefined

  const maxGuests = resolveMaxHolidayGuests(property.sleeps)

  useEffect(() => {
    setLiveArrival(holidayArrival)
    setLiveDeparture(holidayDeparture)
    setLiveGuests(holidayGuests)
  }, [holidayArrival, holidayDeparture, holidayGuests])

  useEffect(() => {
    const next = String(
      clampHolidayGuestCount(parseHolidayGuestCount(liveGuests), maxGuests),
    )
    if (next !== liveGuests) setLiveGuests(next)
  }, [liveGuests, maxGuests])

  const hasAnnualCosts = property.communityFees != null || property.realEstateTax != null
  const specItems = [
    property.sqft
      ? { icon: 'straighten', label: livingAreaLabel, value: String(property.sqft) }
      : null,
    property.beds != null
      ? {
          icon: 'bed',
          label: bedroomsLabel,
          value: `${property.beds} ${property.beds === 1 ? bedroomSingular : bedroomPlural}`,
        }
      : null,
    property.baths != null
      ? {
          icon: 'bathtub',
          label: bathroomsLabel,
          value: `${property.baths} ${property.baths === 1 ? bathSingular : bathPlural}`,
        }
      : null,
    property.propertyType
      ? { icon: 'villa', label: propertyTypeLabel, value: property.propertyType }
      : null,
    property.yearBuilt
      ? { icon: 'calendar', label: yearBuiltLabel, value: property.yearBuilt }
      : null,
  ].filter((item): item is { icon: string; label: string; value: string } => Boolean(item))

  const hasDescription = Boolean(property.description?.trim())

  return (
    <DocumentDownloadProvider
      contactForm={contactForm}
      heroImageUrl={property.imageUrl}
      inquiry={inquiry}
    >
    <main className="pt-20 md:pt-24 lg:pt-28 bg-surface-bright text-on-surface">
      <section className="max-w-max-width mx-auto px-margin-mobile md:px-margin-desktop grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-x-10 xl:gap-x-14 items-start mb-8 md:mb-12">
        <div className="order-1 lg:col-span-7 lg:col-start-1 lg:row-start-1 xl:col-span-8">
          <PropertyDetailGallery
            images={property.imageUrls ?? (property.imageUrl ? [property.imageUrl] : [])}
            title={property.title}
            badgeLabel={statusBadgeDisplay}
          />
        </div>

        <div className="order-2 flex flex-col lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:sticky lg:top-32 lg:self-start xl:col-span-4 xl:col-start-9">
          <nav className="flex flex-wrap gap-x-2 text-label-sm font-label-sm text-on-surface-variant uppercase mb-4">
            <Link className="hover:text-tertiary transition-colors" href={`/${locale}`}>
              {homeLabel}
            </Link>
            <span>/</span>
            <Link className="hover:text-tertiary transition-colors" href={listHref}>
              {propertiesLabel}
            </Link>
            <span>/</span>
            <span className="text-primary font-bold">{property.location}</span>
          </nav>

          <div className="flex items-start justify-between gap-3 md:gap-4 mb-2">
            <h1 className="text-[28px] leading-[1.15] md:text-[36px] md:leading-tight lg:text-[40px] font-headline-lg text-primary flex-1 min-w-0">
              {property.title
                ? formateTitle(property.title)
                : ''}
            </h1>
            <PropertyDetailFavoriteButton propertyId={property.id} size="responsive" />
          </div>

          {locationSubtitle && (
            <div className="flex items-center gap-2 mb-3 md:mb-2">
              <MapPin className="text-tertiary shrink-0 w-[18px] h-[18px] md:w-6 md:h-6" />
              <span className="text-[16px] leading-snug md:text-headline-sm md:leading-normal font-headline-sm text-on-surface-variant italic opacity-90">
                {locationSubtitle}
              </span>
            </div>
          )}

          <DetailReference
            prefix={refPrefixLabel}
            reference={property.displayReference || property.reference || ''}
          />

          {isHolidayRental ? (
            <div className="mb-5 md:mb-6">
              {holidayHeroPrice ? (
                <div className="text-[26px] md:text-[30px] lg:text-[32px] font-semibold font-headline-md text-tertiary">
                  {displayPrice}
                </div>
              ) : (
                <div className="text-[22px] md:text-[26px] font-headline-md text-on-surface-variant italic">
                  {selectDatesLabel}
                </div>
              )}
            </div>
          ) : (
            property.price && (
              <div className="text-[26px] md:text-[30px] lg:text-[32px] font-semibold font-headline-md text-tertiary mb-5 md:mb-6">
                {displayPrice}
              </div>
            )
          )}

          <PropertyDetailFooterActions brochureUrl={brochureUrl} showBookStay={isHolidayRental} />
        </div>

        {hasDescription ? (
          <div className="order-3 lg:col-span-7 lg:col-start-1 lg:row-start-2 xl:col-span-8">
            <PropertyDetailDescription description={property.description} />
          </div>
        ) : null}
      </section>

      <PropertyDetailSpecs items={specItems} />

      <section className="max-w-max-width mx-auto px-margin-mobile md:px-margin-desktop mb-16 grid grid-cols-1 gap-12 md:mb-24 md:gap-16 lg:grid-cols-3 lg:gap-24">
        <div className="lg:col-span-2">
          {hasAnnualCosts && (
            <section className="mb-12 md:mb-16" aria-labelledby="annual-property-costs">
              <span className="mb-4 block h-px w-12 bg-secondary" aria-hidden />
              <h2
                id="annual-property-costs"
                className="m-0 mb-8 font-headline-lg text-[clamp(1.65rem,2.5vw,2.25rem)] font-light tracking-[0.01em] text-primary md:mb-10"
              >
                {annualCostsLabel}
              </h2>
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  { label: communityFeesLabel, amount: property.communityFees, Icon: Building2 },
                  { label: realEstateTaxLabel, amount: property.realEstateTax, Icon: Receipt },
                ].map(({ label, amount, Icon }) =>
                  amount != null ? (
                    <div
                      key={label}
                      className="relative flex flex-col justify-center rounded-xl bg-surface-sand/90 py-4 pl-[4.5rem] pr-4"
                    >
                      <dt className="font-label-nav text-[10px] font-semibold uppercase tracking-[0.16em] text-on-surface/70 [overflow-wrap:anywhere]">
                        <span className="absolute left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg bg-surface-cream text-secondary">
                          <Icon size={19} strokeWidth={1.75} aria-hidden />
                        </span>
                        {label}
                      </dt>
                      <dd className="mt-1 font-headline-sm text-lg font-light leading-snug text-primary tabular-nums">
                        {amount.toLocaleString(locale)} €
                      </dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </section>
          )}
          {features && hasCRMPropertyFeatures(features) ? (
            <PropertyDetailFeatures features={features} />
          ) : (
            <PropertyDetailAmenities amenities={amenities} />
          )}
          <PropertyDetailEnergy energy={energy ?? { isEmpty: true }} />
          <PropertyDetailDocuments groups={documents} />
          {isHolidayRental && (
            <PropertyHolidayAvailabilityPanel
              bookings={bookings}
              arrival={liveArrival}
              departure={liveDeparture}
              refreshing={bookingsRefreshing}
            />
          )}
        </div>

        <div className="lg:col-span-1" id="property-inquiry">
          {isHolidayRental && property.reference ? (
            <PropertyHolidayBooking
              propertyReference={property.reference}
              displayReference={property.displayReference || property.reference}
              propertyTitle={property.title}
              rentalSeasons={rentalSeasons}
              bookings={bookings}
              sleeps={property.sleeps}
              minimumStay={minimumStay}
              securityDeposit={securityDeposit}
              arrival={liveArrival}
              departure={liveDeparture}
              guests={liveGuests}
              onArrivalChange={setLiveArrival}
              onDepartureChange={setLiveDeparture}
              onGuestsChange={setLiveGuests}
              onRefreshBookings={onRefreshBookings}
              onStayPriceChange={handleStayPriceChange}
            />
          ) : (
            <PropertyDetailInquiryForm
              contactForm={contactForm}
              inquiry={inquiry}
              propertyTitle={property.title}
            />
          )}
        </div>
      </section>

      {/* video section */}
      {videos.length > 0 && <PropertyDetailVideo videos={videos} propertyTitle={property.title} />}

      {latitude != null && longitude != null && (
        <PropertyDetailMap
          latitude={latitude}
          longitude={longitude}
          title={property.title}
          locationLabel={locationSubtitle || property.location}
          description={
            property.displayReference || property.reference
              ? `${refPrefixLabel} ${property.displayReference || property.reference}`
              : undefined
          }
        />
      )}

      <PropertyDetailRelated
        properties={relatedProperties}
        loading={similarPropertiesLoading}
        showSoldBadge={showSimilarSoldBadge}
        prefixPriceFrom={isHolidayRental}
      />
    </main>
    </DocumentDownloadProvider>
  )
}
