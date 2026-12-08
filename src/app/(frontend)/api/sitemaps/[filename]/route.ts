import { readFile } from 'node:fs/promises'

import { getSitemapSnapshotPath, sitemapFilePattern } from '@/utilities/sitemapSnapshots'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params
  if (filename !== 'sitemap.xml' && !sitemapFilePattern.test(filename)) {
    return new Response(null, { status: 404 })
  }

  try {
    return new Response(await readFile(getSitemapSnapshotPath(filename), 'utf8'), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' },
    })
  } catch (error) {
    if (filename !== 'sitemap.xml' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return new Response(null, { status: 404 })
    }
    console.error('Could not read sitemap snapshot', error)
    return new Response('Sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '300' },
    })
  }
}
