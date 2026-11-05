# COURT CROWD (working name)

An interactive digital tennis stadium where a community of fans can take part, earn standing and
personalize a place in a living 3D arena. The flagship concept is an **Arthur Ashe Stadium–inspired**
venue; more venues are planned later.

> **Unofficial concept.** Not affiliated with, endorsed by or connected to any tennis tournament,
> venue or governing body. No tournament marks, footage or player likenesses are used.
> **Nothing is for sale and no prizes, seats or rewards are offered.** All data is demo data.

## Status

**M0 (foundation) and M1 (venue contract and seat layout engine) are merged. M2 (the interactive 3D
stadium) is complete and awaiting review.** This is a private development build: local, EUR 0, no
backend, no public hosting, no payment of any kind.

The homepage is now the arena: 11,588 virtual seats of the first (Arthur Ashe-inspired) venue in a
procedural 3D stadium, with orbit, zoom and camera presets, status and tier colouring, a roof
toggle, hover and click inspection of every seat, and a seat-code lookup. It runs entirely in the
browser, makes no network request, and everything shown is demo data. See
[docs/stadium-3d.md](docs/stadium-3d.md).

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

## The 3D arena (M2)

`pnpm dev` or `pnpm preview` opens it on the homepage. Useful URL options: `?quality=low|balanced|high`
and `?diag=1` (exposes renderer counters on `window.__courtCrowd`, used by the benchmark and tests).
A rounded-octagon CANDIDATE bowl (awaiting approval) can be previewed at `/?layout=candidate`; compare it
with `pnpm layout:candidate`. A court-surround CANDIDATE (backdrop walls and panels, awaiting approval) is at `/?surround=candidate`.
Software-rendered benchmark of the scene (needs a built `out/` and a Chromium):

```bash
PW_CHROMIUM_PATH=/path/to/chromium pnpm bench:3d
```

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
src/app/            static-export routes (the homepage renders the stadium)
src/features/       page features (stadium: HUD, panels, data loading)
src/stadium3d/      3D scene: seat pipeline, procedural architecture, camera (leaf layer)
src/config/flags.ts commerce kill-switches (all literal false)
src/domain/         pure TypeScript domains (shared, seats, venue, commerce, community, partners)
src/venues/         one package per venue (arthur-ashe), config only
src/dev/            dev-only tooling (mock payment provider); never imported by shipped code
scripts/guards/     CI guards; scripts/layout/ layout tooling; scripts/bench/ 3D benchmark;
                    scripts/serve-static.ts local server
tests/              wall, guard, commerce, seat and 3D tests; tests/e2e browser tests
docs/               ADRs, costs, licences, professional questions, commerce/partner/privacy design
data/private/       (git-ignored) personal data stays local
```

## Documentation

Start at [docs/README.md](docs/README.md). Questions that require a tax professional or legal
counsel are in [docs/legal-questions.md](docs/legal-questions.md).
