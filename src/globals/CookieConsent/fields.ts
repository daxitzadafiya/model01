import type { Condition, Field } from 'payload'

import {
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'

import { link } from '@/fields/link'
import { a, aString } from '@/utilities/adminI18n'

const usesBuiltInBanner: Condition = (_, siblingData) => siblingData?.provider !== 'script'

const bannerFields: Field[] = [
  {
    name: 'enabled',
    type: 'checkbox',
    defaultValue: true,
    label: a('admin.cookieConsent.enabled', 'Show cookie banner'),
    admin: { condition: usesBuiltInBanner },
  },
  {
    name: 'showCloseButton',
    type: 'checkbox',
    defaultValue: true,
    label: a('admin.cookieConsent.showCloseButton', 'Show close button'),
    admin: {
      condition: usesBuiltInBanner,
      description: a(
        'admin.cookieConsent.showCloseButton.description',
        'Lets visitors dismiss the banner for this session without saving a choice.',
      ),
    },
  },
  {
    name: 'title',
    type: 'text',
    localized: true,
    label: a('admin.cookieConsent.title', 'Title'),
    defaultValue: 'We use cookies',
    admin: {
      condition: usesBuiltInBanner,
      description: a(
        'admin.cookieConsent.title.description',
        'Short heading shown in the banner. Edit in English only. Other languages refresh via DeepL when English changes on save.',
      ),
    },
  },
  {
    name: 'content',
    type: 'richText',
    localized: true,
    label: a('admin.cookieConsent.content', 'Cookie message'),
    admin: {
      condition: usesBuiltInBanner,
      description: a(
        'admin.cookieConsent.content.description',
        'Explain which cookies you use and why. Shown in the banner body. Edit in English only. Other languages refresh via DeepL when English changes on save.',
      ),
    },
    editor: lexicalEditor({
      features: ({ rootFeatures }) => [
        ...rootFeatures,
        FixedToolbarFeature(),
        InlineToolbarFeature(),
      ],
    }),
  },
  {
    type: 'row',
    admin: { condition: usesBuiltInBanner },
    fields: [
      {
        name: 'acceptLabel',
        type: 'text',
        localized: true,
        defaultValue: 'Accept all',
        required: true,
        label: a('admin.cookieConsent.acceptLabel', 'Accept Label'),
        admin: {
          width: '50%',
          description: a(
            'admin.cookieConsent.acceptLabel.description',
            'Edit in English only. Other languages refresh via DeepL when English changes on save.',
          ),
        },
      },
      {
        name: 'rejectLabel',
        type: 'text',
        localized: true,
        defaultValue: 'Reject non-essential',
        label: a('admin.cookieConsent.rejectLabel', 'Reject Label'),
        admin: {
          width: '50%',
          description: a(
            'admin.cookieConsent.rejectLabel.description',
            'Leave empty to hide the reject button. Edit in English only. Other languages refresh via DeepL when English changes on save.',
          ),
        },
      },
    ],
  },
  link({
    appearances: false,
    overrides: {
      name: 'policyLink',
      label: a('admin.cookieConsent.policyLink', 'Cookie / privacy policy link'),
      admin: {
        condition: usesBuiltInBanner,
        description: a(
          'admin.cookieConsent.policyLink.description',
          'Optional link to your cookie or privacy policy page. Link label: Edit in English only. Other languages refresh via DeepL when English changes on save.',
        ),
      },
    },
  }),
  {
    type: 'row',
    admin: { condition: usesBuiltInBanner },
    fields: [
      {
        name: 'storageKey',
        type: 'text',
        defaultValue: 'horizon-cookie-consent',
        required: true,
        label: a('admin.cookieConsent.storageKey', 'Storage Key'),
        admin: {
          width: '50%',
          description: a(
            'admin.cookieConsent.storageKey.description',
            'Browser cookie name used to remember the visitor choice.',
          ),
        },
      },
      {
        name: 'expiryDays',
        type: 'number',
        defaultValue: 365,
        min: 1,
        max: 3650,
        required: true,
        label: a('admin.cookieConsent.expiryDays', 'Expiry Days'),
        admin: {
          width: '50%',
          description: a(
            'admin.cookieConsent.expiryDays.description',
            'How long the choice is remembered (days).',
          ),
        },
      },
    ],
  },
]

export const cookieConsentFields: Field[] = [
  {
    name: 'provider',
    type: 'select',
    defaultValue: 'banner',
    label: a('admin.cookieConsent.provider', 'Consent provider'),
    options: [
      { label: a('admin.cookieConsent.provider.banner', 'Built-in banner'), value: 'banner' },
      { label: a('admin.cookieConsent.provider.script', 'External script'), value: 'script' },
    ],
  },
  {
    name: 'consentScript',
    type: 'textarea',
    label: a('admin.cookieConsent.consentScript', 'Cookie consent script'),
    admin: {
      condition: (_, siblingData) => siblingData?.provider === 'script',
      rows: 6,
      description: a(
        'admin.cookieConsent.consentScript.description',
        'Paste the full <script> tags from your consent provider. If the snippet is saved in Settings → Integrations → Custom Scripts, remove it there when moving it here.',
      ),
    },
    validate: (value: string | null | undefined, { siblingData, req }) =>
      !(siblingData && 'provider' in siblingData && siblingData.provider === 'script') ||
      Boolean(value?.trim()) ||
      aString(
        'admin.cookieConsent.consentScript.required',
        'Enter a cookie consent script to use the external provider.',
        req.i18n?.language,
      ),
  },
  ...bannerFields,
]
