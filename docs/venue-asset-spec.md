# Venue asset specification (skeleton)

The contract a replacement GLB must satisfy so that swapping the procedural prototype for a
Blender asset is a configuration change, not a rewrite (ADR 0002). To be completed in the 3D
milestones.

## Principles

- Seats are **never meshes in the GLB.** They are instanced from layout data generated per section.
- Seat identity does not depend on geometry: layout changes re-anchor seats by code.
- Assets must be original, CC0, or otherwise recorded in docs/licenses.md. No commercial assets, no
  assets from the real venue's operator, and no tournament marks.

## Conventions (draft)

| Item          | Convention                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Units, axes   | Metres, Y-up, origin at the centre of the court. Real court dimensions.                           |
| Section proxy | `SEC_<code>`: low-poly rake surface used for picking and seat distribution; not rendered.         |
| Boxes         | `BOX_<code>`: hospitality or sponsor box volumes.                                                 |
| Ad placements | `AD_LED_<id>`, `AD_COURTSIDE_<id>`: named quads with real-world dimensions and an upright normal. |
| Cameras       | `CAM_<name>`: authored camera presets.                                                            |
| Court         | `COURT`                                                                                           |

## Budgets (targets)

- Shell: about 150 to 300k triangles at the top mobile LOD, textures of 2048 px or smaller.
- GLB file at most about 10 MB (free static hosts cap file size), meshopt-compressed, with
  decoders served from our own origin, never from a CDN.
- Total visible triangles on mobile under about 250k, and about 60 to 120 draw calls.

## Validation

A `scripts/validate-venue` check (later milestone) will fail CI on naming, budget or provenance
violations.

## Sources and storage

`.blend` sources stay outside git. Only exported, optimized files are committed, and every asset has
a row in docs/licenses.md.
