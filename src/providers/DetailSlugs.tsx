'use client'

import { createContext, useContext } from 'react'
import type { DetailSlugs as SlugMap } from '@/utilities/detailPaths'

const DetailSlugs = createContext<SlugMap>({})
export const DetailSlugsProvider = DetailSlugs.Provider
export const useDetailSlugs = () => useContext(DetailSlugs)
