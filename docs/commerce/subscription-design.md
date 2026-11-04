# Membership (subscription) model (design only)

Premium membership is non-competitive. It resolves to cosmetic capabilities only and can never
purchase eligibility, ranking or priority (ADR 0006).

## Model

- `plans`: id, name, price, billing interval, the list of cosmetic capabilities it grants.
- `subscriptions`: profile, plan, status (`trialing`, `active`, `past_due`, `canceled`, `expired`),
  current period start and end, `cancel_at_period_end`.
- Benefits are resolved at read time from the active subscription to a set of
  `CosmeticCapability` values. There is no other kind of benefit.

## Lapse behaviour (invariant W8)

When a subscription lapses, is canceled or is refunded:

- cosmetics fall back to defaults;
- the holder's seat, points, rank, tenure and eligibility are untouched;
- nothing the holder earned in the community changes in any way.

## Consumer-protection requirements to design for (confirm with counsel, L2)

- Clear price, renewal and cancellation terms shown before purchase.
- Cancellation at least as easy as sign-up, including an online withdrawal function, which the EU
  is reported to require from June 2026 (secondary sources; confirm).
- A reminder before renewal where required.
- Express consent and acknowledgement recorded for digital content (see refunds-and-withdrawal.md).
- Purchases limited to adults by default (founder-confirmed design default; legal treatment is L4).

## Not in scope

Trials, coupons, referral discounts, gifting and bundles. Each needs its own review.
