# Arthur Ashe-inspired layout (venue package `arthur-ashe`)

The first venue: an **original, stylised digital arena inspired by the architecture of a major tennis
stadium**. It is configured entirely in `src/venues/arthur-ashe/definition.ts`; the generic engine
knows nothing about it.

> **Not a survey, not official.** Section codes, row counts, dimensions and seat counts are our own
> design parameters. The result is about **11,588 virtual community seats**, not the physical seating
> inventory or capacity of any real stadium. Unofficial concept: not affiliated with, endorsed by or
> connected to any tournament, venue or governing body. Commercial use is blocked for this venue.

![Seats coloured by tier](assets/arthur-ashe-layout-tiers.svg)

_Plan view, north up. Colour by tier. Regenerate with `pnpm layout:docs`._

![Demo occupancy](assets/arthur-ashe-layout-status-demo.svg)

_The same layout with **DEMO DATA** occupancy (fictional): locked, available, held, claimed (demo),
sponsor-reserved, withheld/house; VIP box seats carry a purple halo._

## 1. Shape and dimensions

Everything is metres in the venue coordinate system (`docs/venue-data-model.md`): origin at the court
centre, X along the 23.77 m court length (east +X), Z along the 10.97 m width (north -Z), Y up.

- **Plan**: a rounded rectangle, not a circle. Reference curve half extents **21.0 m (X) x 12.0 m
  (Z)**, corner radius **3.5 m**. Every row is an exact parallel offset of it, so rows keep constant
  depth and the bowls round off gradually: nearly rectangular close to the court, rounder in the upper
  bowl.
- **Four major stands plus four corners** (E, SE, S, SW, W, NW, N, NE), with the long sidelines to the
  north and south and the shorter baseline stands to the east and west.
- **Overall footprint** of seat centres: X +-55.5 m, Z +-46.5 m, height 0.35 m to 19.3 m.

### Bands (rings of rows, stacked outward)

| Band      | Zone      | First row offset (m) | Rows | Row depth (m) | First row height (m) | Riser (m) |  Rake | Seats per row / pitch (m) |
| --------- | --------- | -------------------: | ---: | ------------: | -------------------: | --------: | ----: | ------------------------- |
| courtside | courtside |                0.800 |    1 |          1.20 |                 0.35 |      0.00 |  0.0° | 0.62 m                    |
| lower     | lower     |                3.625 |   12 |          0.85 |                 0.90 |      0.42 | 26.3° | 0.50 m                    |
| suite     | suite     |               16.575 |    2 |          1.15 |                 7.52 |      0.35 | 16.9° | 4 per row (boxes)         |
| middle    | middle    |               21.325 |    6 |          0.85 |                10.07 |      0.50 | 30.5° | 0.52 m                    |
| upper     | upper     |               29.425 |    7 |          0.85 |                15.57 |      0.62 | 36.1° | 0.50 m                    |

Offsets are measured outward from the reference curve. Between sections along a row there is a
0.8 m aisle; the minimum seat spacing is 0.42 m (the nearest two seats are 0.499 m apart).

## 2. Sections and naming

Sections are angular spans of the reference curve, so they line up radially across the bowls. Codes are
explicit and stable (they are part of every seat code):

| Ring        | Codes                                       | Sections | Layout around the ring (clockwise from the east stand)                    |
| ----------- | ------------------------------------------- | -------: | ------------------------------------------------------------------------- |
| Courtside   | `C01`-`C10`                                 |       10 | E 1, SE 1, S 2, SW 1, W 1, NW 1, N 2, NE 1                                |
| Lower bowl  | `L01`-`L24`                                 |       24 | E 2, SE 2, S 6, SW 2, W 2, NW 2, N 6, NE 2                                |
| Suite level | `VB01`-`VB40`, `SB01`-`SB26`, `PB01`-`PB04` |       70 | Equal-width boxes around the full ring (VIP, sponsor, sponsor prize pool) |
| Middle bowl | `M01`-`M24`                                 |       24 | as lower bowl                                                             |
| Upper bowl  | `U01`-`U24`                                 |       24 | as lower bowl                                                             |

Example seat codes: `AAS-L19-B-10` (lower bowl, north stand, row B, seat 10), `AAS-VB07-A-02`
(VIP box 7, row A, seat 2). Seat numbers increase clockwise; row A is nearest the court.

