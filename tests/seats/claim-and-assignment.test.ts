import { describe, expect, it } from 'vitest'
import {
  SEAT_INVENTORIES,
  SEAT_STATUSES,
  SEAT_TIERS,
  isTierInventoryCompatible,
} from '../../src/domain/seats/enums.ts'
import { evaluateClaim } from '../../src/domain/seats/claimability.ts'
import {
  AssignmentEventError,
  currentReferences,
  foldAssignmentEvents,
  type SeatAssignmentEvent,
} from '../../src/domain/seats/assignment.ts'
import type { SeatId } from '../../src/domain/seats/ids.ts'
import type { ProfileId } from '../../src/domain/shared/ids.ts'

describe('claim pre-check (sponsor seats are never claimable by ordinary fans)', () => {
  it('refuses every sponsor-inventory seat in every status', () => {
    for (const tier of SEAT_TIERS) {
      for (const inventory of ['sponsor_reserved', 'sponsor_prize_pool'] as const) {
        if (!isTierInventoryCompatible(tier, inventory)) continue
        for (const status of SEAT_STATUSES) {
          const decision = evaluateClaim({ tier, inventory, status })
          expect(decision, `${tier}/${inventory}/${status}`).toEqual({
            ok: false,
            reason: 'sponsor_inventory',
          })
        }
      }
    }
  })

  it('refuses house and withheld inventory in every status', () => {
    for (const status of SEAT_STATUSES) {
      expect(evaluateClaim({ tier: 'premium', inventory: 'house', status })).toEqual({
        ok: false,
        reason: 'house_inventory',
      })
      expect(evaluateClaim({ tier: 'standard', inventory: 'withheld', status })).toEqual({
        ok: false,
        reason: 'withheld_inventory',
      })
    }
  })

  it('allows only available community seats, and maps every other status to a reason', () => {
    expect(
      evaluateClaim({ tier: 'standard', inventory: 'community', status: 'available' }),
    ).toEqual({ ok: true, requiresEligibility: false })
    expect(evaluateClaim({ tier: 'standard', inventory: 'community', status: 'locked' })).toEqual({
      ok: false,
      reason: 'locked',
    })
    expect(evaluateClaim({ tier: 'standard', inventory: 'community', status: 'held' })).toEqual({
      ok: false,
      reason: 'held',
    })
    expect(evaluateClaim({ tier: 'standard', inventory: 'community', status: 'claimed' })).toEqual({
      ok: false,
      reason: 'already_claimed',
    })
    expect(evaluateClaim({ tier: 'standard', inventory: 'community', status: 'sponsor' })).toEqual({
      ok: false,
      reason: 'not_available',
    })
    expect(evaluateClaim({ tier: 'standard', inventory: 'community', status: 'withheld' })).toEqual(
      { ok: false, reason: 'not_available' },
    )
  })

  it('flags VIP seats as needing explicit eligibility and no other tier', () => {
    for (const tier of SEAT_TIERS) {
      if (tier === 'sponsor_box') continue
      const decision = evaluateClaim({ tier, inventory: 'community', status: 'available' })
      expect(decision).toEqual({ ok: true, requiresEligibility: tier === 'vip_box' })
    }
  })

  it('covers the whole inventory vocabulary', () => {
    expect(SEAT_INVENTORIES.length).toBe(5)
  })
})

const seat = (n: number) => `00000000-0000-8000-8000-${String(n).padStart(12, '0')}` as SeatId
const profile = (n: number) => `profile-${n}` as ProfileId
const at = (minute: number) => `2030-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`

function assigned(
  id: string,
  assignment: string,
  seatNo: number,
  profileNo: number,
  minute: number,
): SeatAssignmentEvent {
  return Object.freeze({
    kind: 'seat_assigned' as const,
    eventId: id,
    occurredAt: at(minute),
    seatId: seat(seatNo),
    assignmentId: assignment,
    profileId: profile(profileNo),
    source: 'award' as const,
  })
}

