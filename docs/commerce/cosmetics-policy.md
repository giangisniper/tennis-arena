# Cosmetics policy

A paid product may only ever grant one or more of these capabilities (the allow-list in
`src/domain/commerce/entitlements.ts`, pinned by `tests/wall/w8-entitlements.test.ts`):

| Capability           | Meaning and limits                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| `avatar_skin`        | Alternative look for the holder's avatar.                                                              |
| `avatar_accessory`   | Decorative item on the holder's avatar.                                                                |
| `profile_theme`      | Visual theme of the holder's own profile page.                                                         |
| `seat_skin`          | Alternative look of the holder's own, already-earned seat.                                             |
| `seat_visual_effect` | Render-only effect on the holder's own seat, within a fixed visual budget.                             |
| `supporter_badge`    | A badge on the holder's profile and seat card. A paid cosmetic, not recognition for voluntary support. |
| `self_stats_view`    | The holder's own participation history. Nothing about other participants beyond what free members see. |

## Hard limits

- A cosmetic never changes seat position, tier, size, search rank, ordering or discoverability.
- `seat_visual_effect` must not occlude neighbouring seats or exceed a brightness cap, and every
  viewer has a "reduce effects" setting.
- Badges appear on the profile and seat card only: never on leaderboards, rankings, search results
  or in any ordering.
- `self_stats_view` must not reveal scoring thresholds, cut-offs, forecasts or other fans' data, and
  nothing in the product gives paying members early access to competitions.
- Cosmetics ship in their own public file, never inside the occupancy snapshot (W6).
- Basic personalization stays free so the free product is complete.
- Cosmetic entitlements lapse or are revoked (refund) without any effect on points, seats, tenure
  or rank (W8).

## Prohibited permanently

Paid points, ranks, eligibility, priority, extra chances, early access to competitions, loot boxes,
mystery boxes, gacha or any paid randomness, paid seat tiers, "skip the queue" or "reserve a seat"
products, and user-to-user gifts or marketplaces (deferred; revisit only with counsel).

## Deferred, not prohibited

Custom avatar uploads need moderation capacity and are deferred. The first catalog, whenever it
exists, consists of pre-made cosmetics from a procedural set.
