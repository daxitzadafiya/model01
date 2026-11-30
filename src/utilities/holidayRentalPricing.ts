import { formatPriceAmount, PRICE_FRACTION_DIGITS } from '@/utilities/formatPriceAmount'

/** Vacation rental pricing — weekly seasonal rates, nights, per-person display. */

/** Duration discount on a CRM `rental_seasons` entry (`discount_price` is the daily rate). */
export type RentalSeasonDiscount = {
  number_days?: number
  discount_percent?: number
  discount_price?: number | string
}

export type RentalSeason = {
  period_from?: string | number
  period_to?: string | number
  price_per_day?: number
  gross_day_price?: number
  price_per_week?: number
  weekly_price?: number
  gross_price?: number
  pricing_type?: string
  minimum_period?: number
  discount?: RentalSeasonDiscount | RentalSeasonDiscount[] | null
}

export type HolidayRentalQuote = {
  nights: number
  guests: number
  /** Average daily villa rate across the stay */
  dailyPrice: number
  totalPrice: number
  /** Display-only: dailyPrice ÷ guests */
  perPersonPerNight: number
  /** Effective minimum nights (property `minimum_stay` and/or season `minimum_period`) */
  minimumPeriod: number
}

/** Fallback when CRM `minimum_stay` is missing. */
export const DEFAULT_MINIMUM_STAY = 1

const MS_PER_DAY = 24 * 60 * 60 * 1000

const pickNumber = (candidate: unknown): number | undefined => {
  if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate
  if (typeof candidate === 'string') {
    const parsed = Number(candidate.replace(/[^\d.-]/g, ''))
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

export const parseDateOnly = (value?: string): Date | null => {
  if (!value?.trim()) return null
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

export const toDateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const countNights = (checkIn: Date, checkOut: Date): number => {
  const diff = checkOut.getTime() - checkIn.getTime()
  return Math.max(0, Math.round(diff / MS_PER_DAY))
}

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate())

const parseSeasonBoundary = (value: unknown): Date | null => {
  if (value == null || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value
    const date = new Date(ms)
    return Number.isFinite(date.getTime()) ? startOfDay(date) : null
  }
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? startOfDay(new Date(parsed)) : null
}

export const seasonCoversDate = (season: RentalSeason, date: Date): boolean => {
  const from = parseSeasonBoundary(season.period_from)
  const to = parseSeasonBoundary(season.period_to)
  if (!from || !to) return false
  const day = startOfDay(date).getTime()
  return day >= from.getTime() && day <= to.getTime()
}

export const getDailyRateForSeason = (season: RentalSeason): number | undefined => {
  const perDay = pickNumber(season.price_per_day) ?? pickNumber(season.gross_day_price)
  if (perDay != null && perDay > 0) return perDay

  const weekly =
    pickNumber(season.price_per_week) ??
    pickNumber(season.weekly_price) ??
    pickNumber(season.gross_price)
  if (weekly != null && weekly > 0) return weekly / 7

  return perDay != null && perDay > 0 ? perDay : undefined
}

export const findSeasonForDate = (
  seasons: RentalSeason[],
  date: Date,
): RentalSeason | undefined => seasons.find((season) => seasonCoversDate(season, date))

const collectSeasonDiscountDayPrices = (season: RentalSeason): number[] => {
  const raw = season.discount
  if (raw == null) return []

  const items = Array.isArray(raw) ? raw : [raw]
  const prices: number[] = []

  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const price = pickNumber(item.discount_price)
    if (price != null && price > 0) prices.push(price)
  }

  return prices
}

/**
 * CRM season boundary as an absolute instant.
 * Unix values are seconds or milliseconds; ISO strings keep their offset.
 * Unlike `parseSeasonBoundary`, this does not snap to local midnight.
 */
const parseSeasonInstantMs = (value: unknown): number | undefined => {
  if (value == null || value === '') return undefined

  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value
    return Number.isFinite(ms) ? ms : undefined
  }

  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const asNumber = Number(trimmed)
    if (!Number.isFinite(asNumber) || asNumber <= 0) return undefined
    const ms = asNumber < 1_000_000_000_000 ? asNumber * 1000 : asNumber
    return Number.isFinite(ms) ? ms : undefined
  }

  const parsed = Date.parse(trimmed)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** `period_to` is present and still later than `now` (full timestamp, not calendar day). */
