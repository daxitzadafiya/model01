import { seedOptimaCrmSettings } from '@/settings/optimaCrm/client'
import {
  EMPTY_OPTIMA_CRM_SETTINGS,
  readOptimaCrmEnvConfig,
  resolveOptimaCrmSettingsFromGlobal,
  similarCommercialsQueryClause,
  type ResolvedOptimaCrmSettings,
  type SimilarCommercialsMode,
} from '@/settings/optimaCrm/shared'
import { getLiveGlobal } from '@/utilities/getGlobals'

/** Always read Optima CRM settings live from the database (never Next.js cache). */
export async function getOptimaCrmSettings(): Promise<ResolvedOptimaCrmSettings> {
  const credentials = {
    apiKey: (process.env.CRM_API_KEY || process.env.NEXT_PUBLIC_CRM_API_KEY || '').trim(),
    userKey: (process.env.OPTIMA_USER_KEY || process.env.NEXT_PUBLIC_OPTIMA_USER_KEY || '').trim(),
  }
  try {
    const doc = await getLiveGlobal('optimaCrmSettings', 0)
    const resolved = { ...resolveOptimaCrmSettingsFromGlobal(doc), ...credentials }
    // Seed sync runtime config so normalize helpers see admin REF field choices on the server.
    seedOptimaCrmSettings({ ...resolved, apiKey: '', userKey: '' })
    return resolved
  } catch {
    return {
      ...EMPTY_OPTIMA_CRM_SETTINGS,
      ...readOptimaCrmEnvConfig(),
      ...credentials,
    }
  }
}

export async function getSimilarCommercialsQuery(): Promise<{
  similar_commercials: SimilarCommercialsMode
}> {
  const settings = await getOptimaCrmSettings()
  return similarCommercialsQueryClause(settings)
}

export type {
  PropertyReferenceField,
  ProjectReferenceField,
  ResolvedOptimaCrmSettings,
  SimilarCommercialsMode,
} from '@/settings/optimaCrm/shared'