The ten **courtside** sections form a single ring one row deep right around the playing area. Each
**box** holds 8 seats in two rows of 4.

## 3. Distribution

Resulting seat counts (**11,588** seats, 0.8% from the 11,500 target), checked in the tests against
configurable targets:

| Tier        | Seats | Target | Deviation | Where                                                    |
| ----------- | ----: | -----: | --------: | -------------------------------------------------------- |
| standard    | 7,480 |  7,500 |      0.3% | Lower-bowl rear row, whole middle and upper bowls        |
| premium     | 2,568 |  2,500 |      2.7% | Lower bowl, rows D-K (rows 3-10), every section          |
| front row   |   788 |    800 |      1.5% | Lower bowl, rows A-C (rows 0-2), every section           |
| courtside   |   192 |    200 |      4.0% | The courtside ring                                       |
| VIP box     |   320 |    320 |        0% | 40 boxes x 8                                             |
| sponsor box |   240 |    240 |        0% | 30 boxes x 8 (26 sponsor-reserved, 4 sponsor prize pool) |

By zone: courtside 192, lower 3,728, suite 560, middle 2,840, upper 4,268.

By inventory class: **community 11,183**, sponsor_reserved 208, sponsor_prize_pool 32, house 45,
withheld 120. House seats are a small organisers' block in the lower bowl (`L14`, rows A-C, tier
front row). Withheld seats are the front two rows of the four upper-bowl end sections (`U01`, `U02`,
`U13`, `U14`), reserved for broadcast camera positions. Neither can be claimed by fans.

**Rules** (`LayoutSpec.rules`, first match wins):

1. house block -> front row / `house`
2. camera sections, upper bowl rows A-B -> standard / `withheld`
3. courtside ring -> courtside / `community`
4. suite VIP boxes -> VIP box / `community` (claimable only through explicit eligibility rules)
5. suite sponsor boxes -> sponsor box / `sponsor_reserved`
6. suite prize boxes -> sponsor box / `sponsor_prize_pool`
7. lower bowl rows A-C -> front row / `community`
8. lower bowl rows D-K -> premium / `community`
9. everything else -> standard / `community`

**VIP eligibility** (explicit, versioned data in `tierPolicies`, using the closed community rule
vocabulary): minimum Crowd Level 3, at least 5 verified participations, no open violations. These are
placeholders for later tuning; nothing here is offered to anyone. **Sponsor seats are structurally
separate**: they exist only in the sponsor box tier and no community seat is in it.

All of this is configurable: change `rules`, band rows or `targets` in the venue file, regenerate, and
the tests report the new distribution.

## 4. Lock and reproducibility

`src/venues/arthur-ashe/layout.lock.json` pins the current layout:

| Item          | Value                                                              |
| ------------- | ------------------------------------------------------------------ |
| layoutVersion | 1                                                                  |
| seats         | 11,588 in 152 sections                                             |
| layout hash   | `e6690062165730ee01952ab5aa906a2431f5bfaadc0373eaaed57891fd60e25b` |
| identity hash | `16a89e86cf93a9c90dd8e6bd924e05d688aa143324b87a17ecff6e22db4136ea` |

A test regenerates the layout and fails if it differs. If geometry must change, bump
`ARTHUR_ASHE_LAYOUT_VERSION`, regenerate with `identityFrom` the published layout so identities hold,
and run `pnpm layout:lock`.

## 5. Inspecting it

```bash
pnpm layout:debug
```

Open `generated/arthur-ashe/layout-debug.html` in a browser: colour by tier, status (demo) or zone;
toggle outlines, labels and the court; scroll to zoom, drag to pan; hover any seat to read its code,
section, tier, inventory, status and fictional holder. It makes no network requests.

## 6. Known simplifications

- Seats are points with an orientation. There is no seat, riser, roof or concourse geometry yet (M2).
- The layout is symmetric. Real stadiums have tunnels, vomitories, a roof, and asymmetric stands.
- Row counts are uniform across a ring; there is no step-aisle structure inside sections beyond the
  gaps between sections.
- No sightline, accessibility-seating or evacuation analysis.
- The seat counts and distribution are product placeholders chosen for plausibility and tunable in one file.

## 7. Next: M2

M2 loads this layout, builds one instanced mesh per section, applies the occupancy snapshot, and draws
a procedural shell (bowl, roof, LED ring, court). See "How M1 connects to M2" in
`docs/venue-data-model.md`.
