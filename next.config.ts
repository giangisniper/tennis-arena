import type { NextConfig } from 'next'

/**
 * Static export is mandatory from day one (ADR 0001). Nothing in this project may
 * depend on a Node.js server at runtime: no Server Actions, no dynamic Route Handlers,
 * no middleware, no ISR, no default image optimizer.
 */
const config: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
}

export default config
