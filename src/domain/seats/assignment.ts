import type { ProfileId } from '../shared/ids.ts'
import type { SeatId } from './ids.ts'

/**
 * Seat ownership as an append-only event history (design and pure fold; no storage yet).
 *
 * Events are immutable facts. Current ownership is a PROJECTION of the event list, never a mutable
 * field, so a release or a reassignment can never overwrite history: the record of every past
 * assignment stays derivable forever. A later milestone persists these events in an append-only
 * table; this module defines the shape and the invariants.
 */
export type AssignmentSource = 'award' | 'admin' | 'migration'
export type ReleaseReason = 'owner_request' | 'expired' | 'revoked' | 'moved' | 'migration'

export interface SeatAssignedEvent {
  readonly kind: 'seat_assigned'
  readonly eventId: string
  /** ISO 8601 UTC, e.g. 2030-01-01T10:00:00.000Z. */
  readonly occurredAt: string
  readonly seatId: SeatId
  readonly assignmentId: string
  readonly profileId: ProfileId
  readonly source: AssignmentSource
}

export interface SeatReleasedEvent {
  readonly kind: 'seat_released'
  readonly eventId: string
  readonly occurredAt: string
  readonly seatId: SeatId
  readonly assignmentId: string
  readonly reason: ReleaseReason
}

export type SeatAssignmentEvent = SeatAssignedEvent | SeatReleasedEvent

/** Light pointer to the current assignment of a seat. Used by occupancy views. */
export interface SeatAssignmentReference {
  readonly assignmentId: string
  readonly seatId: SeatId
  readonly since: string
}

/** One assignment interval, derived from events. Open while `releasedAt` is null. */
export interface SeatAssignmentRecord {
  readonly assignmentId: string
  readonly seatId: SeatId
  readonly profileId: ProfileId
  readonly source: AssignmentSource
  readonly assignedAt: string
  readonly releasedAt: string | null
  readonly releaseReason: ReleaseReason | null
}

export interface AssignmentLedgerState {
  /** Seats that currently have an owner. */
  readonly current: ReadonlyMap<SeatId, SeatAssignmentRecord>
  /** Every assignment ever made for each seat, oldest first, including released ones. */
  readonly history: ReadonlyMap<SeatId, readonly SeatAssignmentRecord[]>
}

export type AssignmentErrorCode =
  | 'duplicate_event_id'
  | 'out_of_order'
  | 'duplicate_assignment_id'
  | 'seat_already_assigned'
  | 'no_current_assignment'
  | 'assignment_mismatch'
  | 'invalid_timestamp'

export class AssignmentEventError extends Error {
  readonly code: AssignmentErrorCode
  readonly eventId: string

  constructor(code: AssignmentErrorCode, eventId: string, message: string) {
    super(message)
    this.name = 'AssignmentEventError'
    this.code = code
    this.eventId = eventId
  }
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

/**
 * Replays events in order and returns the projection. Pure: never mutates its input, and the
 * returned records are frozen. Throws AssignmentEventError on any violated invariant:
 *  - one owner per seat at a time (a seat must be released before it can be assigned again);
 *  - a release must name the seat's current assignment;
 *  - event ids and assignment ids are unique;
 *  - events are in non-decreasing time order.
 */
export function foldAssignmentEvents(
  events: readonly SeatAssignmentEvent[],
): AssignmentLedgerState {
  const current = new Map<SeatId, SeatAssignmentRecord>()
  const history = new Map<SeatId, SeatAssignmentRecord[]>()
  const eventIds = new Set<string>()
  const assignmentIds = new Set<string>()
  let lastTime = ''

  for (const event of events) {
    if (!ISO_UTC.test(event.occurredAt)) {
      throw new AssignmentEventError(
        'invalid_timestamp',
        event.eventId,
        `Bad timestamp: ${event.occurredAt}`,
      )
    }
    if (eventIds.has(event.eventId)) {
      throw new AssignmentEventError('duplicate_event_id', event.eventId, 'Event id used twice.')
    }
    eventIds.add(event.eventId)
    if (event.occurredAt < lastTime) {
      throw new AssignmentEventError('out_of_order', event.eventId, 'Events must be in time order.')
    }
    lastTime = event.occurredAt

    const open = current.get(event.seatId)
    if (event.kind === 'seat_assigned') {
      if (open) {
        throw new AssignmentEventError(
          'seat_already_assigned',
          event.eventId,
          'Seat already has an owner.',
        )
      }
      if (assignmentIds.has(event.assignmentId)) {
        throw new AssignmentEventError(
          'duplicate_assignment_id',
          event.eventId,
          'Assignment id reused.',
        )
      }
      assignmentIds.add(event.assignmentId)
      const record: SeatAssignmentRecord = Object.freeze({
        assignmentId: event.assignmentId,
        seatId: event.seatId,
        profileId: event.profileId,
        source: event.source,
        assignedAt: event.occurredAt,
        releasedAt: null,
        releaseReason: null,
      })
      current.set(event.seatId, record)
      const list = history.get(event.seatId) ?? []
      list.push(record)
      history.set(event.seatId, list)
    } else {
      if (!open) {
        throw new AssignmentEventError(
          'no_current_assignment',
          event.eventId,
          'Seat has no owner to release.',
        )
      }
      if (open.assignmentId !== event.assignmentId) {
        throw new AssignmentEventError(
          'assignment_mismatch',
          event.eventId,
          'Release names another assignment.',
        )
      }
      const closed: SeatAssignmentRecord = Object.freeze({
        ...open,
        releasedAt: event.occurredAt,
        releaseReason: event.reason,
      })
      current.delete(event.seatId)
      const list = history.get(event.seatId)!
      list[list.length - 1] = closed // replaces the OPEN projection; the events themselves are untouched
    }
  }

  return {
    current,
    history: new Map([...history].map(([seat, list]) => [seat, Object.freeze([...list])])),
  }
}

export function currentReferences(state: AssignmentLedgerState): SeatAssignmentReference[] {
  return [...state.current.values()].map((record) => ({
    assignmentId: record.assignmentId,
    seatId: record.seatId,
    since: record.assignedAt,
  }))
}
