/**
 * Venue legal posture (ADR 0006, founder decision 7).
 *
 * The flagship venue is an UNOFFICIAL, inspired-by recreation. Unofficial venues can never carry
 * commercial surfaces (sponsor placements, store, affiliate links). Commercial use is only ever
 * possible for a venue that is licensed or a neutral/generic variant with no tournament identity.
 */
export type BrandMode = 'unofficial' | 'licensed' | 'neutral'

export type CommercialUse = 'blocked' | 'allowed'

export interface VenueLegal {
  readonly brandMode: BrandMode
  readonly commercialUse: CommercialUse
  readonly disclaimer: string
}

export const UNOFFICIAL_DISCLAIMER =
  'Unofficial concept. Not affiliated with, endorsed by or connected to any tennis tournament, venue or governing body.'

/** Default posture for any venue that recreates a real tournament venue. */
export const DEFAULT_UNOFFICIAL_LEGAL: VenueLegal = {
  brandMode: 'unofficial',
  commercialUse: 'blocked',
  disclaimer: UNOFFICIAL_DISCLAIMER,
}

/**
 * Commercial use needs BOTH an explicit 'allowed' setting AND a brand mode that is not
 * 'unofficial'. An unofficial venue marked 'allowed' is still treated as blocked.
 */
export function isCommercialUseAllowed(legal: VenueLegal): boolean {
  return legal.commercialUse === 'allowed' && legal.brandMode !== 'unofficial'
}
