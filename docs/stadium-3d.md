# The 3D stadium (M2)

The homepage is the interactive Arthur Ashe-inspired arena: 11,588 real 3D seats on the M1 layout,
a procedural court, bowls, boxes, shell and an open roof structure, with hover, selection, filters
and a camera. It is client-side only (the site stays a static export), makes no network request,
and uses no paid or external asset.

> Unofficial concept. Original, procedural geometry; no tournament marks, logos or sponsor
> names. All occupancy and holders are fictional **DEMO DATA**.

![Default three-quarter view](stadium-3d/desktop-1440-default.jpg)

| Court focus                                       | Roof off                                                   |
| ------------------------------------------------- | ---------------------------------------------------------- |
| ![Court view](stadium-3d/desktop-1440-court.jpg)  | ![Roof off](stadium-3d/desktop-1440-roof-off.jpg)          |
| **Top-down**                                      | **Tier mode, VIP isolated, seat selected**                 |
| ![Top-down](stadium-3d/desktop-1440-top-down.jpg) | ![VIP seat](stadium-3d/desktop-1440-vip-seat-selected.jpg) |

| 1280 px                                     | Tablet 820 px                             | Phone 390 px                             | Phone, seat selected                                    |
| ------------------------------------------- | ----------------------------------------- | ---------------------------------------- | ------------------------------------------------------- |
| ![1280](stadium-3d/laptop-1280-default.jpg) | ![820](stadium-3d/tablet-820-default.jpg) | ![390](stadium-3d/phone-390-default.jpg) | ![390 selected](stadium-3d/phone-390-seat-selected.jpg) |

## How it uses the M1 engine

Nothing in `src/domain` or `src/venues` changed. The page does in the browser what the tests and
scripts do in Node (`src/features/stadium/load-stadium-data.ts`):

1. `createArthurAsheVenue()` gives the venue definition and layout spec.
2. `generateSeatLayout()` regenerates the layout (about 80 ms in the benchmark browser, including
   the occupancy; 22 ms in Node). The layout is **not** shipped as a file: it is deterministic.
3. The result is checked against the committed `layout.lock.json`.
   - The **identity hash** (a function of seat codes only, integer arithmetic) must match, or the
     page refuses to show seats. This is the guard that a seat code can never silently change.
   - The **geometry hash** covers millimetre positions computed with `Math.sin/cos`. A different
     JS engine could in principle round one differently, so a mismatch there is reported as a
     warning in the data object (`lockCheck.geometryMatchesLock`), never as a failure.
4. `generateDemoOccupancy()` with `ASHE_DEMO_OCCUPANCY_OPTIONS` gives the fictional occupancy,
   validated against the layout (`assertSnapshotMatchesLayout`, `validateOccupancy`).

Geometry, inventory and occupancy stay separate objects: the scene reads positions and yaw from
the layout, tier from the layout, and status from the occupancy snapshot; the holder (demo) is
looked up by seat **code**.

### Coordinates

The renderer uses the M1 coordinate system unchanged (`docs/venue-data-model.md`), so no
conversion exists anywhere: metres, +Y up, origin at the court centre, court 23.77 m along **X**,
east = +X, north = -Z. A seat's model faces local +Z and `yaw` rotates it about +Y, so the render
matrix of a seat is exactly the Three.js matrix of `rotation.y = yaw` plus its position
(`src/stadium3d/seat-world.ts`). A test checks that every sampled seat faces the court.
`pitch` is the rake of the terrace under the seat. The chair itself is drawn **level** on its
tread; the rake is expressed by the stepped terrace geometry built from the same layout spec.

### Identity is never a render index

- A seat's identity is `(venue id, seat code)`. Render indices (a seat's layout index, a chunk id,
  an instance id) exist only inside one loaded layout and are never stored, shown or sent.
- `seatIndexOfInstance` / `instanceOfSeat` (`src/stadium3d/seat-chunks.ts`) convert between a
  chunk's instance and a layout index; the seat code always comes from `seatCodeAt(layout, index)`.
- A test regenerates the chunk plan at different sizes and verifies that every seat keeps the same
  code. When a Blender GLB replaces the procedural architecture, or a layout is re-anchored with
  `identityFrom`, no code, id or occupancy record changes (`docs/venue-asset-spec.md`).

## The procedural architecture

`src/stadium3d/architecture/` turns the venue definition and layout spec into typed arrays, with
no Three.js and no randomness. Every part is swept along the **same plan curve the seats were
generated on** (`src/stadium3d/ring.ts`: profile = list of (offset, height), swept around the
closed curve), so stands, aisles and walls are exactly concentric with the seats they carry.

| Part                                 | What is built                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Court (`court.ts`)                | 23.77 x 10.97 m blue court, ITF line markings, centre marks, net and posts, umpire chair, darker blue run-off apron, deck under the courtside seats, a low blank barrier with a thin neon edge                                                                                                   |
| B. Lower bowl (`bowls.ts`)           | 12 stepped rows (a tread and a riser per row, heights from the layout spec), tier wall, aisle stair strips at every section boundary (lighter, one tread and one riser per row), neon tier edge, handrail and posts                                                                              |
| C. Middle bowl                       | 6 stepped rows on a raised level, flat concourse deck behind the suite level, a tall tier wall with **lit vomitory doorways** at every other aisle, handrail                                                                                                                                     |
| D. Upper bowl                        | 7 rows, a deck out to the exterior shell, the same wall, doorways and rail treatment                                                                                                                                                                                                             |
| E. Boxes (`boxes.ts`)                | 70 suite boxes (40 VIP, 26 sponsor reserved, 4 sponsor prize): back wall, partition per box, coloured front trim. VIP trim is **purple**, sponsor trim **magenta**. Open above so the seats stay visible; no logos or names                                                                      |
| F. Roof (`roof.ts`)                  | Open retractable-roof-inspired structure: outer compression ring on 16 masts, inner ring, radial trusses, two parked panel frames with tracks, a lighting catwalk with warm-white fixtures and 12 floodlight banks. Only slim members, so it never hides the bowl. One group, toggled by the HUD |
| G. Shell and rear walls (`shell.ts`) | Battered exterior wall with vertical fins, two neon structural bands, 16 lit entrance doorways, a dark plaza, and the inside face that backs the upper concourse                                                                                                                                 |

