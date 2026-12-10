import type { GlobalConfig } from 'payload'

import { a } from '@/utilities/adminI18n'

import { cookieConsentFields } from './fields'
import { autoTranslateCookieConsentContent } from './hooks/autoTranslateCookieConsentContent'
import { revalidateCookieConsent } from './hooks/revalidateCookieConsent'
import { adminOnly } from '@/access/adminOnly'

export const CookieConsent: GlobalConfig = {
  slug: 'cookieConsent',
  label: a('admin.cookieConsent.label', 'Cookie consent'),
  access: {
    read: adminOnly,
    update: adminOnly,
  },
  admin: {
    description: a(
      'admin.cookieConsent.providerDescription',
      'Choose the built-in banner or an external cookie consent script. Edit localized banner copy in English; other locales update via DeepL on save.',
    ),
  },
  fields: cookieConsentFields,
  hooks: {
    afterChange: [autoTranslateCookieConsentContent, revalidateCookieConsent],
  },
}
