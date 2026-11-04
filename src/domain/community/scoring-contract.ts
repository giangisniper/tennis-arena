/**
 * Contract of the scoring function (ADR 0004, ADR 0006). Types only: the engine itself arrives in
 * a later milestone.
 *
 * Scoring is a PURE function of (verified events, ruleset). Its input type deliberately carries
 * no profile attributes, so nothing about a person (including any purchase, subscription or
 * supporter status) can reach it. The wall test (W3) pins the exact field list.
 */

/** Pseudonymous, platform-namespaced key such as `ig:<id>` or `tt:<id>`. Never a display name. */
export type SubjectKey = string

export type ScorablePlatform = 'instagram' | 'tiktok' | 'website'

export type ScorableEventKind = 'comment' | 'reply' | 'challenge_task' | 'standout_award'

export type ScorableReviewStatus = 'verified' | 'rejected' | 'pending'

export interface ScorableEvent {
  readonly eventId: string
  readonly subjectKey: SubjectKey
  readonly platform: ScorablePlatform
  readonly sourcePostId: string
  /** Calendar day in Europe/Rome, `YYYY-MM-DD`. Participation-day scoring keys off this. */
  readonly localDay: string
  readonly kind: ScorableEventKind
  /** Hash of normalized text, used for duplicate detection. The text itself is not needed. */
  readonly contentHash: string
  readonly answersPrompt: boolean
  readonly reviewStatus: ScorableReviewStatus
}

export interface ScoringRuleset {
  readonly version: string
  readonly params: Readonly<Record<string, number>>
}

export interface ScoreInput {
  readonly events: readonly ScorableEvent[]
  readonly ruleset: ScoringRuleset
}

export interface ScoreEntryDraft {
  readonly subjectKey: SubjectKey
  readonly ruleCode: string
  readonly delta: number
  readonly sourceEventIds: readonly string[]
}

export interface ScoreResult {
  readonly rulesetVersion: string
  readonly entries: readonly ScoreEntryDraft[]
}

export type ScoreFn = (input: ScoreInput) => ScoreResult

/** Exact field lists, pinned by the wall tests (W3). */
export const SCORABLE_EVENT_FIELDS = [
  'eventId',
  'subjectKey',
  'platform',
  'sourcePostId',
  'localDay',
  'kind',
  'contentHash',
  'answersPrompt',
  'reviewStatus',
] as const satisfies readonly (keyof ScorableEvent)[]

export const SCORE_INPUT_FIELDS = [
  'events',
  'ruleset',
] as const satisfies readonly (keyof ScoreInput)[]