Statistics (standard venue, after the refinement below): 31 merged meshes (one per group and
material), about 38,700 triangles at high detail, 30,300 at medium and 21,400 at low; built in
about 30 to 55 ms. A test checks that all
coordinates are finite, the court is exactly 23.77 x 10.97 m, the structure stays inside the
expected footprint, the roof and thin trims are **not** occluders, and that the output is
deterministic.

`MeshBuilder` (`mesh-builder.ts`) writes position-only triangle soup; materials use flat shading,
so there are no normal or index buffers and every face stays crisp. All materials render both
sides, so a profile swept in either direction cannot disappear.

## Architectural refinement (founder review of M2)

After reviewing M2 on a Mac, three focused changes were made on this branch. Everything else
(chairs, boxes and their purple/magenta identities, court, net, umpire chair, lighting, camera
presets, filters, selection and lookup, layouts, quality presets, LOD) is unchanged.

| View                              | Before                                                            | After                                                           |
| --------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------- |
| Overview                          | ![before](stadium-3d/refinement/before-1-overview.jpg)            | ![after](stadium-3d/refinement/after-1-overview.jpg)            |
| End stand and rear wall           | ![before](stadium-3d/refinement/before-2-end-stand-rear-wall.jpg) | ![after](stadium-3d/refinement/after-2-end-stand-rear-wall.jpg) |
| Courtside advertising             | ![before](stadium-3d/refinement/before-3-courtside-ads.jpg)       | ![after](stadium-3d/refinement/after-3-courtside-ads.jpg)       |
| VIP and sponsor boxes (unchanged) | ![before](stadium-3d/refinement/before-4-vip-sponsor-boxes.jpg)   | ![after](stadium-3d/refinement/after-4-vip-sponsor-boxes.jpg)   |

### 1. Rounded-rectangle shape without touching the seats

The seat rows are offsets of the M1 reference curve, so each outward offset also grows the corner
radius (3.5 m at the court, about 38 m at the upper rim). Seats must stay on those rows, but the
building around them need not. **No M1 seat position, code, id, count or hash changed** (the lock
test and a new test assert it).

The envelope (`src/stadium3d/shell-shape.ts`) is its own rounded rectangle with the same footprint
(the long sides stand exactly where the old wall stood) and a 20 m corner radius instead of about
40 m. The exterior shell, rear walls and roof rings follow it. The wedge between the round upper rim
and the squarer envelope is closed by a concourse deck lofted from the rim to the wall base
(`ParamRing` matches points between the two curves). A test checks that all 11,588 seats stay at
least 2 m inside the wall face, corners included. Further squaring of the _interior_ seating would
require changing M1 seat positions (a new layout version with `identityFrom`); that was not done and
is not needed for the silhouette.

### 2. Taller rear walls

The rear wall is 36 m high behind the end stands and 27.5 m along the long sides (it eases through
the corners), up from a uniform 27.5 m thin wall. It rises from the same deck as the last tier,
with a plinth, pilasters every 12.5 m, a cornice and a neon line on its inner face. The wall base is
at the last row's tread height and the wall stands 2 m or more behind the last seat, so it never
obstructs a seat. The roof rings and masts were re-seated on the taller wall (still open
framework, still one toggle).

### 3. Sponsor-ready advertising surfaces (empty)

`src/stadium3d/architecture/ads.ts` builds, and `StadiumScene.adSurfaces` exposes, a registry of
**89 independent panels**, all neutral grey placeholders (no logo, brand name or artwork):

- 53 **courtside LED modules** (`AAS-AD-LED-001` to `053`): 2.4 m wide, 0.75 m high, in a continuous
  band on the court barrier, facing the playing area.
- 36 **rear billboards** (`AAS-AD-REAR-<E|W|N|S>-R<row>-<nn>`): about 11 m x 3.4 m, in the bays between
  the pilasters on the straight walls; three rows behind each end stand (12 panels per end) and one
  along each long side (6 per side), always above the last row's sightline.

Each record has an id, kind (`courtside_board` or `led_board`, as in `AdPlacement`), real size,
centre, facing, the mesh it lives in and its first vertex. Faces carry 0..1 texture coordinates
and use a dedicated material (`adLedFace`, `adBillboardFace`), so showing a sponsor later is a
change to that material or an atlas UV remap, not to the architecture or any id. Faces are not
occluders, so they never affect seat picking. Real sponsor content stays gated by the commerce and
sponsor rules (ADR 0006); nothing here sells or selects anything.

Measured cost (software rendering only, see the Performance section for the caveat): +2 draw calls
(181 to 183), about +5% triangles at the default view (balanced 139,164 to 146,174), software
frame time up about 7% (balanced 367 to 405 ms).