function released(
  id: string,
  assignment: string,
  seatNo: number,
  minute: number,
): SeatAssignmentEvent {
  return Object.freeze({
    kind: 'seat_released' as const,
    eventId: id,
    occurredAt: at(minute),
    seatId: seat(seatNo),
    assignmentId: assignment,
    reason: 'moved' as const,
  })
}

describe('assignment history is an append-only event log', () => {
  it('projects current ownership and keeps every past assignment', () => {
    const events = Object.freeze([
      assigned('e1', 'a1', 1, 1, 0),
      assigned('e2', 'a2', 2, 2, 1),
      released('e3', 'a1', 1, 5),
      assigned('e4', 'a3', 1, 3, 6),
    ])
    const state = foldAssignmentEvents(events)
    expect(state.current.get(seat(1))?.profileId).toBe(profile(3))
    expect(state.current.get(seat(2))?.profileId).toBe(profile(2))

    const history = state.history.get(seat(1))!
    expect(history.map((r) => r.assignmentId)).toEqual(['a1', 'a3'])
    expect(history[0]).toMatchObject({
      releasedAt: at(5),
      releaseReason: 'moved',
      profileId: profile(1),
    })
    expect(history[1]).toMatchObject({
      releasedAt: null,
      releaseReason: null,
      profileId: profile(3),
    })
  })

  it('never mutates its input and returns frozen records', () => {
    const events = Object.freeze([assigned('e1', 'a1', 1, 1, 0), released('e2', 'a1', 1, 2)])
    const before = JSON.stringify(events)
    const state = foldAssignmentEvents(events)
    expect(JSON.stringify(events)).toBe(before)
    expect(Object.isFrozen(state.history.get(seat(1))![0])).toBe(true)
    expect(Object.isFrozen(state.history.get(seat(1)))).toBe(true)
  })

  it('exposes light references for the currently assigned seats only', () => {
    const state = foldAssignmentEvents([
      assigned('e1', 'a1', 1, 1, 0),
      assigned('e2', 'a2', 2, 2, 1),
      released('e3', 'a2', 2, 3),
    ])
    expect(currentReferences(state)).toEqual([
      { assignmentId: 'a1', seatId: seat(1), since: at(0) },
    ])
  })

  it('enforces one owner per seat at a time', () => {
    const run = () =>
      foldAssignmentEvents([assigned('e1', 'a1', 1, 1, 0), assigned('e2', 'a2', 1, 2, 1)])
    expect(run).toThrow(AssignmentEventError)
    try {
      run()
    } catch (error) {
      expect((error as AssignmentEventError).code).toBe('seat_already_assigned')
    }
  })

  it.each([
    ['release without owner', [released('e1', 'a1', 1, 0)], 'no_current_assignment'],
    [
      'release names another assignment',
      [assigned('e1', 'a1', 1, 1, 0), released('e2', 'a9', 1, 1)],
      'assignment_mismatch',
    ],
    [
      'duplicate event id',
      [assigned('e1', 'a1', 1, 1, 0), assigned('e1', 'a2', 2, 2, 1)],
      'duplicate_event_id',
    ],
    [
      'duplicate assignment id',
      [assigned('e1', 'a1', 1, 1, 0), assigned('e2', 'a1', 2, 2, 1)],
      'duplicate_assignment_id',
    ],
    [
      'out of order',
      [assigned('e1', 'a1', 1, 1, 5), assigned('e2', 'a2', 2, 2, 1)],
      'out_of_order',
    ],
  ] as const)('rejects: %s', (_name, events, code) => {
    try {
      foldAssignmentEvents(events)
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(AssignmentEventError)
      expect((error as AssignmentEventError).code).toBe(code)
    }
  })

  it('rejects malformed timestamps', () => {
    const bad = Object.freeze({
      ...assigned('e1', 'a1', 1, 1, 0),
      occurredAt: 'yesterday',
    }) as SeatAssignmentEvent
    expect(() => foldAssignmentEvents([bad])).toThrow(/Bad timestamp/)
  })
})
