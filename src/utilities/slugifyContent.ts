// Payload's default slugifier removes non-ASCII letters, including Cyrillic.
export function slugifyContent({ valueToSlugify }: { valueToSlugify?: unknown }) {
  if (typeof valueToSlugify !== 'string') return undefined

  const slug = valueToSlugify
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’ʼ]/gu, '')
    .replace(/[^\p{L}\p{N}\p{M}_]+/gu, '-')
    .replace(/^-+|-+$/g, '')

  return /[\p{L}\p{N}]/u.test(slug) ? slug : undefined
}