## Candidate: rounded-octagon bowl (awaiting founder approval)

**Status: a CANDIDATE, not the final layout.** The approved layout (v1, `layout.lock.json`) is
unchanged and is still what the site shows. The candidate (v2) is previewable at
`/?layout=candidate` (a "CANDIDATE LAYOUT (preview)" badge is shown) and with
`pnpm layout:candidate` (2D SVGs, side-by-side page, comparison report). Nothing replaces v1 until
the founders approve.

| Compared       | Approved v1                       | Candidate v2                   |
| -------------- | --------------------------------- | ------------------------------ |
| Bowl plan      | rounded rectangle (parallel rows) | rounded octagon (mitered rows) |
| Layout version | 1                                 | 2                              |

![2D plan, current vs candidate](stadium-3d/candidate/compare-2d-plan.jpg)

Full-size SVGs: [current](stadium-3d/candidate/current-tier.svg),
[candidate](stadium-3d/candidate/candidate-tier.svg). 3D comparisons (same camera poses, High
quality, software-rendered screenshots): [overview](stadium-3d/candidate/compare-overview.jpg),
[roof off](stadium-3d/candidate/compare-overview-roof-off.jpg),
[top-down](stadium-3d/candidate/compare-top-down.jpg),
[end stand](stadium-3d/candidate/compare-end-stand.jpg),
[courtside boards](stadium-3d/candidate/compare-courtside-boards.jpg),
[boards from the stands](stadium-3d/candidate/compare-boards-from-stands.jpg),
[boards behind the baseline](stadium-3d/candidate/compare-baseline-boards.jpg),
[VIP and sponsor boxes](stadium-3d/candidate/compare-vip-sponsor-boxes.jpg).

### Why this needed the M1 generator, not just the architecture

The previous refinement changed only the building around the seats. The seats themselves sat on
parallel offsets of a rounded rectangle, and a parallel offset grows every corner into a bigger arc
(3.5 m at the court, about 38 m at the rim), which is why the bowl read as an oval. Changing that
means changing seat positions, so it goes through the M1 generator and `identityFrom`.

New curve kind `chamfered_rect` (`src/domain/venue/curve.ts`, additive and backwards compatible: the
old kinds reuse the same arrays, and the approved golden lock still passes byte for byte):

- A rectangle with four 45 degree chamfers and a fillet at all eight vertices (2 m at the court,
  growing by 0.25 m per metre of offset to about 10 m at the rim).
- Rows are **mitered** offsets: the four flat sides stay straight and parallel, and the chamfers
  lengthen with distance from the court. Each point moves linearly with the offset, encoded in two
  arrays (`wx`, `wz`), so section boundaries are still straight rays.
- Same half extents (21 x 12 m), same flat-side lengths (35 m and 17 m between tangent points) as
  the round design. The flat sides keep a **constant length at every row** and the chamfers take all
  the growth (about 1.66 m per metre versus 1.57 for the old quarter circles), so every section
  starts from nearly its old length and the frozen seat counts fit with no forcing.

All five zones (courtside, lower, suite, middle, upper) use the one curve, so they share a single
footprint and the same chamfered profile.

### Exact identity and hash comparison

From `pnpm layout:candidate` (`docs/stadium-3d/candidate/comparison.md`):

| Check                                                                             | Approved v1           | Candidate v2                                             |
| --------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------- |
| Seats / sections                                                                  | 11,588 / 152          | 11,588 / 152                                             |
| Layout version                                                                    | 1                     | 2                                                        |
| Identity hash                                                                     | `16a89e86...4136ea`   | `16a89e86...4136ea` (**identical**)                      |
| Geometry hash                                                                     | `e6690062...e25b`     | `1ea4a367...b20b` (changed, expected)                    |
| Seat code / UUID / row / number / tier / inventory, per seat                      | 11,588 compared       | **11,588 / 11,588 / 11,588** identical, same order       |
| Section table, tier and inventory distributions                                   |                       | identical                                                |
| Seats whose position changed                                                      |                       | 9,420 (largest move 2.0 m, plan only; heights unchanged) |
| Spacing between neighbours in a row (min / median / max, m; minimum allowed 0.42) | 0.499 / 0.508 / 0.670 | 0.503 / 0.521 / 0.692                                    |

The M1 analyser passes on the candidate (no duplicates, no overlapping seats, every seat inside its
section outline, distribution targets met). A test also checks the generator **refuses** a bowl too
small for the frozen seat counts instead of forcing it.

An honest note on the visual size of the change: seat positions move by at most 2 m, because the
frozen seat counts fix each section's length and a polygon that keeps those lengths can only differ
from the round bowl by a couple of metres. The change reads clearly in plan (straight sides, 45
degree transitions, tighter corners) but it is a refinement of shape, not a different footprint. A
bolder octagon (much larger chamfers) would shorten the corner stands and need fewer seats there, i.e.
changing section seat counts; that was not done and would need your decision.

### Courtside advertising boards (both layouts)

The 53 courtside modules were correctly positioned (a continuous ring on the apron edge, behind both
baselines and beside both sidelines) but read as dark blocks with a neon line. They are now
0.9 m boards: separate neutral faces with dark seams between modules, continuous top and bottom
rails, a brighter placeholder material, and the barrier's neon line removed. Each module keeps its id
(`AAS-AD-LED-001`...), size, position, facing and UV rectangle, so sponsor art can be mapped later.
The 36 rear billboards remain as secondary surfaces. Tests check a continuous perimeter, modules
behind the baselines and beside the sidelines, nothing over the court, and a height under 1.1 m.

