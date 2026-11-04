/**
 * Eligibility-rule vocabulary for gated seat tiers (ADR 0004, ADR 0006).
 *
 * This is deliberately a CLOSED set. No rule may reference payment, purchase, subscription,
 * supporter status, sponsorship or any cosmetic. The wall test (W4) enumerates this list and fails
 * if a commerce-related kind ever appears.
 */
export const ELIGIBILITY_RULE_KINDS = [
  'rank_top_n',
  'min_verified_participations',
  'account_age_days',
  'no_open_violations',
  'challenge_win',
  'min_crowd_level',
] as const

export type EligibilityRuleKind = (typeof ELIGIBILITY_RULE_KINDS)[number]

export type EligibilityRule =
  | { readonly kind: 'rank_top_n'; readonly challengeId: string; readonly n: number }
  | { readonly kind: 'min_verified_participations'; readonly count: number }
  | { readonly kind: 'account_age_days'; readonly days: number }
  | { readonly kind: 'no_open_violations' }
  | { readonly kind: 'challenge_win'; readonly challengeId: string }
  | { readonly kind: 'min_crowd_level'; readonly level: number }
