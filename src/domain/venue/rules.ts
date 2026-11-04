import type { SeatInventory, SeatTier, SeatZone, Stand } from '../seats/enums.ts'
import type { TierRule } from './layout-spec.ts'

/** The part of a section a tier rule can look at. */
export interface RuleSubject {
  readonly zone: SeatZone
  readonly stand: Stand
  readonly tags: readonly string[]
}

export function ruleMatches(rule: TierRule, subject: RuleSubject, rowIndex: number): boolean {
  const when = rule.when
  if (when.zones && !when.zones.includes(subject.zone)) return false
  if (when.stands && !when.stands.includes(subject.stand)) return false
  if (when.tags && !when.tags.every((tag) => subject.tags.includes(tag))) return false
  if (when.rowFrom !== undefined && rowIndex < when.rowFrom) return false
  if (when.rowTo !== undefined && rowIndex > when.rowTo) return false
  return true
}

export interface Classification {
  readonly tier: SeatTier
  readonly inventory: SeatInventory
}

/** First matching rule wins. Returns null if no rule matches. */
export function classifyRow(
  rules: readonly TierRule[],
  subject: RuleSubject,
  rowIndex: number,
): Classification | null {
  for (const rule of rules) {
    if (ruleMatches(rule, subject, rowIndex)) return { tier: rule.tier, inventory: rule.inventory }
  }
  return null
}
