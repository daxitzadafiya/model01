import type { ResolvedOptimaCrmSettings } from '@/settings/optimaCrm/shared'

export const PROPERTY_BROCHURE_PATH = '/api/crm/brochure'

/**
 * Resolves a same-origin brochure link (`/api/crm/brochure?modelId=…&lang=…`) to the Optima PDF URL.
 * The result contains the CRM user key and must only be used server-side.
 */
export function resolvePropertyBrochurePdfUrl(
  brochureUrl: string,
  crmSettings: Pick<ResolvedOptimaCrmSettings, 'contactUrl' | 'userKey' | 'brochureTemplateId'>,
): string | null {
  if (!brochureUrl.startsWith(`${PROPERTY_BROCHURE_PATH}?`)) return null

  const marker = new URL(brochureUrl, 'http://localhost')
  const modelId = marker.searchParams.get('modelId')
  const lang = marker.searchParams.get('lang')
  if (!modelId || !/^[a-zA-Z0-9_-]{1,100}$/.test(modelId) || !lang || !/^[A-Z]{2,8}$/.test(lang)) {
    return null
  }
  if (!crmSettings.contactUrl || !crmSettings.userKey || !crmSettings.brochureTemplateId)
    return null

  const url = new URL(crmSettings.contactUrl)
  url.searchParams.set('r', 'pdf')
  url.searchParams.set('user', crmSettings.userKey)
  url.searchParams.set('template_id', crmSettings.brochureTemplateId)
  url.searchParams.set('modelId', modelId)
  url.searchParams.set('lang', lang)
  url.searchParams.set('model_name', 'commercial_properties')
  return url.toString()
}
