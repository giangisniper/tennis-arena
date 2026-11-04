/**
 * Commerce kill-switches (ADR 0006, docs/commerce/activation-checklist.md).
 *
 * RULES, enforced by `pnpm guard:flags` and by tests:
 *  1. Every value is the literal `false` / `'off'`. These are NOT booleans that happen to be false.
 *  2. This file has no imports and never reads `process.env` or `import.meta.env`. Commerce
 *     therefore cannot be enabled by an environment variable, a build argument or a config file.
 *  3. Changing any value requires the written founder authorization at
 *     docs/approvals/commerce-authorization.md, and the activation gate in
 *     docs/commerce/activation-checklist.md to be satisfied. The guard fails CI otherwise.
 */
export const COMMERCE_MODE = 'off' as const

export const COMMERCE_FLAGS = {
  paymentsEnabled: false,
  storeEnabled: false,
  membershipsEnabled: false,
  voluntarySupportEnabled: false,
  sponsorSalesEnabled: false,
  affiliateLinksEnabled: false,
  adServingEnabled: false,
} as const satisfies Record<string, false>

export type CommerceFlags = typeof COMMERCE_FLAGS
