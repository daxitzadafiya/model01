/** Hidden submission field for the page the visitor submitted from. */
export const CRM_SUBMISSION_PAGE_URL_FIELD = 'page_url'

export function isHttpPageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function getCurrentSubmissionPageUrl(): string {
  if (typeof window === 'undefined') return ''
  return window.location.href.trim()
}

export function withCrmSubmissionPageUrl<T extends { field: string; value: unknown }>(
  fields: T[],
  pageUrl = getCurrentSubmissionPageUrl(),
): T[] {
  const url = pageUrl.trim()
  if (!url || !isHttpPageUrl(url)) return fields
  if (fields.some((item) => item.field === CRM_SUBMISSION_PAGE_URL_FIELD)) return fields
  return [...fields, { field: CRM_SUBMISSION_PAGE_URL_FIELD, value: url } as T]
}

/** Appends ` Page: {url}` unless the message already contains that URL (brochure downloads). */
export function appendPageUrlToCrmMessage(message: string, pageUrl: string): string {
  const url = pageUrl.trim()
  if (!url || !isHttpPageUrl(url)) return message.trim()
  if (message.includes(url)) return message.trim()

  const pageLine = ` Page: ${url}`
  const base = message.trim()
  return base ? `${base}\n\n${pageLine}` : pageLine
}
