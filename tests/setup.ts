import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Vitest globals are off, so Testing Library's automatic cleanup is not registered.
afterEach(() => cleanup())

// Lookups share a one-per-second queue in the app; tests do not wait for it.
import { geoConfig } from '../src/lib/geo'
geoConfig.gapMs = 0