const isUpcomingRentalSeason = (season: RentalSeason, nowMs: number): boolean => {
  const periodToMs = parseSeasonInstantMs(season.period_to)
  if (periodToMs == null) return false
  return periodToMs > nowMs
}

/**
 * Undated holiday listing rate from upcoming `rental_seasons`.
 * Lowest `discount_price` when any eligible season has a discount; otherwise lowest `gross_day_price`.
 */
export const resolveUndatedHolidayDayPrice = (
  seasons: RentalSeason[],
  now: Date = new Date(),
): number | undefined => {
  if (seasons.length === 0) return undefined

  const eligible = seasons.filter((season) => isUpcomingRentalSeason(season, now.getTime()))
  if (eligible.length === 0) return undefined

  const discounted: number[] = []
  for (const season of eligible) {
    discounted.push(...collectSeasonDiscountDayPrices(season))
  }
  if (discounted.length > 0) return Math.min(...discounted)

  const gross: number[] = []
  for (const season of eligible) {
    const price = pickNumber(season.gross_day_price)
    if (price != null && price > 0) gross.push(price)
  }
  if (gross.length > 0) return Math.min(...gross)

  return undefined
}

export const parseRentalSeasons = (property: Record<string, unknown>): RentalSeason[] => {
  const raw = property.rental_seasons
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is RentalSeason => !!item && typeof item === 'object')
}

/**
 * CRM property `minimum_stay.saty_number` (API typo) — defaults to 1 when absent.
 * Also accepts corrected `stay_number` if the CRM ever fixes the key.
 */
export const resolvePropertyMinimumStay = (property: Record<string, unknown>): number => {
  const raw = property.minimum_stay
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const stay = raw as Record<string, unknown>
    const value = pickNumber(stay.saty_number) ?? pickNumber(stay.stay_number)
    if (value != null && value > 0) return Math.floor(value)
  }
  return DEFAULT_MINIMUM_STAY
}

export const calculateHolidayRentalQuote = ({
  seasons,
  checkIn,
  checkOut,
  guests = 1,
  minimumStay = DEFAULT_MINIMUM_STAY,
}: {
  seasons: RentalSeason[]
  checkIn: string
  checkOut: string
  guests?: number
  /** Property-level minimum nights from CRM `minimum_stay` (default 1). */
  minimumStay?: number
}): HolidayRentalQuote | null => {
  const from = parseDateOnly(checkIn)
  const to = parseDateOnly(checkOut)
  if (!from || !to || to <= from || seasons.length === 0) return null

  const nights = countNights(from, to)
  if (nights <= 0) return null

  let total = 0
  let seasonMinimumPeriod: number | undefined
  const cursor = new Date(from)

  for (let night = 0; night < nights; night++) {
    const season = findSeasonForDate(seasons, cursor)
    if (!season) return null

    const daily = getDailyRateForSeason(season)
    if (daily == null || daily <= 0) return null

    total += daily

    const seasonMinimum = pickNumber(season.minimum_period)
    if (seasonMinimum != null && seasonMinimum > 0) {
      seasonMinimumPeriod =
        seasonMinimumPeriod == null
          ? seasonMinimum
          : Math.max(seasonMinimumPeriod, seasonMinimum)
    }

    cursor.setDate(cursor.getDate() + 1)
  }

  const guestCount = Math.max(1, guests)
  const dailyPrice = total / nights
  const propertyMinimum =
    minimumStay != null && Number.isFinite(minimumStay) && minimumStay > 0
      ? Math.floor(minimumStay)
      : DEFAULT_MINIMUM_STAY

  return {
    nights,
    guests: guestCount,
    dailyPrice,
    totalPrice: total,
    perPersonPerNight: dailyPrice / guestCount,
    minimumPeriod: Math.max(propertyMinimum, seasonMinimumPeriod ?? DEFAULT_MINIMUM_STAY),
  }
}

