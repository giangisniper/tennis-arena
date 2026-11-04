/**
 * Standard tennis court dimensions in metres (ITF). Every venue is built around the same court;
 * only the surroundings differ. The origin of the venue coordinate system is the court centre.
 */
export interface CourtSpec {
  /** Baseline to baseline, along the X axis. */
  readonly lengthM: number
  /** Doubles sideline to sideline, along the Z axis. */
  readonly widthM: number
}

export const STANDARD_COURT: CourtSpec = { lengthM: 23.77, widthM: 10.97 }
export const SINGLES_WIDTH_M = 8.23
/** Net to service line. */
export const SERVICE_LINE_DISTANCE_M = 6.4
