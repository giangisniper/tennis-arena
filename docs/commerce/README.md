# Commerce: design only, everything off

**Status: nothing here is implemented, and nothing may be activated.** Commerce is disabled in code
(`src/config/flags.ts`), guarded in CI (`pnpm guard:flags`), and gated by
[activation-checklist.md](activation-checklist.md). This folder documents the design so that
monetization can be added later without restructuring. It is not legal or tax advice; see
[../legal-questions.md](../legal-questions.md).

## The rule above all others

Purchases, donations, sponsorships and subscriptions must never influence community points,
rankings, seat eligibility, seat priority or chances in any competition (ADR 0006).

## Documents

| Document                                                           | Purpose                                                         |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| [classification.md](classification.md)                             | What each revenue stream legally is, and what it must never do  |
| [cosmetics-policy.md](cosmetics-policy.md)                         | The only things a paid product may grant                        |
| [supporter-recognition-policy.md](supporter-recognition-policy.md) | Voluntary support: no recognition, no benefits                  |
| [schema-design.md](schema-design.md)                               | Future tables: orders, payments, refunds, invoices, tax records |
| [subscription-design.md](subscription-design.md)                   | Membership model and lapse behaviour                            |
| [refunds-and-withdrawal.md](refunds-and-withdrawal.md)             | Refund and withdrawal flow, consent records                     |
| [provider-evaluation.md](provider-evaluation.md)                   | Criteria for choosing a provider (no provider is chosen)        |
| [terms-of-sale-outline.md](terms-of-sale-outline.md)               | Skeleton of the terms a lawyer would finalize                   |
| [activation-checklist.md](activation-checklist.md)                 | The gate that must be satisfied before any real payment code    |

Related: [../partners/](../partners/) for sponsorship, affiliates and B2B; [../privacy/](../privacy/)
for data protection and retention.

## What exists in code today

- `src/domain/commerce/`: types only (`Money`, `PaymentProvider`, `ProductCatalog` which is empty,
  `DigitalEntitlement`, the cosmetic capability allow-list, the `'off'` mode type).
- `src/dev/mock-payment-provider.ts`: in-memory, no network, refuses production, never imported by
  shipped code.
- `src/config/flags.ts`: every flag is the literal `false`.
- Tests and guards that prove the wall (see ADR 0006).

There is no store, donation, subscription or checkout interface, no payment account, and no SDK.