export const HOLIDAY_PRICE_FRACTION_DIGITS = PRICE_FRACTION_DIGITS

/** Format a euro amount; omits trailing `.00` (e.g. €45.56, €56). */
export const formatEuro = (amount: number): string => `€${formatPriceAmount(amount)}`

export const formatHolidayPerPersonNight = (quote: HolidayRentalQuote): string =>
  `${formatEuro(quote.perPersonPerNight)} per person / night`

export const formatHolidayNightlyRate = (nightlyRate: number): string =>
  `${formatEuro(nightlyRate)} /night`

export const formatHolidayListingNightlyRate = (nightlyRate: number): string =>
  formatHolidayNightlyRate(nightlyRate)

export const formatHolidayStayNightlyRate = (quote: HolidayRentalQuote): string =>
  formatHolidayNightlyRate(quote.dailyPrice)

export const formatHolidayTotalSummary = (quote: HolidayRentalQuote): string => {
  const total = quote.perPersonPerNight * quote.guests * quote.nights
  return `${formatEuro(quote.perPersonPerNight)} × ${quote.guests} guests × ${quote.nights} nights ≈ ${formatEuro(total)}`
}

export const formatHolidayStayTotalSummary = (quote: HolidayRentalQuote): string =>
  `${formatEuro(quote.dailyPrice)} × ${quote.nights} nights ≈ ${formatEuro(quote.totalPrice)}`

/** CRM `security_deposit` from property view-by-ref (optional). */
export const resolvePropertySecurityDeposit = (
  property: Record<string, unknown>,
): number | undefined => {
  const value = pickNumber(property.security_deposit)
  if (value == null || value < 0) return undefined
  return value
}


export type CRMCleaningExtra = {
  price?: number | string
  charge_to?: string
  subject?: string
  activate_for?: string
  reference?: string
}

const bookingTimestampMs = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1_000_000_000_000 ? value * 1000 : value
  }
  if (value == null || value === '') return 0
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Mandatory final-cleaning fee charged to the guest.
 * Optima does not expose this as a top-level property field — resolve from the
 * newest booking's `extras_cleaning` (client charge), else `total_extras`.
 */
export const resolvePropertyCleaningFee = (
  property: Record<string, unknown>,
): number | undefined => {
  const bookings = property.bookings
  if (!Array.isArray(bookings) || bookings.length === 0) return undefined

  const ordered = bookings
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((booking) => ({
      booking,
      ts: bookingTimestampMs(
        booking.created_at ?? booking.updated_at ?? booking.date_from ?? booking.arrival,
      ),
    }))
    .sort((a, b) => b.ts - a.ts)

  for (const { booking } of ordered) {
    const extras = booking.extras_cleaning
    if (Array.isArray(extras) && extras.length > 0) {
      let total = 0
      let found = false
      for (const extra of extras) {
        if (!extra || typeof extra !== 'object') continue
        const row = extra as CRMCleaningExtra
        const chargeTo = String(row.charge_to ?? '')
          .trim()
          .toLowerCase()
        if (chargeTo && chargeTo !== 'client') continue
        const price = pickNumber(row.price)
        if (price != null && price > 0) {
          total += price
          found = true
        }
      }
      if (found) return total
    }

    const totalExtras = pickNumber(booking.total_extras)
    if (totalExtras != null && totalExtras > 0) return totalExtras
  }

  return undefined
}

export type CRMPropertyBooking = {
  _id?: string
  /** Legacy aliases */
  arrival?: number | string
  departure?: number | string
  /** Optima view-by-ref fields */
  date_from?: number | string
  date_until?: number | string
  date_range?: number[]
  nights?: number
  sleeps?: string | number
  total_guests?: number
  status?: string
  client_name?: string
  end_price?: number
  new_price?: number
  reference?: string
  created_at?: string
  updated_at?: string
  /** Mandatory cleaning extras charged on the booking. */
  extras_cleaning?: CRMCleaningExtra[]
  total_extras?: number
}