### If approved

1. Make `shape: 'octagon'` the default in `createArthurAsheVenue` (or switch the page to it).
2. Replace `layout.lock.json` with the candidate lock (`pnpm layout:lock`) and keep the identity hash.
3. Remove the `?layout=candidate` switch and its badge.

Because the identity hash is unchanged, no seat code, id, occupancy or ownership record is affected.

## Candidate: court surround (awaiting founder approval)

**Status: a CANDIDATE.** The current court perimeter is still the default. Preview the candidate at
`/?surround=candidate` (a "COURT SURROUND CANDIDATE (preview)" badge is shown). It is independent of
`?layout=candidate` and the two can be combined (`/?layout=candidate&surround=candidate`).

This is only about item 3 of the founder's reference: the walls and advertising backdrop immediately
round the playing area. The exterior shell, the upper rear walls and the roof are not touched.

| 1. Overview                                           | 2. Baseline (east)                                         | 3. Baseline (west)                                         |
| ----------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| [compare](stadium-3d/surround/compare-1-overview.jpg) | [compare](stadium-3d/surround/compare-2-baseline-east.jpg) | [compare](stadium-3d/surround/compare-3-baseline-west.jpg) |

| 4. Stands, east end                                     | 5. Stands, south side                                    | 6. Backdrop close-up                                          | 7. Sideline detail                                           |
| ------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| [compare](stadium-3d/surround/compare-4-stands-end.jpg) | [compare](stadium-3d/surround/compare-5-stands-side.jpg) | [compare](stadium-3d/surround/compare-6-backdrop-closeup.jpg) | [compare](stadium-3d/surround/compare-7-sideline-detail.jpg) |

![Baseline backdrop, current vs candidate](stadium-3d/surround/compare-2-baseline-east.jpg)

### What the candidate builds (`architecture/court-surround.ts`)

A hierarchy, as one connected system:

- **A. Structural wall** on the apron boundary, dark navy/charcoal, with a back face (seen from the
  stands), a coping and a slim lip. 3.55 m high behind both baselines, easing through the corners
  to 1.0 m along both sidelines (level with the LED rail), so it neither encloses the court nor
  disconnects: it is one continuous wall with a height that changes smoothly.
- **B. Backdrop panels** integrated into the wall behind each baseline: two rows of five modules
  (3.4 m wide, 1.1 m high) with dark seams and a bezel: 20 panels,
  ids `AAS-AD-BACKDROP-<E|W>-R<1|2>-<01..05>`, neutral placeholders on their own mesh and material.
- **C. Courtside LED modules** along the foot of the wall: the existing modules, with **identical
  ids, sizes, positions and mesh ranges** (a test compares them) and unchanged rear billboards.

Each panel is independently addressable (id, size, centre, facing, mesh, first vertex, UVs) and
carries no logo or artwork. There is no neon strip: the old barrier's neon line was already removed
and the wall uses matte navy/charcoal with a dark metal trim.

### Court, run-off and seats

The wall stands entirely outside the apron boundary, so the playing area is unchanged. Tests check
that the court surface, markings, apron, net and umpire chair are byte-identical to the current
version; that every wall and panel vertex is outside the run-off rectangle (6.4 m behind a baseline,
3.66 m beside a sideline; the actual run-off is 9.1 m and 6.5 m and stays so); that no chair is
within 0.25 m of the wall; and that panels face the court centre. No seat, seat identity, layout or
hash is changed (V1 and V2 geometry untouched).

### The trade-off to decide: sightlines behind the baselines

A solid, tall wall hides the court from seats directly behind it, and the lower end rows start low
(0.9 m). The current barrier blocks nobody. Measured with `measureSightlines`
(`src/stadium3d/sightlines.ts`; a seated eye 0.7 m above the cushion looking at the court centre):

| End wall height        | Seats without a direct court view (rounded rectangle bowl) | of which courtside | of which lower bowl |
| ---------------------- | ---------------------------------------------------------- | ------------------ | ------------------- |
| current barrier        | 0                                                          | 0                  | 0                   |
| 1.2 m                  | 80 (0.7%)                                                  | 80                 | 0                   |
| 1.6 m                  | 180 (1.6%)                                                 | 84                 | 96                  |
| 2.0 m                  | 276 (2.4%)                                                 | 84                 | 192                 |
| 2.5 m                  | 488 (4.2%)                                                 | 84                 | 404                 |
| 3.0 m                  | 780 (6.7%)                                                 | 84                 | 696                 |
| **3.55 m (candidate)** | **1,072 (9.3%)**                                           | 84                 | 988                 |

(The octagon bowl gives nearly the same numbers: 1,048 at 3.55 m.) All of them are behind a
baseline (end stands and corners); **no seat along a sideline is affected**, and suite, middle and
upper seats are unaffected. These seats keep their identities; they simply look at the backdrop.
The height is one constant (`SURROUND_END_HEIGHT_M`). If the founders want a backdrop with fewer
blocked seats, a lower wall is the lever; removing the effect entirely would mean moving or
withholding the lowest end rows, which is a seat-layout change that was not made.

### Cost

+2 draw calls (+4 at High) and about +1,000 triangles (+0.7%); software-rendered frame time shows no
measurable difference (balanced 407 vs 405 ms; software rendering only, not GPU numbers).

### If approved

Make `courtSurround: 'candidate'` the default in the scene data, remove the query switch and its
badge, and decide the end-wall height from the table above.

