export interface Violation {
  readonly guard: string
  readonly message: string
  readonly location?: string
}

export function formatViolation(v: Violation): string {
  return `  ✗ [${v.guard}] ${v.message}${v.location ? `  (${v.location})` : ''}`
}
