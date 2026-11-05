# Venue asset specification

The contract a replacement GLB must satisfy so that swapping the procedural prototype for a
Blender asset is a configuration change, not a rewrite (ADR 0002, ADR 0007). The seat data side is
implemented in M1 (`docs/venue-data-model.md`, `docs/seat-layout-format.md`); the GLB side is
completed in the 3D milestones. The procedural stand-in that a GLB would replace is described in
`docs/stadium-3d.md` (ADR 0008).

## Principles

- Seats are **never meshes in the GLB.** They are instanced from the seat layout, one instanced mesh
  per section.
- **Seat identity does not depend on geometry.** A seat's id comes from `(venue id, seat code)`; the
  GLB, the layout and the render index can all change without changing it.
- The GLB replaces the _architecture_ (bowl, roof, concourses, court, LED boards, scoreboard), not the
  seats and not the seat data.
- Assets must be original, CC0, or otherwise recorded in `docs/licenses.md`. No commercial assets, no
  assets from the real venue's operator, and no tournament marks.

## Coordinate system (implemented in M1)

Identical to the seat layout, so a model drops into place with no conversion in the renderer.

| Item        | Convention                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Units, axes | Metres. Right-handed, **+Y up**. Origin at the court centre on the court surface (y = 0)                                                       |
| Court       | 23.77 m along X, 10.97 m along Z (standard ITF dimensions)                                                                                     |
| Compass     | East = +X, north = -Z                                                                                                                          |
| Seat facing | A seat model faces local **+Z** (glTF front); yaw rotates about +Y                                                                             |
| Blender     | Export with "+Y Up". Blender `(x, y, z)` becomes glTF `(x, z, -y)`: north is **+Y in Blender**, up is Blender Z. Model seats facing Blender -Y |

## Node conventions

| Node                               | Purpose                                                                                                                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SEC_<code>`                       | Low-poly rake surface of a section; not rendered. Used for picking and (if the layout is baked from the model) for seat placement. `<code>` is the section code, e.g. `L19` |
| `BOX_<code>`                       | Hospitality or sponsor box volume (`VB07`, `SB03`, ...)                                                                                                                     |
| `AD_LED_<id>`, `AD_COURTSIDE_<id>` | Named quads with real-world dimensions and an upright normal                                                                                                                |
| `CAM_<name>`                       | Authored camera presets                                                                                                                                                     |
| `COURT`                            | The court                                                                                                                                                                   |
| `SEAT_MODEL_<tier>`                | Optional source geometry for the seat instance of a tier (kept tiny, a few dozen triangles)                                                                                 |

Section codes in the model must match the venue definition exactly; they are identity-critical.

## Two ways the layout relates to a GLB

1. **Keep the procedural layout** (the M1 default). The GLB provides architecture only; seats are placed
   from `layout.vN.bin`. The model must leave room for the stands described by the layout (its plan
   outline and elevations are visible in `pnpm layout:debug`).
2. **Re-anchor the layout to the model.** Add `SEC_<code>` rake surfaces; a bake script distributes seats
   along each section's rows using the section's recorded row counts and writes a new layout version.
   This must use **`identityFrom`** the published layout (`generateSeatLayout`): seat counts and
   classification are frozen per (section, row) and only positions change, so **no seat code, id,
   occupancy or ownership record changes**. If the new surfaces cannot hold the existing seats at
   the minimum spacing, baking fails instead of overlapping seats. New sections or rows may be added;
   existing ones may be retired only deliberately (`allowRetirement`).

In both cases the result is a new `layoutVersion`, a new layout hash and the **same identity hash**.

## Budgets (targets)

- Shell: about 150 to 300k triangles at the top mobile LOD, textures of 2048 px or smaller.
- GLB file at most about 10 MB (free static hosts cap file size), meshopt-compressed, with
  decoders served from our own origin, never from a CDN.
- Total visible triangles on mobile under about 250k, and about 60 to 120 draw calls (about one per
  section chunk; the 11.5k-seat layout has 152 sections).

## Validation

Implemented in M1 for the seat side: `analyzeLayout` and the binary decoder validate every layout.
A `scripts/validate-venue` check (later milestone) will fail CI on GLB naming, budget or provenance
violations.

## Sources and storage

`.blend` sources stay outside git. Only exported, optimized files are committed, and every asset has
a row in `docs/licenses.md`.
