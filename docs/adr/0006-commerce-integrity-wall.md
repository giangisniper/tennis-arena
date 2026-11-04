# ADR 0006: Commerce integrity wall

Status: Accepted (2026-11-04). Founder decisions 2 to 7 and 9 of the v3 approval.

## Context

COURT CROWD may become a commercial product (voluntary support, cosmetics, memberships,
sponsorships, affiliates, B2B licensing). The community is only valuable if nobody can buy
standing in it. We do not want a major rewrite to add revenue later, and we must not collect any
money before the fiscal and legal framework exists.

## Decision

**The permanent integrity wall.** Purchases, donations, sponsorships and subscriptions must never
influence community points, rankings, seat eligibility, seat priority or chances in any
competition. This is enforced by structure, not by policy alone:

| #   | Rule                                                                                                        | Enforced by                                                     |
| --- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| W1  | `community`, `social`, `identity`, `seats`, `venue`, 3D and venue config never import commerce or `src/dev` | ESLint `no-restricted-imports` and `tests/wall/w1`              |
| W2  | No database FK or join between community and commerce tables; separate schemas                              | Schema design (docs/commerce/schema-design.md); RLS tests later |
| W3  | Scoring input is only verified events and a ruleset: no profile attribute                                   | `scoring-contract.ts` and `tests/wall/w3`                       |
| W4  | The eligibility-rule vocabulary is closed and contains no payment, subscription or purchase predicate       | `eligibility.ts` and `tests/wall/w4`                            |
| W5  | Seat search ordering, leaderboards and snapshots ignore cosmetics                                           | Snapshot contract test (when snapshots exist)                   |
| W6  | Cosmetics ship in their own file, never inside the occupancy snapshot                                       | Snapshot publisher (later) and `pnpm guard:privacy`             |
| W7  | A cosmetic never changes seat position, tier, size, search rank or discoverability                          | Capability allow-list (`entitlements.ts`) and `tests/wall/w8`   |
| W8  | Lapse or refund of any paid item never affects points, seat, tenure or rank                                 | `tests/wall/w8` (contract level now; behavioural later)         |

**Voluntary support is completely separate from paid products** (founder decision 3). It is not a
catalog product, grants nothing, and carries no recognition or benefit. It is never called a
"donation" in the UI or in receipts. A paid cosmetic (including a badge) is a sale and is a
different thing.

**Everything commerce is off, and cannot be turned on casually.**

- `src/config/flags.ts` holds literal-`false` flags and `COMMERCE_MODE = 'off'`. It has no imports
  and never reads the environment, so commerce cannot be enabled through an env var or a build
  argument.
- `CommerceMode` is the type `'off'`. Widening it is a reviewed change.
- `pnpm guard:flags` fails CI if any flag or the mode type changes without the written founder
  authorization at `docs/approvals/commerce-authorization.md` (fields: Authorized by, Date, Scope).
- The activation gate is `docs/commerce/activation-checklist.md`. No payment account, SDK, API
  call, checkout interface, stored payment method or transaction exists until that gate is met and
  the founders authorize it in writing (founder decisions 5 and 6).

**Brand posture** (founder decision 7). The flagship venue is an unofficial, inspired-by recreation
with commercial use blocked by default. Commercial surfaces (sponsors, store, affiliates) are only
possible on a licensed venue or on a neutral generic stadium variant with no tournament identity.

**What exists in M0:** types for `PaymentProvider`, `ProductCatalog` (empty), `DigitalEntitlement`
and the cosmetic capability allow-list; a dev-only `MockPaymentProvider` that cannot touch the
network and refuses to run in production; `SponsorInventory` and venue `commercialUse` stubs; the
flags; the guards; and design documents. There is no commerce UI of any kind.

## Consequences

- Monetization can be added later without restructuring, because the boundary already exists.
- Some features are impossible by design: paid points, ranks, eligibility, priority, extra chances,
  early access to competitions, loot boxes and any paid randomness.
- The wall tests W3 and W8 are contract-level until the scoring engine and the seat/ownership
  entities exist; behavioural tests are added with them.

## Related

ADR 0002, ADR 0004, ADR 0005, docs/commerce/.
