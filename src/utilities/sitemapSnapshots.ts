import { resolve } from 'node:path'

export const sitemapFilePattern = /^sitemap-(pages|posts|properties|projects)-[a-z]{2}\.xml$/

export function getSitemapSnapshotPath(filename: string): string {
  return resolve(process.env.SITEMAP_SNAPSHOT_DIR || '.sitemap-snapshots', filename)
}

export function buildSitemapIndex(entries: readonly { loc: string; lastmod: string }[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(
      ({ loc, lastmod }) =>
        `  <sitemap>
    <loc>${loc.replaceAll('&', '&amp;')}</loc>
    <lastmod>${lastmod}</lastmod>
  </sitemap>`,
    ),
    '</sitemapindex>',
    '',
  ].join('\n')
}