export const parseBookingTimestamp = (value: unknown): Date | null => {
  if (value == null || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value
    const date = new Date(ms)
    return Number.isFinite(date.getTime()) ? startOfDay(date) : null
  }
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? startOfDay(new Date(parsed)) : null
}

/** Occupied night keys for one CRM booking (prefers `date_range`, then from/until). */
export const getBookingOccupiedDateKeys = (booking: CRMPropertyBooking): string[] => {
  const keys: string[] = []

  if (Array.isArray(booking.date_range) && booking.date_range.length > 0) {
    for (const ts of booking.date_range) {
      const day = parseBookingTimestamp(ts)
      if (day) keys.push(toDateKey(day))
    }
    return keys
  }

  const arrival = parseBookingTimestamp(booking.date_from ?? booking.arrival)
  const departure = parseBookingTimestamp(booking.date_until ?? booking.departure)
  if (!arrival || !departure || departure <= arrival) return keys

  const cursor = new Date(arrival)
  while (cursor < departure) {
    keys.push(toDateKey(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }

  return keys
}

/** Occupied nights from CRM `bookings` on property detail responses. */
export const getBlockedDateKeys = (bookings: CRMPropertyBooking[]): Set<string> => {
  const blocked = new Set<string>()

  for (const booking of bookings) {
    for (const key of getBookingOccupiedDateKeys(booking)) {
      blocked.add(key)
    }
  }

  return blocked
}

export type BookingDisplayStatus = 'enquiry' | 'booked' | 'other'

export const resolveBookingDisplayStatus = (status?: string): BookingDisplayStatus => {
  const normalized = status?.trim().toLowerCase() ?? ''
  if (normalized === 'enquiry' || normalized === 'inquiry') return 'enquiry'
  if (
    normalized === 'booked' ||
    normalized === 'confirmed' ||
    normalized === 'paid' ||
    normalized === 'active'
  ) {
    return 'booked'
  }
  return 'other'
}

export const formatBookingDisplayDate = (value: unknown): string => {
  const date = parseBookingTimestamp(value)
  if (!date) return '—'
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export const formatBookingDateRange = (booking: CRMPropertyBooking): string => {
  const from = booking.date_from ?? booking.arrival
  const until = booking.date_until ?? booking.departure
  return `${formatBookingDisplayDate(from)} – ${formatBookingDisplayDate(until)}`
}

export const resolveBookingGuestCount = (booking: CRMPropertyBooking): number | undefined => {
  const total = pickNumber(booking.total_guests)
  if (total != null && total > 0) return total
  const sleeps = pickNumber(booking.sleeps)
  if (sleeps != null && sleeps > 0) return sleeps
  return undefined
}

export const resolveBookingPrice = (booking: CRMPropertyBooking): number | undefined => {
  const endPrice = pickNumber(booking.end_price)
  if (endPrice != null && endPrice > 0) return endPrice
  const newPrice = pickNumber(booking.new_price)
  if (newPrice != null && newPrice > 0) return newPrice
  return undefined
}

export const sortBookingsByArrival = (bookings: CRMPropertyBooking[]): CRMPropertyBooking[] =>
  [...bookings].sort((a, b) => {
    const aTs = parseBookingTimestamp(a.date_from ?? a.arrival)?.getTime() ?? 0
    const bTs = parseBookingTimestamp(b.date_from ?? b.arrival)?.getTime() ?? 0
    return aTs - bTs
  })

export const isRangeAvailable = (
  blocked: Set<string>,
  checkIn: string,
  checkOut: string,
): boolean => {
  const from = parseDateOnly(checkIn)
  const to = parseDateOnly(checkOut)
  if (!from || !to || to <= from) return false

  const cursor = new Date(from)
  const nights = countNights(from, to)

  for (let night = 0; night < nights; night++) {
    if (blocked.has(toDateKey(cursor))) return false
    cursor.setDate(cursor.getDate() + 1)
  }

  return true
}
