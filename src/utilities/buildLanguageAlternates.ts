import type { LanguageMenuItem, Locale } from '@/i18n/config'
import { withLocalePrefix } from '@/i18n/localePath'

export function buildLanguageAlternates(
  path: string,
  locale: Locale,
  languageMenu: readonly LanguageMenuItem[],
  hrefForLocale: (locale: Locale) => string | undefined = (code) => withLocalePrefix(path, code),
) {
  const canonical = withLocalePrefix(path, locale)
  const languages: Record<string, string> = {}

  for (const { locale: code } of languageMenu) {
    const href = hrefForLocale(code)
    if (href) languages[code] = href
  }

  return {
    canonical: languages[locale] ?? canonical,
    ...(languages[locale] ? { languages } : {}),
  }
}
