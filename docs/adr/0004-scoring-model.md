# ADR 0004: Participation-day scoring model

Status: Accepted (2026-11-04). The numbers are tunable starting values, not public rules.

## Context

Per-comment scoring ("one comment, one point") rewards volume, invites spam and bot behaviour,
sits closest to what both platforms treat as artificial engagement, and needs perfect comment
counting, which manual data cannot provide. We want repeat participation to matter without letting
volume dominate.

## Decision

Scoring is a **pure, versioned, replayable function** of verified events and a ruleset
(`src/domain/community/scoring-contract.ts`). Its input has no profile attributes.

"Crowd Score v1" (per campaign day, Europe/Rome):

- first valid comment of the day on any campaign post: +10;
- a second valid comment that day on a different post: +4; everything else that day scores 0;
- streak bonuses once each at the 3rd, 7th and 14th consecutive active day: +5, +10, +20;
- reviewer-awarded "Standout": +20 each, at most 3 per campaign;
- breadth bonus +10 once for verified activity on both platforms;
- special challenges +25 to +100, reviewed.

Duplicates from the same user in a campaign score 0. Replies score only if they answer a campaign
prompt. Ties are broken by reviewed awards, then earliest to reach the total, then a seeded draw
with a pre-committed seed hash. Results are append-only ledger entries; deletions or
invalidations produce compensating entries, never edits.

**Campaign Points** (per campaign) are separate from **Crowd Level** (slow, long-term reputation).

Example (14-day campaign): 1 comment scores 10; ten consecutive daily comments score 115; fifty or a
hundred spread comments both saturate near 231; a 100-comment burst on one day scores 10.

## Consequences

- Heavy fans saturate quickly, so scarce tiers must not be ranked on raw points alone: reviewed
  awards and challenges are the differentiators.
- No prize or seat is promised or awarded on this system until the legal assessment exists
  (founder decision 9). Until then it is only designed, tested on synthetic data, and used to
  reason about demand.

## Related

ADR 0003, ADR 0006 (nothing purchased can enter scoring or eligibility).
