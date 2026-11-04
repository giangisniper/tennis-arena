import type { CosmeticCapability } from './entitlements.ts'
import type { ProductId } from './ids.ts'
import type { Money } from './money.ts'

/**
 * Voluntary support is intentionally absent: it is not a catalog product and has no kind here
 * (founder decision 3). Only cosmetic items and memberships (which resolve to cosmetics) exist.
 */
export type ProductKind = 'cosmetic' | 'membership'

export interface Product {
  readonly id: ProductId
  readonly kind: ProductKind
  readonly name: string
  /** What owning this product unlocks. Always cosmetic capabilities. */
  readonly grants: readonly CosmeticCapability[]
  readonly price: Money
  /** Tax classification code, to be defined with a tax professional before activation. */
  readonly taxCode?: string
}

export interface ProductCatalog {
  list(): readonly Product[]
  get(id: ProductId): Product | undefined
}

/** The M0 catalog is empty and stays empty until the activation gate is satisfied. */
export function createEmptyCatalog(): ProductCatalog {
  return {
    list: () => [],
    get: () => undefined,
  }
}
