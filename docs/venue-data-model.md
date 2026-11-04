# Venue data model

How a venue, its seats, their positions, their occupancy and (in future) their owners are modelled
and kept apart. Implemented in M1 under `src/domain/venue`, `src/domain/seats` and
`src/domain/shared`; one venue package (`src/venues/arthur-ashe`) uses it.

> Seats here are **virtual community seats** of an original, stylised design. They are not the
> physical seating inventory or capacity of any real stadium, and the engine is generic: nothing in
> `src/domain` refers to a particular venue (a test enforces this).

## 1. Four separated layers

The central rule of M1: **identity, geometry, occupancy and ownership never share a record, and
none of them is derived from a Three.js instance index.**

| Layer                | What it holds                                                    | Changes when                                   | Code                                                                   | Persisted as                                     |
| -------------------- | ---------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------ |
| 1. Static layout     | Where every seat is: position, yaw, rake, section outlines       | The 3D model or geometry is revised            | `SeatLayout` (`seats/layout.ts`), generator (`venue/generator.ts`)     | Versioned binary file `layout.vN.bin` (CCSL)     |
| 2. Logical inventory | What every seat IS: id, code, section, row, number, tier, class  | Seats are added; classification is republished | `Seat` (`seats/seat.ts`), derived from the layout by code              | Seat table (later); today derived on demand      |
| 3. Dynamic occupancy | The state of every seat now: locked, available, held, claimed... | Constantly                                     | `OccupancySnapshot` (`seats/occupancy.ts`)                             | One status byte per seat, bound to a layout hash |
| 4. Ownership history | Who held which seat, and when                                    | Appended to, never edited                      | `SeatAssignmentEvent` + `foldAssignmentEvents` (`seats/assignment.ts`) | Append-only event table (later milestone)        |

Dependencies point one way: occupancy and ownership refer to seats by **seat code / seat id**; seats
refer to a layout only through a `layoutVersion`; the layout refers to nothing. Regenerating geometry
therefore cannot disturb occupancy or ownership, and a new occupancy snapshot cannot disturb geometry.

```
VenueDefinition  (what exists: sections, tiers, legal posture)     LayoutSpec (how it is drawn: curve, bands, rules)
        \                                                                /
         +------------------------  generateSeatLayout  ---------------+
                                          |
                                     SeatLayout  --- encode --->  layout.vN.bin  (hash, identityHash)
                                          |
              seat code  <----- identity ------>  seat id (UUID)
                  |                                   |
        OccupancySnapshot (per layout hash)    SeatAssignmentEvent log (append-only)
```

## 2. Identity: what a seat IS

- **Seat code**: `<VENUE>-<SECTION>-<ROW>-<NUMBER>`, for example `AAS-L19-B-10`.
  Venue code `^[A-Z]{2,5}$`, section code `^[A-Z0-9]{1,8}$`, row label `A..Z, AA..ZZ` (A = row
  nearest the court), seat number a positive integer printed with a minimum width of 2. The width
  never depends on how many seats a row has.
- **Seat id**: a deterministic UUID (RFC 9562 UUIDv8 layout, SHA-256 based) derived from
  `(namespace, venue id, "seat", seat code)`. The same code in the same venue always yields the same
  id, on every machine, forever. Section ids are derived the same way from `(venue id, "section", code)`.
- **Venue id** is a fixed UUID written once in the venue's definition and never changed.
- **The render/instance index is not an identifier.** It is the seat's position in one layout's
  arrays and changes whenever sections are reordered or seats are added. Nothing may store it. The
  only index-based API is lookup in a specific loaded layout (`indexOfSeatCode`).

### Identity hash and re-anchoring

`identityHash` = SHA-256 of the venue id plus, for each section sorted by code, its per-row seat
counts. Seat codes are a pure function of that data, so the hash changes if and only if the set of
seat codes changes. It is unaffected by geometry, tiers and section order.

Seat counts per row normally come from geometry (row length / seat pitch). To change geometry
**without** changing identity, regenerate with the published layout as `identityFrom`:

- counts and tier/inventory classification are frozen per (section, row);
- only positions are recomputed;
- if the new geometry would put seats closer than `minSeatSpacingM`, generation **fails** instead of
  silently overlapping them (tested on the real venue);
- existing sections or rows may not disappear unless `allowRetirement` is passed deliberately;
- new sections or new rows are allowed and simply add new codes.

This is the mechanism by which the procedural prototype can later be replaced by a Blender model
without any fan's seat changing identity (section 8).

## 3. Coordinate system

All dimensions are metres. The same system is used by the generator, the layout file and the debug
views, and is chosen to map cleanly to Three.js and glTF.

