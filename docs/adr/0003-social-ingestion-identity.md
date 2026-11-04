# ADR 0003: Social ingestion pipeline and identity

Status: Accepted (2026-11-04). Implementation starts in the social-operations milestone.

## Context

Instagram and TikTok are equally important channels. We have no business accounts with audience,
no approved developer access, and no budget. Social participation may happen before anyone has a
website account. Platform terms forbid unofficial automation, and we must never scrape.

## Decision

- **One normalized participation event**, produced by independent per-platform adapters (manual
  CSV, and later official APIs). Fields include platform, source account, source post, external
  comment id (if any), external user id (if any), username snapshot, display name, text, created
  time, parent comment id, visibility, ingestion method (`api`, `webhook`, `manual_csv`,
  `ocr_reviewed`), verification status, evidence reference, and processing/scoring status.
- **Identifiers are namespaced** (`ig:...`, `tt:...`) and carry an `id_scheme`, because platform
  user ids can be scoped to an app. Instagram and TikTok accounts are never assumed to be the same
  person. A profile may link several verified social accounts.
- **Handles are never identity.** A handle is a display snapshot. Identity is a platform-attested id,
  verified by a one-time code in a comment (or, later, by the platform's own login where it exists).
- **Manual first, human always.** Launch ingestion is manual CSV entry by a person copying text from
  the platform's normal interface. Local open-source OCR may later assist, but only as a suggestion
  that a human reviews. Nothing scores from unverified or OCR-only data. No scraping, no automated
  navigation, no unofficial APIs, no stored credentials.
- **Official APIs are Phase 6** and only when access exists. They plug in as new adapters.
- **Personal data stays local.** Raw comments, handles and evidence live in `data/private/`
  (git-ignored, never pushed). Only anonymous aggregates and explicitly opted-in public fields
  are ever published (`public/data/`, checked by `pnpm guard:privacy`).
- **No seat promises.** Until the legal and operational framework exists (founder decision 9), no
  real community seat is promised or awarded, and public copy contains no prize language.

## Consequences

- The pipeline is portable between a local file store and a database: only the adapter changes.
- Early data is imperfect; the scoring model (ADR 0004) is designed to tolerate that.

## Related

ADR 0004, docs/privacy/retention-schedule.md, docs/legal-questions.md.
