# ADR 0001: Stack and static-first delivery

Status: Accepted (2026-11-04)

## Context

COURT CROWD must be built and validated at EUR 0, run its first public version without a server,
and still be able to grow into a product with accounts, claims and, eventually, commerce. The 3D
stadium is the main attraction and must run well on mobile.

## Decision

- **Next.js 16 (App Router) with `output: 'export'` from the first commit.** Nothing may depend on
  a Node.js server at runtime: no Server Actions, no dynamic Route Handlers, no middleware, no ISR,
  no default image optimizer. Deep links use a query string (`/stadium?seat=CODE`), never one
  prerendered page per seat (free hosts cap file counts).
- **React 19, TypeScript 5.9 strict**, with `noUncheckedIndexedAccess` and `erasableSyntaxOnly`.
  Erasable syntax lets Node 22 run our scripts directly (`node scripts/guards/cli.ts`) with no
  extra tooling. No enums, no parameter properties, no namespaces.
- **Tailwind CSS 4**, design tokens in CSS (`@theme` in `src/app/globals.css`). System fonts for now;
  any custom font will be self-hosted at build time, never loaded from a third-party CDN.
- **pnpm, single package.** Boundaries are enforced with ESLint `no-restricted-imports` plus tests,
  not with a monorepo.
- **Quality gates:** ESLint 9 (flat config), Prettier, Vitest (unit and contract tests),
  Playwright (local end-to-end tests against the static export), and the guard scripts in
  `scripts/guards/`.
- **Dependencies are added in the milestone that first uses them.** `three`, `@react-three/fiber`,
  `@react-three/drei`, `zustand` and `zod` are approved but intentionally not installed in M0.
- **Layering:** `domain/*` is pure TypeScript (no React, Next, Three, zustand or Supabase). The 3D
  layer (`stadium3d`) is a leaf. Data access goes through ports, with `mock`, `local-csv` and
  `static-json` adapters first and a backend adapter only if and when it is authorized.
- **Hosting and backend decisions are deferred** (founder decision 8). The static export is
  host-agnostic.

## Consequences

- Real-time features, authentication and server-side validation need a separate backend later;
  the static site only reads published JSON snapshots. Updating public data means a redeploy.
- At install time (2026-11-04) the newest ESLint (10) and TypeScript (7) were not yet compatible
  with `eslint-config-next`, so ESLint 9 and TypeScript 5.9 are pinned. Revisit deliberately.
- Next.js telemetry is switched off in the npm scripts (`next telemetry disable`) so that
  development makes no external calls.

## Related

ADR 0005 (zero cost), ADR 0006 (commerce wall).
