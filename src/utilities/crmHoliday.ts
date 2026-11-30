import { isCRMTruthy } from '@/utilities/localizedValue'
import {
  calculateHolidayRentalQuote,
  countNights,
  findSeasonForDate,
  formatHolidayListingNightlyRate,
  formatHolidayNightlyRate,
  formatHolidayStayNightlyRate,
  formatHolidayStayTotalSummary,
  getDailyRateForSeason,
  parseDateOnly,
  parseRentalSeasons,
  resolvePropertyCleaningFee,
  resolvePropertyMinimumStay,
  resolveUndatedHolidayDayPrice,
  type HolidayRentalQuote,
} from '@/utilities/holidayRentalPricing'

const pickCrmStayTotal = (property: Record<string, unknown>): number | undefined => {
  for (const key of ['short_term_rental_price', 'short_term_rental'] as const) {
    const raw = property[key]
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw
    if (typeof raw === 'string') {
      const parsed = Number(raw.replace(/[^\d.-]/g, ''))
      if (Number.isFinite(parsed) && parsed > 0) return parsed
    }
  }
  return undefined
}

export const isHolidayRentalProperty = (property: Record<string, unknown>): boolean =>
  isCRMTruthy(property.st_rental)

/** Minimum guests selectable for holiday search / booking. */
export const MIN_HOLIDAY_GUESTS = 1
/** Fallback max when property `sleeps` is missing or 0. */
export const DEFAULT_MAX_HOLIDAY_GUESTS = 25

/** Max guests for a stay: property `sleeps` when > 0, otherwise 25. */
export const resolveMaxHolidayGuests = (sleeps?: number | null): number => {
  if (sleeps != null && Number.isFinite(sleeps) && sleeps > 0) {
    return Math.floor(sleeps)
  }
  return DEFAULT_MAX_HOLIDAY_GUESTS
}

/** Clamp a guest count into `1…maxGuests`. */
export const clampHolidayGuestCount = (value: number, maxGuests: number): number => {
  const max = Math.max(MIN_HOLIDAY_GUESTS, Math.floor(maxGuests))
  if (!Number.isFinite(value) || value < MIN_HOLIDAY_GUESTS) return MIN_HOLIDAY_GUESTS
  return Math.min(Math.floor(value), max)
}

