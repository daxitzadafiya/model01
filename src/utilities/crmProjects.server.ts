/**
 * Server-only CRM constructions / projects via Yii contact URL.
 */
import { promisify } from 'node:util'
import { gzip, gunzip } from 'node:zlib'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'

import { getFromCRMContactWithQueryUsingUserKey } from '@/utilities/crmApi.server'
import { slimCRMListProperties } from '@/utilities/crmListPropertySlim'
import { extractCRMList, extractCRMTotal, type CRMFetchResult } from '@/utilities/crmProperties'
import {
  buildCRMProjectsSearchParams,
  mapConstructionToPropertyRecord,
  type ProjectListFilters,
} from '@/utilities/crmProjects'

const CRM_LIST_REVALIDATE_SECONDS = 120

async function fetchCRMProjectsServerLive(
  queryKey: string,
  locale: string,
): Promise<CRMFetchResult> {
  const searchParams = new URLSearchParams(queryKey)
  const response = await getFromCRMContactWithQueryUsingUserKey('constructions', searchParams)
  if (!response.ok) {
    throw new Error(`CRM constructions API failed (${response.status})`)
  }

  const data = (await response.json()) as unknown
  const list = slimCRMListProperties(
    extractCRMList(data).map((row) => mapConstructionToPropertyRecord(row, locale)),
  )
  const total = extractCRMTotal(data, list.length)

  console.info('[CRM constructions Yii GET]', {
    query: searchParams.toString(),
    count: list.length,
    total,
    references: list
      .slice(0, 5)
      .map((item) => item.reference)
      .filter(Boolean),
  })

  return { properties: list, total }
}

const compress = promisify(gzip)
const decompress = promisify(gunzip)
// Next serializes the cache envelope too. Base64 needs no additional JSON escaping.
const MAX_ENCODED_LENGTH = 2 * 1024 * 1024 - 4096

async function getCachedCRMProjectsList(queryKey: string, locale: string): Promise<CRMFetchResult> {
  let live: CRMFetchResult | undefined
  const read = unstable_cache(
    async (query: string, language: string) => {
      live = await fetchCRMProjectsServerLive(query, language)
      const compressed = await compress(JSON.stringify(live), { level: 1 })
      const encoded = compressed.toString('base64')
      // Cache only a marker for oversized results, never a truncated listing.
      return encoded.length <= MAX_ENCODED_LENGTH ? encoded : null
    },
    ['crm-constructions-yii-gzip-v2'],
    { revalidate: CRM_LIST_REVALIDATE_SECONDS, tags: ['crm-projects-list'] },
  )

  const encoded = await read(queryKey, locale)
  if (live) return live
  if (!encoded) return fetchCRMProjectsServerLive(queryKey, locale)
  const json = await decompress(Buffer.from(encoded, 'base64'))
  return JSON.parse(json.toString('utf8'))
}

export const fetchCRMProjectsServer = cache(
  async (
    input:
      | Record<string, unknown>
      | {
          page: number
          pageSize: number
          filters?: ProjectListFilters
          sortParams?: Record<string, unknown>
        },
    options?: { locale?: string },
  ): Promise<CRMFetchResult> => {
    const locale = options?.locale ?? 'en'

    let searchParams: URLSearchParams
    if (
      input &&
      typeof input === 'object' &&
      '_yiiSearchParams' in input &&
      typeof (input as { _yiiSearchParams?: unknown })._yiiSearchParams === 'string'
    ) {
      searchParams = new URLSearchParams(
        (input as { _yiiSearchParams: string })._yiiSearchParams,
      )
    } else if (
      input &&
      typeof input === 'object' &&
      'page' in input &&
      'pageSize' in input &&
      typeof (input as { page: unknown }).page === 'number'
    ) {
      const opts = input as {
        page: number
        pageSize: number
        filters?: ProjectListFilters
        sortParams?: Record<string, unknown>
      }
      searchParams = buildCRMProjectsSearchParams(opts)
    } else {
      // Legacy body from buildCRMProjectsQuery
      const body = input as Record<string, unknown>
      const optionsObj =
        body.options && typeof body.options === 'object'
          ? (body.options as Record<string, unknown>)
          : {}
      searchParams = buildCRMProjectsSearchParams({
        page: Number(optionsObj.page) || 1,
        pageSize: Number(optionsObj.limit ?? optionsObj.page_size) || 11,
        sortParams:
          optionsObj.sort && typeof optionsObj.sort === 'object'
            ? (optionsObj.sort as Record<string, unknown>)
            : undefined,
      })
    }

    return getCachedCRMProjectsList(searchParams.toString(), locale)
  },
)
