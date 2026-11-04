# Cost ledger

Policy: ADR 0005. The rule that protects us from surprise charges is simple: **no payment method
is attached to any account.** Every row below must say "none" under payment method. If a signup
asks for a card, stop and ask the founders.

Limits listed here come from secondary sources and have **not** been verified against primary
documentation. Re-check them on the day an account is opened.

## Services in use

| Service                   | Plan / use                           | Payment method | Monthly cost | Notes                                                                                                            |
| ------------------------- | ------------------------------------ | -------------- | ------------ | ---------------------------------------------------------------------------------------------------------------- |
| GitHub                    | Free, private repository             | none           | EUR 0        | Actions free minutes apply to private repos (about 2,000 per month, unverified). Spending limits must stay at 0. |
| npm registry (via pnpm)   | Public packages, no account          | none           | EUR 0        | Dependencies are open source; see docs/licenses.md.                                                              |
| Claude Code cloud credits | Already owned, finite                | n/a            | EUR 0 new    | Confirm auto top-up / extra usage is off. Work in small milestones.                                              |
| Local tools               | Node, pnpm, Blender, editor, browser | none           | EUR 0        | Blender output is ours; add-ons and assets must be logged in licenses.md.                                        |

## Services deliberately NOT used

No hosting, database, authentication provider, domain, analytics, error monitoring, email service,
payment processor or merchant of record, donation platform, OCR or AI API, social-integration
provider, scheduler, asset store, or freelancer. No Supabase, no Cloudflare account, no Vercel.

## Before any service is added

1. A founder approves it in writing, case by case.
2. The terms are read for: card requirement, commercial-use clause, what happens at quota,
   inactivity pausing, and whether any path leads to automatic charges.
3. A row is added above with the plan, payment method (must be none), limits and the date checked.
4. The new dependency or host is added to the guard allow-lists in the same reviewed change.

## What will eventually cost money (not before authorization)

| Item                                                     | Trigger to ask the founders                                                             |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Tax professional and legal counsel                       | Before any money is collected, any prize or seat is awarded, or sponsors are approached |
| Custom domain                                            | When a platform subdomain damages credibility or blocks a needed feature                |
| Backend without pause risk                               | When real accounts or claims must be available at all times                             |
| Business entity, tax registration, accounting, invoicing | Before any commerce; also needed for platform business verification                     |
| Payment provider or merchant-of-record fees              | Only after the commerce activation gate                                                 |
| Moderation, monitoring, backups                          | When users can upload content or hold accounts                                          |
| Professional 3D asset work                               | If the procedural stadium is not enough                                                 |