## Candidate: raised end stands (awaiting founder approval)

The tall baseline backdrop is the right architecture, but a 3.55 m wall in front of unchanged stands
blocks the court for the seats directly behind it. Lowering the wall is not the answer; professional
tennis stadiums put the spectators **behind** the backdrop on a raised stand. This candidate builds
that: the stands behind both baselines rise, with real structure under them, so the seats see over the
backdrop. Three designs are previewable at `?stands=A`, `?stands=B` and `?stands=C` (each implies the
court surround; they combine with `?layout=candidate`). The approved default, V1 and V2 are untouched.

Everything below is generated by `pnpm layout:stands` (`scripts/layout/stands.ts`) and
`pnpm layout:sightlines`; the images and `comparison.json` are in `docs/stadium-3d/stands/`.

### How seats are raised (identity is untouched)

Seats move **vertically only**. `lift(x) = baseLift + endLift * smoothstep((|x| - 10) / 11.8)`, one
ramp shared by every tier (`src/domain/venue/lift.ts`, used by the M1 generator for the seats and by
the renderer for the terraces, so the two cannot drift apart). It is zero beyond the base lift for
|x| < 10 m, full from the flat ends (|x| >= 21.8 m), and eases through the chamfers in between. A
shared ramp means the vertical gap between two tiers changes monotonically from the unraised value to
the raised value; it never dips. The upper bowl, the rear walls, the shell and the roof are not
touched (upper lift 0). The generator is re-anchored on the approved layout with `identityFrom`, so
codes, UUIDs, sections, tiers, inventory and row/seat numbers are the approved ones:

|                                              | approved    | A                        | B                        | C                        |
| -------------------------------------------- | ----------- | ------------------------ | ------------------------ | ------------------------ |
| Seats / codes / UUIDs identical              | 11,588      | 11,588 / 11,588 / 11,588 | 11,588 / 11,588 / 11,588 | 11,588 / 11,588 / 11,588 |
| Row, seat number, tier, inventory identical  |             | 11,588                   | 11,588                   | 11,588                   |
| Sections identical (code, count, zone, kind) |             | yes                      | yes                      | yes                      |
| Identity hash                                | `16a89e86…` | `16a89e86…` (equal)      | `16a89e86…` (equal)      | `16a89e86…` (equal)      |
| Geometry hash                                | `e6690062…` | `09548324…`              | `c265922f…`              | `cb40992e…`              |
| Plan positions changed (x, z)                |             | 0                        | 0                        | 0                        |
| Seats raised / max lift                      |             | 6,840 / 2.70 m           | 6,840 / 3.55 m           | 6,840 / 3.00 m           |

(Octagon-bowl hashes: `layout.stands.lock.json`. The lock is verified at load and in the tests.)

### What is built beneath the seats

Every surface reads the same lifted heights (`architecture/lifted.ts`: per-row height arrays shared
by terraces, risers, tier walls, concourse decks, aisle strips, neon tier edges, portals, handrails and
suite-box fronts), so there are no floating sections or gaps:

- **Raised terraces**: one tread and one riser per row, rows keep their approved depth and rise; the
  stairs in the aisles are the same strips, lifted with their rows (risers unchanged).
- **Courtside platform**: the courtside row stands on a platform that runs back, at platform height,
  to the lower bowl's wall, so there is no drop between them.
- **Backdrop**: the court wall keeps the dark wall and two rows of large neutral sponsor panels
  (same 20 backdrop ids); its panel rows adapt to the wall height. Vertical concrete **pilasters** at
  every panel joint stand on the stand side (`court/surroundWall` material), and in C the tall
  backdrop is **stepped back** 0.25 m above a sideline-height barrier base with a coping ledge.
- **Parapet**: the wall top is 0.45 m (B), 0.50 m (C), 0.85 m (A) above the first courtside tread.
- **Handrails**: 0.85 m above the tread (the approved venue's 1.05 m rails sit on the eye line of
  the seat behind, which the new analysis showed for the approved layout too).
- **Suite boxes**: partitions, back wall and header band follow the lifted floor; because the suite
  level is lifted more than the middle level behind it, their height is reduced by that difference so
  they keep their approved height relative to the middle tier's first row.
- **Transitions**: the ramp starts 11.8 m before the flat ends. Worst row slope along a row
  (adjacent seats, rounded-rectangle bowl): B lower bowl 0.43 (23 degrees; 0.22 m between neighbours),
  C 0.36 (0.18 m), A 0.26; octagon within 1%. The lower sideline barrier, the continuous courtside
  LED system and the exterior shell are unchanged.

### Sightline analysis

Realistic seated eye (0.7 m above the cushion, 0.1 m forward), every seat against **16 targets**:
near and far baseline centres, court centre, both service-line centres and singles corners (4),
four court corners and both net posts and the net centre. A seat is blocked if **any** target is hidden.
Obstacles: court wall with coping, handrail bars, and the terraces. Two independent methods:

1. `analyzeSightlines` (analytic: wall, coping, handrail bars at their true heights);
2. `meshSightlines` (`src/stadium3d/mesh-sightlines.ts`): ray casts against the **built triangles**
   of the scene (terraces, risers, decks, tier walls, wall, pilasters, rails), so a gap or overlap in
   the architecture itself would show up.

