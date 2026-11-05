# Licence and provenance ledger

This ledger is machine-checked by `pnpm guard:licenses` (see `scripts/guards/licenses.ts`). It exists
for two reasons: nothing with an incompatible licence may enter the product, and a future B2B
licence of the technology (see `docs/partners/b2b-tenancy.md`) will require clean provenance for
every dependency and every creative asset.

Rules:

- Only permissive licences are allowed: MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, 0BSD,
  CC0-1.0, Unlicense, BlueOak-1.0.0. Anything else needs a reviewed exception recorded here first.
- Every direct dependency (`dependencies` and `devDependencies`) needs a row, and the licence column
  must equal what the installed package declares.
- Every binary or creative asset placed under `public/` (models, textures, images, fonts, audio,
  video) needs a row in the assets table with its source, licence and the date it was verified.
  Prefer CC0 sources. Never use assets labelled "free for personal use" or non-commercial.
- Blender is used locally to author assets. Blender's licence (GPL) covers the Blender software,
  not the files created with it. Add-ons and bundled content keep their own terms and must be
  recorded here if used.

## Direct dependencies

| Package              | Version range | License    | Purpose                                      |
| -------------------- | ------------- | ---------- | -------------------------------------------- |
| next                 | 16.4.5        | MIT        | Application framework (static export)        |
| react                | 19.3.1        | MIT        | UI library                                   |
| react-dom            | 19.3.1        | MIT        | UI renderer                                  |
| zod                  | ^4.6.7        | MIT        | Runtime validation of venue/layout data (M1) |
| three                | 0.187.0       | MIT        | 3D engine for the stadium scene (M2)         |
| @react-three/fiber   | 9.8.2         | MIT        | React renderer for Three.js, stable v9 (M2)  |
| @playwright/test     | ^1.64.1       | Apache-2.0 | End-to-end tests (local only)                |
| @tailwindcss/postcss | ^4.3.4        | MIT        | Tailwind PostCSS integration                 |
| @types/node          | ^22.20.5      | MIT        | Node typings                                 |
| @types/react         | ^19.3.0       | MIT        | React typings                                |
| @types/react-dom     | ^19.3.0       | MIT        | React DOM typings                            |
| @types/three         | 0.187.0       | MIT        | Three.js typings (M2)                        |
| eslint               | ^9.39.5       | MIT        | Linting, including the layering wall         |
| eslint-config-next   | 16.4.5        | MIT        | Next.js lint rules                           |
| prettier             | ^3.9.10       | MIT        | Formatting                                   |
| tailwindcss          | ^4.3.4        | MIT        | Styling and design tokens                    |
| typescript           | ~5.9.3        | Apache-2.0 | Type checking                                |
| vitest               | ^5.1.0        | MIT        | Unit and contract tests                      |

## Third-party assets

No third-party creative assets are used. The M0 page uses system fonts and no images.

| Path | Source | License | Attribution required | Verified on |
| ---- | ------ | ------- | -------------------- | ----------- |
| None |        |         |                      |             |
