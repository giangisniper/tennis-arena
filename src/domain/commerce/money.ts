export type CurrencyCode = 'EUR'

/** Integer minor units (cents). Never floating point. */
export interface Money {
  readonly amountMinor: number
  readonly currency: CurrencyCode
}

export function money(amountMinor: number, currency: CurrencyCode = 'EUR'): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError('Money amounts must be integers in minor units (e.g. cents).')
  }
  if (amountMinor < 0) {
    throw new RangeError('Money amounts must not be negative; model refunds as separate records.')
  }
  return { amountMinor, currency }
}