| Scenario                                 | Blocked, analytic (of 11,588) | Eyes 10 cm lower | Mesh ray cast, court architecture | Min clearance over the wall |
| ---------------------------------------- | ----------------------------- | ---------------- | --------------------------------- | --------------------------- |
| Approved (0.95 m barrier, 1.05 m rails)  | 1,140 (9.84%)                 | 192              | 1,089                             | 0.002 m                     |
| Rejected: 3.55 m wall, stands not raised | 3,748 (32.34%)                | 3,076            | 3,709                             | 0                           |
| **A** moderate                           | 1,590 (13.72%)                | 1,742            | 1,617                             | 0                           |
| **B** integrated lower bowl              | **0 (0.00%)**                 | **0**            | **0**                             | 0.146 m                     |
| **C** stepped hybrid                     | **0 (0.00%)**                 | **0**            | **0**                             | 0.146 m                     |

(Octagon bowl: B and C are 0 as well; A is 1,770.) The strict multi-target test also fails 1,140
seats of the **approved** layout, mostly front-row seats whose eye line is at the 1.05 m handrail or
the barrier; the candidates fix that by lowering handrails to 0.85 m and raising the courtside rows
0.5 m. A leaves 1,590 seats exactly as the exception list in `comparison.json` shows (baseline
centres and corners from the lower bowl); it is shown to prove that a "moderate" lift is not enough.

With eyes 10 cm lower than assumed, B and C stay at 0 in the analytic test. In the mesh test (court
architecture only), nothing behind the baselines is hidden; 660 (B) / 586 (C) upper and middle seats
lose a target to a handrail bar or post, the same handrails the approved venue has.

**What is not solved by this change.** The suite boxes' header bands and partitions (existing M2
architecture, unchanged except the local height adjustment above) already clip the court for some
middle-tier and upper-tier seats in the approved stadium. Counting them as obstacles: approved 3,491
seats (middle 2,752; upper 393), B 4,806 (upper 1,948), C 3,690 (upper 846). Raising the suites
without raising the upper bowl costs the upper bowl some of its view of the near court; C does so far
less than B. Opening the box fronts at the ends (not done: boxes were out of scope) would remove it.
Heads of other spectators and the seats' own chairs are not modelled.

### Candidates compared

|                                                       | A moderate              | B integrated lower bowl   | C stepped hybrid                              |
| ----------------------------------------------------- | ----------------------- | ------------------------- | --------------------------------------------- |
| Backdrop height above the deck                        | 3.55 m                  | 3.55 m                    | 3.10 m, stepped back 0.25 m over a 1.0 m base |
| Lift at the ends (courtside / lower / suite / middle) | 2.7 / 2.2 / 1.4 / 0.7 m | 3.1 / 3.55 / 2.55 / 1.6 m | 2.6 / 3.0 / 2.0 / 1.1 m                       |
| Courtside tread above deck, parapet                   | 2.70 m, 0.85 m          | 3.10 m, 0.45 m            | 2.60 m, 0.50 m                                |
| Smallest tier wall (suite / middle / upper level)     | 1.2 / 1.5 / 2.3 m       | 1.0 / 1.25 / 1.4 m        | 1.0 / 1.3 / 1.9 m                             |
| Worst row slope                                       | 0.26                    | 0.43                      | 0.36                                          |
| Blocked seats (analytic / mesh)                       | 1,590 / 1,617           | 0 / 0                     | 0 / 0                                         |
| Upper bowl seats clipped by suite boxes               | 70                      | 1,948                     | 846                                           |
| Software triangles (balanced / high)                  | n/a                     | 155,954 / 190,598         | 156,270 / 191,454                             |

Software-rendered cost (no GPU measurement): approved 147,008 / 174,410 triangles, surround
148,000 / 176,250, B and C within 6% of those; draw calls 185 / 198 (approved 183 / 194); software
frame times within noise (balanced desktop 563-594 ms).

### Recommendation

**C (stepped hybrid).** It removes every blocked seat (0 of 11,588, 0.146 m clearance, stable when the
eye is 10 cm lower), keeps the tall dark backdrop with two rows of large sponsor panels, and reads as
a built structure (stepped plinth, pilasters, parapet). Against B it gives up 0.45 m of backdrop
height (3.10 m, still 3x the sideline barrier) and in return needs 0.55 m less lift, gentler row
slopes, wider tier walls, and costs the upper bowl less than half as much view. Choose **B** instead
only if the full 3.55 m backdrop matters more than those. **A is rejected** (13.7% blocked).

### If approved

Make the chosen design the default (venue options + `courtSurround: 'candidate'` + raised options in
the scene data), delete the other two and the query switch/badge, re-lock the layout, and decide
whether the suite-box fronts should open at the ends.

## Seats

- **One shared geometry and one shared material.** A chair is a cushion, a reclined back and, by
  quality, a pedestal and base plate, armrests and posts: **20, 40 or 80 triangles** (low, medium,
  high). Vertex tints separate the cushion and back (take the seat colour) from the dark frame.
- **About 150 `InstancedMesh` chunks.** Seats are contiguous per section in the layout, so a chunk
  is a contiguous range inside one section (at most 512 instances; the standard venue's sections
  are all smaller, giving 152 chunks). `seatIndex = chunk.start + instanceId`.
- **Two venue-wide buffers.** The model matrices (16 floats per seat) and the colours (3 floats per
  seat, linear RGB) are single `Float32Array`s; every chunk's attributes are `subarray` views of
  them. Changing colour mode is one pass over the colour array and a re-upload flag per chunk.