export const parseHolidayGuestCount = (guests?: string): number => {
  if (!guests || guests === 'any') return 2
  const parsed = parseInt(guests.replace(/\D/g, ''), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 2
}

/**
 * Resolve listing guest filter to a CRM `$gte` sleeps value.
 * Custom ("other") values are clamped to 1–{@link DEFAULT_MAX_HOLIDAY_GUESTS}.
 */
export const resolveHolidayGuestsFilterCount = (
  guests?: string,
  guestsCustom?: string,
): number | undefined => {
  if (!guests || guests === 'any') return undefined

  if (guests === 'other') {
    const parsed = parseInt(guestsCustom?.replace(/\D/g, '') ?? '', 10)
    if (!Number.isFinite(parsed) || parsed < MIN_HOLIDAY_GUESTS) return undefined
    return clampHolidayGuestCount(parsed, DEFAULT_MAX_HOLIDAY_GUESTS)
  }

  const parsed = parseInt(guests.replace(/\D/g, ''), 10)
  if (!Number.isFinite(parsed) || parsed < MIN_HOLIDAY_GUESTS) return undefined
  return clampHolidayGuestCount(parsed, DEFAULT_MAX_HOLIDAY_GUESTS)
}

export type HolidayPriceVariant = 'listing' | 'detail'

export type HolidayPriceDisplay = {
  label: string
  summary?: string
  quote?: HolidayRentalQuote
  /** Nightly villa rate — used for sorting */
  nightlyRate?: number
}

export const HOLIDAY_SELECT_DATES_LABEL = 'Select dates for price'
/** Canonical English label — translate at display time via `useTranslation`. */
export const PRICE_ON_DEMAND_LABEL = 'Price on demand'
export const HOLIDAY_PRICE_ON_DEMAND_LABEL = PRICE_ON_DEMAND_LABEL

/** Active `rental_seasons` nightly rate for a given date (defaults to today). */
export const resolveSeasonNightlyRateForDate = (
  property: Record<string, unknown>,
  date: Date = new Date(),
): number | undefined => {
  const season = findSeasonForDate(parseRentalSeasons(property), date)
  if (!season) return undefined
  const rate = getDailyRateForSeason(season)
  return rate != null && rate > 0 ? rate : undefined
}

export const resolveHolidayPriceDisplay = ({
  property,
  periodFrom,
  periodTo,
  guests,
  variant = 'listing',
}: {
  property: Record<string, unknown>
  periodFrom?: string
  periodTo?: string
  guests?: string
  variant?: HolidayPriceVariant
}): HolidayPriceDisplay => {
  const seasons = parseRentalSeasons(property)
  const hasDates = Boolean(periodFrom?.trim() && periodTo?.trim())

  if (hasDates) {
    const guestCount = parseHolidayGuestCount(guests)
    const minimumStay = resolvePropertyMinimumStay(property)

    // Prefer CRM stay total when present (`short_term_rental_price` includes cleaning).
    // Dated holiday lists are enriched via calculate-rental-price in the commercial-properties
    // proxy (raw booking_search often returns 0 / omits bookings). Detail uses the same API.
    const crmStayTotal = pickCrmStayTotal(property)
    const from = parseDateOnly(periodFrom!)
    const to = parseDateOnly(periodTo!)
    const nights = from && to ? countNights(from, to) : 0

    if (crmStayTotal != null && nights > 0) {
      const dailyPrice = crmStayTotal / nights
      const stayQuote: HolidayRentalQuote = {
        nights,
        guests: guestCount,
        dailyPrice,
        totalPrice: crmStayTotal,
        perPersonPerNight: dailyPrice / guestCount,
        minimumPeriod: minimumStay,
      }
      return {
        label: formatHolidayStayNightlyRate(stayQuote),
        summary: formatHolidayStayTotalSummary(stayQuote),
        quote: stayQuote,
        nightlyRate: dailyPrice,
      }
    }

    const quote = calculateHolidayRentalQuote({
      seasons,
      checkIn: periodFrom!,
      checkOut: periodTo!,
      guests: guestCount,
      minimumStay,
    })

    if (!quote) {
      return { label: HOLIDAY_PRICE_ON_DEMAND_LABEL }
    }

    // Fallback: fold mandatory cleaning from bookings into the all-in nightly rate.
    const cleaningFee = resolvePropertyCleaningFee(property) ?? 0
    if (cleaningFee > 0) {
      const totalPrice = quote.totalPrice + cleaningFee
      const dailyPrice = totalPrice / quote.nights
      const stayQuote: HolidayRentalQuote = {
        ...quote,
        dailyPrice,
        totalPrice,
        perPersonPerNight: dailyPrice / quote.guests,
      }
      return {
        label: formatHolidayStayNightlyRate(stayQuote),
        summary: formatHolidayStayTotalSummary(stayQuote),
        quote: stayQuote,
        nightlyRate: dailyPrice,
      }
    }

    return {
      label: formatHolidayStayNightlyRate(quote),
      summary: formatHolidayStayTotalSummary(quote),
      quote,
      nightlyRate: quote.dailyPrice,
    }
  }

  // No stay selected: lowest discount (else gross) among seasons whose period_to is still ahead.
  // Missing seasons, or none still open, keep the active-season / on-demand fallback.
  const undatedRate = resolveUndatedHolidayDayPrice(seasons)
  const nightlyRate = undatedRate ?? resolveSeasonNightlyRateForDate(property)
  if (nightlyRate != null) {
    return {
      label:
        variant === 'detail'
          ? formatHolidayNightlyRate(nightlyRate)
          : formatHolidayListingNightlyRate(nightlyRate),
      nightlyRate,
    }
  }

  return { label: HOLIDAY_PRICE_ON_DEMAND_LABEL }
}

export const parseCRMPropertyBookings = (
  record: Record<string, unknown>,
): import('@/utilities/holidayRentalPricing').CRMPropertyBooking[] => {
  const bookings = record.bookings
  if (!Array.isArray(bookings)) return []
  return bookings.filter(
    (item) => !!item && typeof item === 'object',
  ) as import('@/utilities/holidayRentalPricing').CRMPropertyBooking[]
}
