import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface TempProject {
  readonly dir: string
  cleanup(): void
}

/** Creates a throwaway project directory from a map of relative path -> file contents. */
export function makeTempProject(files: Record<string, string>): TempProject {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'court-crowd-test-'))
  for (const [relative, contents] of Object.entries(files)) {
    const full = path.join(dir, relative)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, contents)
  }
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

export const repoRoot = path.resolve(import.meta.dirname, '..', '..')
