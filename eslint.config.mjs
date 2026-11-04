import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

/**
 * Layering and integrity-wall rules (ADR 0001, ADR 0006).
 *
 * ESLint does NOT merge `no-restricted-imports` options across config blocks (the last matching
 * block wins), so every block below states its COMPLETE pattern list built from the named sets.
 */
const MSG = {
  dev: 'src/dev is for tests and local tooling only. Nothing shipped may import it.',
  commerce:
    'Integrity wall (ADR 0006): community, social, identity, seat, venue and 3D code must never import commerce.',
  framework: 'src/domain is pure TypeScript: no React, Next, Three, zustand or Supabase imports.',
  upper: 'Domain code must not import from UI, app, state, data or 3D layers.',
  commerceIsolation:
    'Integrity wall (ADR 0006): commerce may only import from itself and src/domain/shared.',
  stadium3d: 'stadium3d is a leaf layer: it must not import features, app, state or data.',
}

const DEV = { regex: '(^|/)dev(/|$)', message: MSG.dev }
const COMMERCE = { regex: '(^|/)commerce(/|$)', message: MSG.commerce }
const FRAMEWORK = {
  group: [
    'react',
    'react/*',
    'react-dom',
    'react-dom/*',
    'next',
    'next/*',
    'three',
    'three/*',
    '@react-three/*',
    '@supabase/*',
    'zustand',
    'zustand/*',
  ],
  message: MSG.framework,
}
const UPPER = {
  regex: '^@/(app|features|state|components|data|stadium3d)(/|$)',
  message: MSG.upper,
}
const STADIUM_UPPER = {
  regex: '^@/(app|features|state|components|data)(/|$)',
  message: MSG.stadium3d,
}
const COMMERCE_ISOLATION = {
  regex:
    '(^@/domain/(?!shared(/|$)|commerce(/|$))|(^|/)(community|social|identity|seats|venue|venues|partners|stadium3d)(/|$)|^@/(app|features|state|components|data)(/|$))',
  message: MSG.commerceIsolation,
}

const restrict = (...patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
})

const WALL_DOMAIN_DIRS = ['community', 'social', 'identity', 'seats', 'venue']

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'node_modules/**',
    'playwright-report/**',
    'test-results/**',
    'data/private/**',
  ]),

  // Default for everything under src: nothing shipped may import src/dev.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: restrict(DEV),
  },

  // Pure domain code (non-commerce, non-wall dirs such as shared, partners).
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: restrict(DEV, FRAMEWORK, UPPER),
  },

  // The wall: community / social / identity / seats / venue domain code can never see commerce.
  {
    files: WALL_DOMAIN_DIRS.map((d) => `src/domain/${d}/**/*.{ts,tsx}`),
    rules: restrict(DEV, COMMERCE, FRAMEWORK, UPPER),
  },

  // 3D and venue configuration are leaf layers and also cannot see commerce.
  {
    files: ['src/stadium3d/**/*.{ts,tsx}'],
    rules: restrict(DEV, COMMERCE, STADIUM_UPPER),
  },
  {
    files: ['src/venues/**/*.{ts,tsx}'],
    rules: restrict(DEV, COMMERCE, FRAMEWORK, UPPER),
  },

  // Commerce may only look at itself and the shared id types.
  {
    files: ['src/domain/commerce/**/*.{ts,tsx}'],
    rules: restrict(DEV, FRAMEWORK, COMMERCE_ISOLATION),
  },

  // src/dev and tests are exempt (they exist to exercise the boundary).
  {
    files: ['src/dev/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}', 'scripts/**/*.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
])
