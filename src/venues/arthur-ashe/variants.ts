import { createArthurAsheVenue, type AsheOptions, type AsheVenue } from './definition.ts'

/**
 * Named size variants of the SAME venue design, used by tests and benchmarks. Only `standard` is the
 * product layout; the others exist to exercise the engine at other sizes.
 */
export const ASHE_VARIANTS = {
  /** Courtside plus three lower-bowl rows. About 1,000 seats. */
  small: { label: '~1,000 seats', options: { scale: 0.25, includeZones: ['courtside', 'lower'] } },
  /** The design: about 11,500 virtual seats. */
  standard: { label: '~11,500 seats', options: {} },
  /** Every bowl scaled up. About 50,000 seats. Stress test only. */
  stress: { label: '~50,000 seats', options: { scale: 2.9 } },
} as const satisfies Record<string, { label: string; options: AsheOptions }>

export type AsheVariantName = keyof typeof ASHE_VARIANTS

export function createArthurAsheVariant(name: AsheVariantName): AsheVenue {
  return createArthurAsheVenue(ASHE_VARIANTS[name].options)
}