- **Colour modes.** Status (`locked`, `available`, `held`, `claimed` shown as "Claimed (demo)",
  `sponsor`, `withheld`) and tier (`standard`, `premium`, `front_row`, `courtside`, `vip_box`,
  `sponsor_box`). Palettes live in `src/stadium3d/palette.ts`; VIP is purple, sponsor magenta.
  The legend doubles as a **filter**: pressing a category keeps it lit and dims everything else.
- **Highlights.** Hover and selection write one seat's colour and re-upload only its chunk's colour
  attribute. The selected seat also gets a beam and a ring that scale with camera distance so it
  stays visible from the overview.
- **Level of detail.** A chunk farther than a quality-dependent distance (85 / 55 / 38 m for
  high / balanced / low, with 8% hysteresis) swaps to a **10-triangle wedge**. Only the chunk's
  geometry changes; instance counts, matrices, colours and the seat mapping do not.

## Picking

`src/stadium3d/seat-picking.ts` tests the pointer ray against one small sphere per seat (11.6k
cheap tests, well under a millisecond) directly on the layout positions, instead of raycasting
hundreds of thousands of instance triangles. The sphere radius grows with distance (about 3 px of
slack) so far seats stay hoverable, and among overlapping spheres the one **under the cursor**
wins. Hidden seats are rejected with one raycast against the few architecture meshes that occlude
(tread, riser, wall, shell), so a seat behind a wall or the shell cannot be selected. The result is
a layout index, mapped to the stable seat code. Instance ids from Three.js are never used.

Hover is throttled to one pick per animation frame. A click is a short press that did not drag the
camera; a tap selects on touch.

## Camera and navigation

`CameraController` (`src/stadium3d/viewport/camera-controller.ts`) wraps Three's `OrbitControls`
(shipped inside `three`, so no CDN-dependent helper library is needed).

- **Mouse and trackpad:** left drag orbits, right drag pans, the wheel (or a trackpad pinch) zooms.
- **Touch:** one finger orbits, two fingers pinch-zoom and pan.
- **Buttons:** rotate, zoom in and out, reset and the presets below (rotate buttons are hidden on
  phones, where the gestures are the primary route).
- **Keyboard:** the canvas is focusable and OrbitControls' arrow-key panning is enabled; this is
  library behaviour and is not covered by a test.

Presets (animated with smoothing, instant under `prefers-reduced-motion`): **Reset view** (the
default elevated three-quarter pose), **Overview**, **Top-down** (north up) and **Court**. Rotate
and zoom buttons are also provided. Limits (`src/stadium3d/camera-presets.ts`): distance 9 to 250 m,
polar angle at most 82 degrees (never below the horizon), the orbit target kept inside a box over
the arena, and the camera never below 2.2 m, so it cannot enter the court or get lost. Damping
is on. Framing adapts to the viewport's aspect ratio.

## Website

`src/features/stadium/` holds the shell: header with the COURT CROWD wordmark, venue title,
seat statistics and a **DEMO DATA** badge (repeated over the arena); view options (status/tier,
roof on/off, graphics quality); the legend and filter; camera controls; the selected-seat panel
(a side panel on desktop, a bottom sheet on small screens) and a **Go to a seat by code** field,
which is also the keyboard route to a seat; and the footer with the unofficial-project notice and
the commerce-disabled build status. The 2D layout inspector (`pnpm layout:debug`) is unchanged.

Layout: on screens 1024 px and wider the HUD overlays the arena (legend and camera controls docked
at the bottom over the dark shell); below that, the controls stack around the viewport so nothing
covers it. Tested at 1440, 1280, 820 and 390 px: no horizontal overflow, the arena viewport is
a usable size, every HUD button is reachable (the element at its centre is itself) and touch
targets are at least 32 px.

Accessibility: the canvas is focusable and labelled; seat details are plain HTML beside it; every
control has a text or `aria-label`; selection has `Escape`; and without WebGL 2 the page shows a
2D information view (seats per zone, the seat-code lookup and details) instead of an empty canvas.

## Performance

Design:

- **Demand rendering** (`frameloop="demand"`): a frame is drawn only when something changed. A
  still scene draws no frames (checked by an e2e test).
- **Adaptive pixel ratio**: capped per preset and reduced while the camera moves.
- **Few draw calls**: about 181 per frame (152 seat chunks, 29 architecture meshes), inside the
  budget in `docs/venue-asset-spec.md`; per-chunk frustum culling.
- **Chunk LOD**, shared geometry and material, buffers shared by `subarray` views.
- **No post-processing, no particles, no bloom.** Shadows only in the "high" preset.
- **Disposal**: `StadiumScene.dispose()` releases every geometry, material and instanced mesh
  exactly once. Unit-tested in Node; an e2e test also checks that, after a quality round trip, the
  renderer's geometry count returns to its starting value.
- **Lazy loading**: the 949 KiB (249 KiB gzip) chunk with Three.js and React Three Fiber is loaded
  only in the browser, after the page shell; the initial page JavaScript is 727 KiB (222 KiB gzip).

| Preset   | Pixel ratio cap | Chair (triangles) | Full-chair distance | Shadows | Antialiasing | Default for                |
| -------- | --------------- | ----------------- | ------------------- | ------- | ------------ | -------------------------- |
| High     | 2               | 80                | 85 m                | yes     | yes          | opt-in on desktop          |
| Balanced | 1.5             | 40                | 55 m                | no      | yes          | default                    |
| Low      | 1               | 20                | 38 m                | no      | no           | small touch screens (auto) |

### Measured results (and what they do not show)

