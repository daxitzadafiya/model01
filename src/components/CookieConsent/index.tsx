import React from 'react'

import type { CookieConsent as CookieConsentGlobal } from '@/payload-types'

import { CookieBanner } from './CookieBanner'

export function CookieConsent({ data }: { data: CookieConsentGlobal }) {
  if (data.provider === 'script' || !data.enabled) {
    return null
  }

  return (
    <CookieBanner
      acceptLabel={data.acceptLabel ?? 'Accept all'}
      content={data.content ?? null}
      enabled={Boolean(data.enabled)}
      expiryDays={data.expiryDays ?? 365}
      policyLink={data.policyLink ?? null}
      rejectLabel={data.rejectLabel}
      showCloseButton={data.showCloseButton ?? true}
      storageKey={data.storageKey ?? 'horizon-cookie-consent'}
      title={data.title}
    />
  )
}
