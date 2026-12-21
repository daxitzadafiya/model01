/**
 * Server proxy for Optima CRM property brochure PDFs, so the CRM user key never reaches the browser.
 */
import { NextResponse } from 'next/server'

import { getOptimaCrmSettings } from '@/settings/optimaCrm/server'
import {
  PROPERTY_BROCHURE_PATH,
  resolvePropertyBrochurePdfUrl,
} from '@/utilities/propertyBrochure.server'

export async function GET(request: Request) {
  const { search, searchParams } = new URL(request.url)
  const target = resolvePropertyBrochurePdfUrl(
    `${PROPERTY_BROCHURE_PATH}${search}`,
    await getOptimaCrmSettings(),
  )
  if (!target) {
    return NextResponse.json({ error: 'Brochure not available' }, { status: 404 })
  }

  try {
    const response = await fetch(target, { cache: 'no-store' })
    if (!response.ok || !response.body) {
      return NextResponse.json({ error: `CRM API failed (${response.status})` }, { status: 502 })
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `inline; filename="brochure-${searchParams.get('modelId')}.pdf"`,
        'Content-Type': 'application/pdf',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    console.error('CRM brochure proxy error')
    return NextResponse.json({ error: 'CRM brochure request failed' }, { status: 502 })
  }
}