| Item          | Definition                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Handedness    | Right-handed, **+Y up** (Three.js and glTF convention)                                                                                                                                |
| Origin        | Centre of the court, on the court surface (y = 0)                                                                                                                                     |
| Court         | 23.77 m (baseline to baseline) along **X**, 10.97 m (doubles width) along **Z**                                                                                                       |
| Compass       | **East = +X, west = -X, north = -Z, south = +Z**                                                                                                                                      |
| Plan view     | Seen from above, X is right and Z is down the screen, so north is up                                                                                                                  |
| Section order | Clockwise seen from above, starting at the east stand: E, SE, S, SW, W, NW, N, NE                                                                                                     |
| Seat number   | Increases in the same clockwise direction along a row                                                                                                                                 |
| Row number    | 0 = nearest the court; offset and elevation increase outward                                                                                                                          |
| Yaw           | Rotation about +Y. A seat model faces local +Z (glTF front); yaw makes it face `(sin yaw, 0, cos yaw)`. In Three.js: `rotation.y = yaw`. An east-stand seat faces west, `yaw = -pi/2` |
| Pitch         | Rake angle of the terrace under the seat, `atan(riser / rowDepth)`, positive when the floor rises away from the court. Courtside is 0                                                 |
| Quantization  | Positions in integer millimetres, angles in 1/65536 of a turn (about 0.0055 degrees)                                                                                                  |

**Blender mapping** (glTF exporter, "+Y up"): Blender `(x, y, z)` becomes glTF `(x, z, -y)`. So our X
is Blender X, our up is Blender Z, and **north (-Z) is +Y in Blender**. A seat modelled facing Blender
-Y (toward the standard front view) faces +Z in glTF, which is our yaw-0 direction.

## 4. Models

### Venue-level (`src/domain/venue`)

`VenueDefinition` (`definition.ts`, validated by `defineVenue`):

| Field                       | Meaning                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | Fixed venue UUID (identity root)                                                                                                                      |
| `slug`, `code`              | URL slug and the seat-code prefix                                                                                                                     |
| `displayName`, `tournament` | Presentation only                                                                                                                                     |
| `legal`                     | Brand mode (`unofficial` / `licensed` / `neutral`), commercial-use flag, disclaimer. An unofficial venue can never allow commercial use (schema rule) |
| `court`                     | Must equal the standard 23.77 x 10.97 m (schema rule)                                                                                                 |
| `virtualCapacityNote`       | Must state that seats are virtual (schema rule)                                                                                                       |
| `tierPolicies`              | Per tier, explicit eligibility rules. Required, non-empty, for claimable `vip_box` seats                                                              |
| `sections`                  | `VenueSection[]`                                                                                                                                      |

`VenueSection`: `id` (derived), `code`, `name`, `zone` (courtside, lower, suite, middle, upper), `stand`
(N, NE, E, SE, S, SW, W, NW), `kind` (`seating` or `box`), `bandId`, `span {u0,u1}` (angular extent as
fractions of the reference curve; `u1 < u0` wraps), `tags` (labels used by tier rules).

`LayoutSpec` (`layout-spec.ts`, validated by `parseLayoutSpec`): `layoutVersion`; `curve` (rounded
rectangle or superellipse); `aisleM` (gap between sections along a row); `minSeatSpacingM` (also the
overlap threshold); `bands` (stacked rings of rows: `firstRowOffsetM`, `rows`, `rowDepthM`,
`baseElevationM`, `riserM`, `seatPitchM`, optional fixed `seatsPerRow` for boxes); `rules` (first
match wins: zone / stand / tags / row range -> tier + inventory); optional `targets` (expected
distribution, checked by analysis, never forced).

### Seat-level (`src/domain/seats`)