**These are not GPU numbers.** This sandbox has no GPU: headless Chromium renders WebGL in software
(ANGLE / SwiftShader, Xeon 2.1 GHz, Node 22.23). The figures below are a CPU-rasteriser worst case
for relative comparison and regression checks. A frame rate on a real GPU has **not** been
measured and is not claimed. Reproduce with `pnpm build && PW_CHROMIUM_PATH=... pnpm bench:3d`.

Continuous camera motion for 10 s per row, canvas at device pixel ratio 1. "Triangles" is the
renderer's count for one frame at the default view.

| Viewport | Preset   | Canvas  | Triangles | Draw calls | fps (software) | ms/frame | Idle frames in 3 s |
| -------- | -------- | ------- | --------- | ---------- | -------------- | -------- | ------------------ |
| 1280x800 | low      | 960x690 | 131,892   | 181        | 3.5            | 287      | 0                  |
| 1280x800 | balanced | 960x690 | 139,164   | 181        | 2.7            | 367      | 0                  |
| 1280x800 | high     | 960x690 | 162,590   | 193        | 1.9            | 524      | 0                  |
| 390x844  | low      | 372x439 | 131,892   | 181        | 4.3            | 234      | 0                  |
| 390x844  | balanced | 372x439 | 139,164   | 181        | 3.7            | 269      | 0                  |
| 390x844  | high     | 372x439 | 162,590   | 193        | 2.9            | 346      | 0                  |

Before the chunk LOD was added, the same run gave 247,772 / 486,804 / 973,750 triangles and
3.2 / 1.6 / 0.8 fps (desktop low / balanced / high): the LOD cut the default-view triangle count by
47% (low), 71% (balanced) and 83% (high).

Other measurements: first frame 1.2 to 1.6 s after navigation (all presets) in this browser; venue
data load (layout plus occupancy) 74 to 116 ms; scene construction 32 to 54 ms; JS heap 18 to
23 MB.

**What drives the software number.** A controlled experiment in the same browser with plain
Three.js (no application code, a throwaway test) shows that the software rasteriser's cost is
dominated by the **number of instances**, not triangles, resolution or antialiasing:

| Plain Three.js, 960x690                          | ms/frame |
| ------------------------------------------------ | -------- |
| 181 draw calls, 1 instance each                  | 8        |
| 181 draw calls x 64 instances (11.6k), 116k tris | 213      |
| same, 232k triangles                             | 231      |
| same, 464k triangles                             | 284      |
| same, 372x439 canvas                             | 193      |
| same, MSAA on                                    | 208      |

So about 200 ms per frame is a floor of this software renderer for 11.6k instances; the app's
367 ms (balanced) is that floor plus the architecture's fill cost. A GPU draws the same instances
in a small fraction of a millisecond. The expectation that real GPUs (including recent phones) run
this scene smoothly is a **hypothesis**, to be confirmed on the founders' own devices; if a device
struggles, the Low preset and the "interaction" pixel ratio exist for that.

## Safeguards

- **No network from the app.** The e2e suite asserts zero third-party requests, including while
  using the arena; `pnpm guard:hosts` scans the built `out/` (which now contains Three.js) and
  passes. No font, HDRI, decoder or texture is fetched; drei helpers that load from CDNs are
  deliberately not used (`@react-three/drei` is not installed).
- **Dependencies added** (all MIT, exact pins; `docs/licenses.md`): `three` 0.187.0,
  `@react-three/fiber` 9.8.2 (stable v9, not v10), `@types/three` 0.187.0. Transitive packages
  are MIT, BSD-3-Clause or Apache-2.0.
- **Commerce remains disabled** and the integrity wall is intact: `src/stadium3d` is a leaf layer
  (it cannot import features, app, state, data, commerce or dev), checked by lint and the wall
  tests. The e2e suite asserts there is no donation, store, payment, sign-in or credential UI;
  the only text field is the seat-code lookup.
- **Cost**: EUR 0; no service, asset or tool was bought.

## Tests

- `tests/stadium3d/seat-pipeline.test.ts`: stadium data and lock, chunk plan and instance to seat
  mapping (including regenerated plans), stable ids and codes, status and tier colours, filter
  dimming, seat world matrices, picking, selected-seat info.
- `tests/stadium3d/scene.test.ts`: architecture (finite, ITF court, footprint, occluders,
  determinism, detail levels), chair geometry, instanced scene (counts, shared resources, per-chunk
  positions and bounds, colours, hover and selection, marker, roof toggle), picking and occlusion,
  LOD, resource disposal, quality presets.
- `tests/e2e/`: `smoke.spec.ts` (foundation guarantees, no third-party requests, noindex, no
  commerce UI), `stadium.spec.ts` (arena counters, selection, hover and click, filters, roof,
  camera presets and limits, drag and wheel, quality change and cleanup, idle rendering, four
  responsive layouts, the phone bottom sheet), `webgl-fallback.spec.ts` (WebGL disabled).

## Known limitations

- The architecture is stylised and procedural; it is a stand-in for the later Blender asset
  (`docs/venue-asset-spec.md`). There are no scoreboard, LED content or crowd.
- No text or labels in 3D (no font is loaded); section codes appear in the panel, not on stands.
- Light is a hemisphere plus two directional lights; shadows exist only in High. There is no
  reflection or bloom, so the "neon" is flat emissive colour.
- A seat behind a transparent or very thin structure (roof, rails) is still pickable by design.
- Software-rendered frame rates only; no GPU measurement.
- `THREE.Clock` deprecation warning in the console comes from React Three Fiber 9.8 internals.
