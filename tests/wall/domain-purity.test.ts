import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { stripComments } from '../../scripts/guards/flags.ts'
import { listSourceFiles } from '../helpers/imports.ts'
import { repoRoot } from '../helpers/tmp.ts'

/**
 * The venue/seat engine must run unchanged in Node (generator, tests, CI) and in the browser (the
 * M2 loader). So pure domain code and venue packages may not use Node-only APIs, and may not depend
 * on React, Three.js or any other rendering library.
 */
describe('domain and venue code is platform-neutral', () => {
  const roots = ['src/domain', 'src/venues'].map((dir) => path.join(repoRoot, dir))
  const files = roots.flatMap((root) => listSourceFiles(root))

  it('finds the files it is meant to check', () => {
    expect(files.length).toBeGreaterThan(35)
  })

  it('imports no node: module', () => {
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, path.relative(repoRoot, file)).not.toMatch(
        /from\s+['"]node:|require\(\s*['"]node:/,
      )
    }
  })

  it('uses no Node-only globals', () => {
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, path.relative(repoRoot, file)).not.toMatch(
        /\bprocess\.|\bBuffer\b|\b__dirname\b|\brequire\(/,
      )
    }
  })

  it('imports no rendering or UI library (Three.js and React belong to M2)', () => {
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, path.relative(repoRoot, file)).not.toMatch(
        /from\s+['"](react|react-dom|three|@react-three\/[^'"]+|next[^'"]*)['"]/,
      )
    }
  })

  it('is not coupled to the DOM either', () => {
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, path.relative(repoRoot, file)).not.toMatch(
        /\bdocument\.|\bwindow\.|\blocalStorage\b/,
      )
    }
  })
})
