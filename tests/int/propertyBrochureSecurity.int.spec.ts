import { describe, expect, it } from 'vitest'
import { buildPropertyBrochurePdfUrl } from '@/utilities/propertyBrochure'

describe('brochure request', () => {
  it('uses a same-origin marker without CRM credentials', () => {
    const url = buildPropertyBrochurePdfUrl({ id: 'example-123' }, 'en')
    expect(url).toBe('/api/crm/brochure?modelId=example-123&lang=EN')
    expect(url).not.toContain('user=')
  })

  it('requires a property id', () => {
    expect(buildPropertyBrochurePdfUrl({}, 'en')).toBeUndefined()
  })
})
