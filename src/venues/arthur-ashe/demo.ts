import type { DemoOccupancyOptions } from '../../domain/seats/demo-occupancy.ts'

/**
 * Shared DEMO occupancy settings for this venue, used by the debug tools, the docs and the tests so
 * they all show the same fictional scenario: the upper bowl and four middle-bowl sections are not
 * open yet, everything else is a mix of available, held and claimed demo seats.
 */
export const ASHE_DEMO_OCCUPANCY_OPTIONS: DemoOccupancyOptions = {
  lockedZones: ['upper'],
  lockedSectionCodes: ['M13', 'M14', 'M15', 'M16'],
}
