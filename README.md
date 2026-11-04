# COURT CROWD (working name)

An interactive digital tennis stadium where a community of fans can take part, earn standing and
personalize a place in a living 3D arena. The flagship concept is an **Arthur Ashe Stadium–inspired**
venue; more venues are planned later.

> **Unofficial concept.** Not affiliated with, endorsed by or connected to any tennis tournament,
> venue or governing body. No tournament marks, footage or player likenesses are used.
> **Nothing is for sale and no prizes, seats or rewards are offered.** All data is demo data.

## Status

**M0 (foundation) is merged. M1 (venue contract and seat layout engine) is complete and awaiting
review. M2 (the 3D stadium) has not started.** This is a private development build: local, EUR 0, no
backend, no public hosting, no payment of any kind.

M1 adds a platform-neutral engine that generates, validates, serializes and visualizes a stadium's
virtual seats: about 11,600 seats for the first (Arthur Ashe-inspired) venue, tested up to 50,000. There
is still no 3D scene and no homepage content; inspect the layout with the 2D tools below.

## Principles

- **EUR 0.** No payment method is attached to any account. No paid service is used.
  ([ADR 0005](docs/adr/0005-zero-cost-policy.md))
- **Static-first.** The app is a static export; no server is required.
  ([ADR 0001](docs/adr/0001-stack-and-static-first.md))
- **Integrity wall.** Purchases, donations, sponsorships and subscriptions can never influence
  points, rankings, seat eligibility or priority. Commerce is disabled in code and gated.
  ([ADR 0006](docs/adr/0006-commerce-integrity-wall.md))
- **Opt-in public identity**, human-reviewed data, no scraping.

## Run it locally

Requirements: Node 22.18 or newer (see `.nvmrc`) and pnpm 10 (`corepack enable` provides it).

```bash
pnpm install
```

```bash
pnpm dev
```

Open http://localhost:3000. To preview the exact static output instead:

```bash
pnpm build
```

```bash
pnpm preview
```

Open http://127.0.0.1:4173.

## Inspect the seat layout (M1)

```bash
pnpm layout:debug
```

writes `generated/arthur-ashe/layout-debug.html`. Open it in a browser to pan, zoom and hover seats
(colour by tier, demo status or zone). Other commands: `pnpm layout:generate` (binary layout and
demo occupancy), `pnpm layout:docs` (refresh the images in `docs/assets`), `pnpm layout:bench`
(1k / 11.5k / 50k benchmark), `pnpm layout:lock` (update the golden layout lock). `generated/` is
git-ignored.

## Checks

```bash
pnpm check
```

runs, in order: typecheck, lint (including the layering and wall rules), formatting check, the
guards, unit and contract tests, the static build, and the guard over the build output. Individual
commands:

| Command                        | What it does                                                  |
| ------------------------------ | ------------------------------------------------------------- |
| `pnpm typecheck`               | TypeScript (strict)                                           |
| `pnpm lint`                    | ESLint, including import-boundary rules                       |
| `pnpm format` / `format:check` | Prettier                                                      |
| `pnpm test`                    | Vitest: wall tests, guard tests, commerce boundary tests      |
| `pnpm guard`                   | Dependency, host, flag, licence and privacy guards            |
| `pnpm guard:build`             | Host guard over the built `out/` directory                    |
| `pnpm test:e2e`                | Playwright against the static export (run `pnpm build` first) |

End-to-end tests need a Chromium. Either run `pnpm exec playwright install chromium` once, or point
`PW_CHROMIUM_PATH` at an existing Chromium binary.

## Layout

```
src/app/            static-export routes
src/config/flags.ts commerce kill-switches (all literal false)
src/domain/         pure TypeScript domains (shared, seats, venue, commerce, community, partners)
src/venues/         one package per venue (arthur-ashe), config only
src/dev/            dev-only tooling (mock payment provider); never imported by shipped code
scripts/guards/     CI guards; scripts/layout/ layout tooling; scripts/serve-static.ts local server
tests/              wall, guard and commerce tests; tests/e2e smoke tests
docs/               ADRs, costs, licences, professional questions, commerce/partner/privacy design
data/private/       (git-ignored) personal data stays local
```

## Documentation

Start at [docs/README.md](docs/README.md). Questions that require a tax professional or legal
counsel are in [docs/legal-questions.md](docs/legal-questions.md).
