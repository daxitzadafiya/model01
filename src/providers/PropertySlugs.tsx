'use client'

import { createContext, useContext } from 'react'
import type { ContentSlugs } from '@/utilities/contentPaths'

const PropertySlugs = createContext<ContentSlugs>({})
export const PropertySlugsProvider = PropertySlugs.Provider
export const usePropertySlugs = () => useContext(PropertySlugs)
