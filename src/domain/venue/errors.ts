/**
 * Raised when a venue definition or layout spec is invalid. `issues` lists every problem found, so
 * a configuration author sees all of them at once instead of fixing them one by one.
 */
export class VenueConfigError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(
      `Invalid venue configuration (${issues.length} issue${issues.length === 1 ? '' : 's'}):\n` +
        issues.map((i) => `  - ${i}`).join('\n'),
    )
    this.name = 'VenueConfigError'
    this.issues = issues
  }
}
