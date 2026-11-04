# ADR 0005: Zero-cost policy

Status: Accepted (2026-11-04)

## Context

The initial budget is strictly EUR 0. The project must be built and validated with resources that
already exist (a computer, Claude Code credits, a private GitHub repository, Blender) plus open
source and genuinely free tiers.

## Decision

1. **No payment method is ever attached to any account.** Then exceeding a quota means a service
   stops or restricts, never that we are billed. If a signup asks for a card, stop and ask the
   founders.
2. **No paid subscriptions, domains, hosting, databases, OCR or AI APIs, social-integration
   providers, commercial 3D assets, freelancers or contractors.** No automatic upgrades or
   billing.
3. **Development is local and private.** Mock data and local files. No Supabase, authentication,
   production APIs or public hosting in the current phase (founder decision 8).
4. **Free development is not free production.** Hosting and backend choices stay deferred and must
   be re-checked against current terms (commercial-use clauses, pausing, quotas) before use.
5. **No external calls from the product.** No third-party fonts, scripts, analytics, tracking,
   social APIs or paid cloud APIs. Telemetry of our tooling is disabled.
6. **Credits are a budget.** Work in small milestones, avoid rework, and stop for review between
   milestones.
7. **Any spend needs explicit founder approval**, case by case, recorded in `docs/costs.md`.

## Enforcement

- `pnpm guard:deps` rejects payment, tracking, paid cloud/AI and social SDKs, including transitive
  ones in the lockfile.
- `pnpm guard:hosts` rejects references to forbidden hosts in source and in the built export.
- `docs/costs.md` records every service with its plan and payment method (always "none").
- The end-to-end test asserts the page makes no third-party requests.

## Consequences

- Some things cannot be done at EUR 0 (custom domain, professional legal and tax advice, a backend
  with no pause risk, sponsor sales). They are listed in `docs/costs.md` with triggers for when to
  ask for money.

## Related

ADR 0006.