| Type                      | Purpose                                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SeatTier`                | `standard`, `premium`, `front_row`, `courtside`, `vip_box`, `sponsor_box`                                                                                            |
| `SeatInventory`           | Who may ever hold it: `community`, `sponsor_reserved`, `sponsor_prize_pool`, `house`, `withheld`                                                                     |
| `SeatStatus`              | Dynamic state: `locked`, `available`, `held`, `claimed`, `sponsor`, `withheld`                                                                                       |
| `Seat`                    | Logical seat: `id`, `code`, `venueId`, `sectionId`, `sectionCode`, `tier`, `row`, `seatNumber`, `inventory`, `layoutVersion`. No coordinates, no occupancy, no owner |
| `SeatTransform`           | `x, y, z` (metres), `yaw`, `pitch` (radians), read from the layout by seat index                                                                                     |
| `SeatLayout`              | Columnar typed arrays + section table + `layoutVersion`, `identityHash`, `hash`                                                                                      |
| `LayoutSection`           | Code, name, zone, stand, kind, contiguous seat range, per-row counts, bounds, plan outline                                                                           |
| `OccupancySnapshot`       | Status byte per seat bound to a layout hash; carries an `isDemo` flag                                                                                                |
| `SeatAssignmentReference` | Light pointer `{ assignmentId, seatId, since }` to a seat's current assignment                                                                                       |
| `SeatAssignmentEvent`     | Immutable `seat_assigned` / `seat_released` facts                                                                                                                    |

Closed vocabularies are **append-only** (their array positions are binary codes); tests pin them.

## 5. Tier, inventory and status rules

- **Sponsor separation is structural.** `sponsor_reserved` and `sponsor_prize_pool` exist only in the
  `sponsor_box` tier, and the `sponsor_box` tier contains no `community` inventory
  (`isTierInventoryCompatible`). The generator, the binary decoder and the occupancy validator all
  refuse any other combination.
- **Claim pre-check** (`evaluateClaim`): sponsor, house and withheld inventory can never be claimed
  by an ordinary fan, whatever their status. Community seats are claimable only when `available`.
  `vip_box` claims report `requiresEligibility: true`. (The database function will be the authority
  later; this mirrors it for the UI and the mock adapter.)
- **Status must match inventory** (`validateOccupancy`): sponsor-inventory seats are `sponsor`,
  house and withheld seats are `withheld`, community seats are locked / available / held / claimed.
- **VIP eligibility** is explicit data (`tierPolicies`), expressed in the closed vocabulary of
  `src/domain/community/eligibility.ts`, which contains no payment predicate (integrity wall W4).

## 6. Ownership history

Ownership is a list of immutable events, never a mutable "owner" field:

- `seat_assigned { eventId, occurredAt, seatId, assignmentId, profileId, source }`
- `seat_released { eventId, occurredAt, seatId, assignmentId, reason }`

`foldAssignmentEvents(events)` replays them and returns the current owners plus the **complete
history** per seat. It enforces: one owner per seat at a time (release before re-assign), a release must
name the seat's current assignment, event ids and assignment ids are unique, time order is
non-decreasing, timestamps are ISO 8601 UTC. It never mutates its input and returns frozen records, so
a release or a move can never overwrite a past assignment. M1 defines the shape and invariants only;
there is no storage, no user and no registration yet.

## 7. Validation

- **Schemas** (zod): `VenueDefinitionInputSchema`, `LayoutSpecSchema`, plus the META block of the
  binary file. Errors list every problem at once (`VenueConfigError.issues`).
- **Cross-validation** (`validateVenueGeometry`): unknown bands, zone mismatches, overlapping
  sections in a band (wrap-aware), radially overlapping bands, pitch below minimum spacing, box and
  seating sections mixed, rows no tier rule covers, incompatible tier/inventory, VIP without
  eligibility.
- **Layout analysis** (`analyzeLayout`): duplicate codes and ids, invalid transforms (range, rake,
  inside the court, not facing the court), overlaps via a spatial grid, section membership by
  point-in-polygon, distribution against targets.

## 8. How M1 connects to M2 (the 3D stadium)

M2 will load a layout and render it; it adds the renderer and nothing that M1 must change.

1. **Load**: fetch `layout.vN.bin`, `decodeSeatLayout(bytes, { layoutVersion, hash })` (validates
   everything). The typed arrays are zero-copy views.
2. **Build instance data**: for each section, compose each seat's matrix from `positionsMm`, `yaw` and
   `pitch` into a `Float32Array`. Seats of one section are contiguous, so each section becomes one
   `InstancedMesh` chunk (the plan in ADR 0002). Suggested orientation: `rotation.set(pitch, yaw, 0, 'YXZ')`
   (to be confirmed visually in M2).
3. **Dynamic state**: upload the occupancy snapshot as a per-instance status attribute. A claim changes
   one byte; geometry is untouched. Reject a snapshot whose `layoutHash` differs
   (`assertSnapshotMatchesLayout`).
4. **Picking**: use `LayoutSection.outlineMm` and `boundsMm` as the section proxies, then an analytic
   test inside the section. The result is a seat **index**; convert it to a seat **code** immediately
   (`seatCodeAt`) before it leaves the renderer. Never pass the index on.
5. **Replace the shell**: the procedural bowl and the layout are independent. A Blender GLB replaces
   the _architecture_; seats remain instances placed from the layout. If the new model changes where
   rows run, re-generate positions with `identityFrom` so every seat keeps its code and id
   (`docs/venue-asset-spec.md`).

The `layout.lock.json` golden hash makes any change to geometry or identity a visible, reviewed event.

## 9. Adding another venue (Rod Laver Arena, Centre Court, ...)

No engine change is needed. Create `src/venues/<slug>/` with: a fixed venue id and code; a
`LayoutSpec` (curve kind and size, bands, rules); the sections (explicit stable codes); tier policies;
`targets`; a lock file. Generate, run `analyzeLayout`, inspect with `pnpm layout:debug`. Other venues
are **not** implemented in M1; the superellipse curve and the small test venues in `tests/helpers`
exist to prove the engine is not tied to the first venue.
