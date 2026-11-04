# Seat layout and occupancy binary formats

Specification of the two files the generator writes and the future renderer loads. Both are small,
little-endian and self-validating. Code: `src/domain/seats/layout-binary.ts` and
`src/domain/seats/occupancy.ts`.

## 1. Seat layout file, format 1.0 ("CCSL")

Typical name: `layout.v<layoutVersion>.bin`. Zero-copy loadable: every column is a typed array
aligned to 4 bytes.

### Header (32 bytes, little endian)

| Offset | Type    | Field          | Notes                                                                      |
| -----: | ------- | -------------- | -------------------------------------------------------------------------- |
|      0 | char[4] | magic          | `CCSL`                                                                     |
|      4 | u16     | format major   | Breaking changes. A reader rejects any major it does not know              |
|      6 | u16     | format minor   | Additive changes. A reader accepts a higher minor and skips unknown chunks |
|      8 | u32     | layout version | The venue's layout revision (section 4)                                    |
|     12 | u32     | seat count     |                                                                            |
|     16 | u32     | chunk count    | Includes the final HASH chunk                                              |
|     20 | u32     | total length   | Must equal the file size                                                   |
|     24 | u32     | flags          | 0                                                                          |
|     28 | u32     | reserved       | 0                                                                          |

### Chunks

After the header come `chunk count` chunks, each: `char[4] tag`, `u32 payload length`, the payload,
then zero padding up to a multiple of 4 bytes. Canonical order:

| Tag    | Payload                             | Bytes per seat | Meaning                                                          |
| ------ | ----------------------------------- | -------------: | ---------------------------------------------------------------- |
| `META` | UTF-8 JSON (section 2)              |              - | Venue, enums, identity hash, section table, outlines             |
| `POSN` | Int32[3 x seats], x y z interleaved |             12 | Position of the seat cushion centre, millimetres                 |
| `YAW_` | Uint16[seats]                       |              2 | Yaw in 1/65536 turn, [0, 65535]                                  |
| `PTCH` | Int16[seats]                        |              2 | Terrace rake in 1/65536 turn, signed                             |
| `ROWI` | Uint16[seats]                       |              2 | Row ordinal in the section (0 = nearest the court)               |
| `SEAT` | Uint16[seats]                       |              2 | Seat number in the row, 1-based, increasing clockwise from above |
| `TIER` | Uint8[seats]                        |              1 | Index into `SEAT_TIERS`                                          |
| `INVT` | Uint8[seats]                        |              1 | Index into `SEAT_INVENTORIES`                                    |
| `HASH` | 32 bytes                            |              - | SHA-256 of **every byte before this chunk**: the **layout hash** |

22 bytes of columns per seat plus the section table. The section index of a seat is **not** stored: seats
are contiguous per section, so it is derived from the section table (and re-checked on load).

### 2. META block

JSON with a fixed key order and integer-only numbers (so the bytes are reproducible):

```json
{
  "venue": { "id": "fe941a3f-...", "code": "AAS", "slug": "arthur-ashe" },
  "layoutVersion": 1,
  "seatCount": 11588,
  "units": "m",
  "quantization": { "positionUnitMm": 1, "angleUnitsPerTurn": 65536 },
  "coordinateSystem": { "handedness": "right", "up": "+Y", "north": "-Z", "...": "..." },
  "enums": { "tier": ["standard", "premium", "front_row", "courtside", "vip_box", "sponsor_box"],
             "inventory": ["community", "sponsor_reserved", "sponsor_prize_pool", "house", "withheld"] },
  "identityHash": "16a89e86...",
  "generator": { "name": "court-crowd-layout", "version": "1" },
  "sections": [
    { "code": "L01", "name": "Lower Bowl East 1", "zone": "lower", "stand": "E", "kind": "seating",
      "startIndex": 920, "seatCount": 196, "rowSeatCounts": [14, 15, "..."],
      "boundsMm": [minX, minY, minZ, maxX, maxY, maxZ], "outlineMm": [x, z, x, z, "..."] }
  ]
}
```

Section order in the table is the seat-index order. `outlineMm` is the closed plan polygon of the section
(inner edge forward, outer edge back), usable as a picking proxy.

### 3. Hashes

| Hash              | Covers                                           | Changes when                                        |
| ----------------- | ------------------------------------------------ | --------------------------------------------------- |
| **layout hash**   | the whole file (header, META, all columns)       | anything changes: geometry, classification, version |
| **identity hash** | venue id + per-section row seat counts (by code) | the set of seat codes changes; **not** for geometry |

Both are SHA-256 (a dependency-free pure-TypeScript implementation, verified against `node:crypto`).
Determinism: the generator uses no randomness or clock and quantizes everything to integers, so the
same input gives the same bytes. It relies on the JavaScript engine's `Math.sin/cos/pow` being
deterministic across platforms (true for V8 on Linux and macOS); the committed lock detects any
difference. The **binary file is the interchange format**: the renderer never regenerates geometry.

### 4. Versioning strategy

| What changes                                 | Bump                                             | Reader behaviour                                                                                         |
| -------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Layout reorganised, field widths changed     | format **major**                                 | Rejects the file (`unsupported_major`)                                                                   |
| New chunk or META field added                | format **minor**                                 | Accepts; skips unknown chunks; hash still covers them                                                    |
| New tier/inventory value appended to an enum | format minor                                     | Accepts files whose enum list is a prefix of the known list; rejects unknown values (`unsupported_enum`) |
| Geometry or classification republished       | **layoutVersion** (venue)                        | Caller can require a version (`version_mismatch`)                                                        |
| Seats added (new sections/rows)              | layoutVersion; identity hash changes by addition | Existing codes and ids unchanged                                                                         |

Rules of use:

- A seat's identity never depends on the file version. Loading layout v2 for a seat created under v1
  yields the same code and id.
- `layoutVersion` must be bumped whenever the layout hash changes in a published venue. The lock tool
  refuses to rewrite the lock otherwise (`pnpm layout:lock`).
- Consumers pin what they depend on: `decodeSeatLayout(bytes, { venueId, layoutVersion, hash, identityHash })`.
  Any mismatch raises a typed error.

### 5. Validation on load

`decodeSeatLayout` throws `LayoutFormatError` with one of these codes:

`little_endian_required`, `truncated`, `bad_magic`, `unsupported_major`, `bad_length`, `bad_chunk`,
`duplicate_chunk`, `missing_chunk`, `bad_meta`, `unsupported_enum`, `hash_mismatch`, `inconsistent`,
`identity_mismatch`, `venue_mismatch`, `version_mismatch`.

Checks, in order: magic, major, declared length, chunk framing, the SHA-256 (so any flipped byte is
caught before anything is interpreted), META schema, header/META agreement, enum prefix compatibility,
column sizes, then structure: sections tile the seats contiguously, row counts add up, rows and seat
numbers are exactly the canonical enumeration (which makes codes unique by construction), tier and
inventory are compatible (no sponsor seat outside the sponsor tier), every seat lies inside its
section's recorded bounds, and the stored identity hash matches the section table.

## 6. Occupancy snapshot, format 1.0 ("CCOS")

| Offset | Type      | Field          | Notes                                    |
| -----: | --------- | -------------- | ---------------------------------------- |
|      0 | char[4]   | magic          | `CCOS`                                   |
|      4 | u16 / u16 | major / minor  |                                          |
|      8 | u32       | layout version | The layout this snapshot was made for    |
|     12 | u32       | seat count     |                                          |
|     16 | u32       | flags          | bit 0 = **demo data** (fictional)        |
|     20 | u8[32]    | layout hash    | Binds the snapshot to one exact layout   |
|     52 | u8[seats] | statuses       | Index into `SEAT_STATUSES`, layout order |

11,588 seats = 11,640 bytes. `assertSnapshotMatchesLayout` rejects a snapshot made for any other layout
hash, version or seat count; `validateOccupancy` rejects statuses that contradict the inventory (for
example a claimed sponsor seat).

## 7. Tooling

| Command                                          | Output                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `pnpm layout:generate [standard\|small\|stress]` | `generated/arthur-ashe/layout.v1.<variant>.bin`, demo occupancy, demo holders, report              |
| `pnpm layout:debug`                              | `generated/arthur-ashe/layout-debug.html`, an interactive inspector (open it in a browser)         |
| `pnpm layout:docs`                               | Refreshes the committed images in `docs/assets/` (a test fails if they go stale)                   |
| `pnpm layout:bench`                              | Benchmark table below, plus `generated/benchmark.json`                                             |
| `pnpm layout:lock`                               | Updates `src/venues/arthur-ashe/layout.lock.json`; refuses identity changes or an unbumped version |

`generated/` is git-ignored. Nothing generated contains personal data; demo occupancy uses fictional
`DemoFan-NNNNN` identities and is flagged as demo.

## 8. Measurements

Measured with `pnpm layout:bench` (medians of 5 runs, `--expose-gc`) on the development container:
Intel Xeon @ 2.1 GHz (4 vCPU), Node 22.23, Linux x64. They are indicative; expect different absolute
numbers on other machines, but the same shape.

| Variant       |  Seats | Sections | Generate |  Encode |  Decode | Analyze | Analyze + UUIDs | Binary size | Bytes/seat | Typed-array memory |
| ------------- | -----: | -------: | -------: | ------: | ------: | ------: | --------------: | ----------: | ---------: | -----------------: |
| ~1,000 seats  |    980 |       34 |   5.9 ms |  0.4 ms |  1.8 ms |  4.2 ms |         11.3 ms |    33.4 KiB |       34.9 |           ~0.0 MiB |
| ~11,500 seats | 11,588 |      152 |  21.9 ms |  2.9 ms |  4.8 ms | 20.1 ms |        128.1 ms |   301.6 KiB |       26.7 |           ~0.3 MiB |
| ~50,000 seats | 50,046 |      189 |  61.3 ms | 12.2 ms | 14.3 ms | 67.9 ms |        653.8 ms |  1147.2 KiB |       23.5 |           ~1.1 MiB |

All three layouts validate with **zero** duplicate codes, duplicate ids, invalid transforms, seat
overlaps and section-membership errors; the nearest two seats are 0.499 m apart (threshold 0.42 m).
Generation scales roughly linearly; the section table (with outlines) dominates the small file, which is
why bytes per seat fall as the venue grows. Memory figures are the layout's typed arrays; garbage-collected
intermediate arrays during generation are transient. The 50,000-seat variant is a stress configuration
(every bowl scaled up), not a product design.

## 9. Loader sketch for M2 (design only, not implemented)

```ts
const bytes = new Uint8Array(await (await fetch(layoutUrl)).arrayBuffer())
const layout = decodeSeatLayout(bytes, { venueId, layoutVersion, hash }) // throws on any defect
const snapshot = decodeOccupancy(new Uint8Array(await (await fetch(occupancyUrl)).arrayBuffer()))
assertSnapshotMatchesLayout(snapshot, layout) // same layout, or refuse

for (const section of layout.sections) {
  // one InstancedMesh chunk each
  // matrices from positionsMm[i*3..], yaw[i], pitch[i] for i in section.startIndex..+seatCount
  // per-instance status attribute from snapshot.statuses.subarray(startIndex, startIndex + seatCount)
}
// picking: section proxy (outlineMm / boundsMm) -> analytic seat test -> seatCodeAt(layout, index)
```
