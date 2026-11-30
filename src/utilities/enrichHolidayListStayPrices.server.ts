/**
 * Optima `commercial_properties` + `booking_search` often returns
 * `short_term_rental_price: 0` and omits `bookings`, so list cards cannot
 * derive the all-in stay total. Fill prices via `calculate-rental-price`
 * (same source as the property detail booking panel).
 */
import { calculateHolidayRentalPriceFromOptimaCrm } from '@/utilities/calculateHolidayRentalPriceFromOptimaCrm'
import { HOLIDAY_STAY_TIMEZONE } from '@/utilities/holidayStayTimes'

const unixSecondsToDateKey = (
  seconds: number,
  timeZone: string = HOLIDAY_STAY_TIMEZONE,
): string | undefined => {
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined

  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(seconds * 1000))

  return /^\d{4}-\d{2}-\d{2}$/.test(formatted) ? formatted : undefined
}

const pickPositiveStayTotal = (property: Record<string, unknown>): number | undefined => {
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

const isBookingSearchQuery = (query: Record<string, unknown>): boolean => {
  const flag = query.booking_search
  return flag === 1 || flag === true || flag === '1'
}

/**
 * When the listing body is a dated holiday `booking_search`, attach CRM stay
 * totals onto each doc so `resolveHolidayPriceDisplay` can show total÷nights.
 */
export async function enrichCrmListWithHolidayStayPrices(
  data: unknown,
  body: Record<string, unknown>,
): Promise<unknown> {
  const query = body.query
  if (!query || typeof query !== 'object' || Array.isArray(query)) return data

  const q = query as Record<string, unknown>
  if (!isBookingSearchQuery(q)) return data

  const fromTs =
    typeof q.rental_period_from === 'number'
      ? q.rental_period_from
      : Number(q.rental_period_from)
  const toTs =
    typeof q.rental_period_to === 'number' ? q.rental_period_to : Number(q.rental_period_to)
  if (!Number.isFinite(fromTs) || !Number.isFinite(toTs) || toTs <= fromTs) return data

  const from = unixSecondsToDateKey(fromTs)
  const to = unixSecondsToDateKey(toTs)
  if (!from || !to) return data

  const isArray = Array.isArray(data)
  const record =
    !isArray && data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  const docs: unknown[] | null = isArray
    ? data
    : record && Array.isArray(record.docs)
      ? (record.docs as unknown[])
      : null
  if (!docs || docs.length === 0) return data

  const enrichedDocs = await Promise.all(
    docs.map(async (doc) => {
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return doc
      const property = doc as Record<string, unknown>
      if (pickPositiveStayTotal(property) != null) return property

      const ref = property.reference ?? property.ref
      if (ref == null || ref === '') return property

      const result = await calculateHolidayRentalPriceFromOptimaCrm({
        property: String(ref),
        from,
        to,
      })
      if (!result.ok) return property

      return {
        ...property,
        short_term_rental_price: result.shortTermRentalPrice,
        short_term_rental: result.shortTermRental,
      }
    }),
  )

  if (isArray) return enrichedDocs
  return { ...record!, docs: enrichedDocs }
}
