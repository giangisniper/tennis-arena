# Revenue streams: what each one is, and what it must never do

Design notes for professional review. Not advice. Open questions are in
[../legal-questions.md](../legal-questions.md).

| Stream                         | Nature                                        | Must never                                                                                        | Key professional questions | Earliest phase               |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------- |
| Voluntary support              | A contribution with no consideration          | Carry perks, recognition, points or any link to competitions; be called a tax-deductible donation | T2, L3                     | After tax set-up and gate    |
| Digital store                  | Sale of digital goods (cosmetics)             | Sell points, ranks, odds, priority, extra chances or anything random                              | T3, T4, L2                 | After a backend exists       |
| Premium membership             | Recurring subscription resolving to cosmetics | Sell eligibility, seat rank or competition advantage                                              | T3, L2                     | After the store              |
| Sponsorship                    | B2B advertising contract                      | Buy points, ranking, winners or fan data without consent                                          | T3, T8, L6, L7             | After audience proof         |
| Affiliate                      | Commission for referring users                | Appear inside competition mechanics; be undisclosed                                               | T3, L9                     | After traffic                |
| B2B licensing                  | Software and asset licence                    | Ship assets without clean provenance                                                              | T3, L7                     | After a reference deployment |
| Community recognition / awards | Not revenue; may still be a promotional award | Be connected to payment in any way                                                                | L1                         | Gated by legal               |

## Two products that must not be blended

1. **Voluntary support**: voluntary, no perks, no recognition, grants nothing.
2. **A paid cosmetic** (for example a badge): a sale of a digital good.

"Pay EUR 5, get a badge" is consideration, which changes the legal and tax treatment. Do not offer
support-with-perks. Do not call any payment a "donation" in the UI or on a receipt.

## Payment is independent of competitions

Free participation is necessary but not sufficient for a prize competition to be outside the
promotional-competition rules (question L1). Whatever the answer, payment status is never an input
to any competition: no early entry, bonus entries, priority, or advance information.

## Commercial surfaces and the venue posture

The flagship venue is an unofficial recreation with commercial use blocked. Sponsor placements, the
store and affiliate links are only possible on a licensed venue or a neutral generic variant
(`src/domain/venue/commercial-use.ts`). Selling advertising inside a recreation of a real
tournament venue is the highest-exposure form of monetization and is not planned.

## Suggested order, subject to professional advice

1. Voluntary support through a hosted link (needs tax set-up, no fulfilment).
2. One or two sponsor pilots on a commercially usable venue.
3. Cosmetic store.
4. Premium membership.
5. Affiliate.
6. B2B licensing.

Nothing is committed. Fulfilment of any purchase needs a server-side component to verify payments,
which is why a backend must exist before the store.
