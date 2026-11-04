import { afterEach, describe, expect, it } from 'vitest'
import {
  auditLicenses,
  getSection,
  isLicenseAllowed,
  parseTableRows,
} from '../../scripts/guards/licenses.ts'
import { makeTempProject, repoRoot, type TempProject } from '../helpers/tmp.ts'

let project: TempProject | undefined
afterEach(() => project?.cleanup())

function ledger(depRows: string, assetRows = '| None |  |  |  |  |'): string {
  return `# Ledger

## Direct dependencies

| Package | Version range | License | Purpose |
| ------- | ------------- | ------- | ------- |
${depRows}

## Third-party assets

| Path | Source | License | Attribution required | Verified on |
| ---- | ------ | ------- | -------------------- | ----------- |
${assetRows}
`
}

function projectWith(options: {
  license?: string
  ledgerLicense?: string
  withRow?: boolean
  assetRows?: string
  extraFiles?: Record<string, string>
}) {
  const license = options.license ?? 'MIT'
  return makeTempProject({
    'package.json': JSON.stringify({ dependencies: { foo: '1.0.0' } }),
    'node_modules/foo/package.json': JSON.stringify({ name: 'foo', license }),
    'docs/licenses.md': ledger(
      options.withRow === false
        ? ''
        : `| foo | 1.0.0 | ${options.ledgerLicense ?? license} | test |`,
      options.assetRows,
    ),
    ...options.extraFiles,
  })
}

describe('guard: licence and provenance ledger', () => {
  it('passes when the ledger matches the installed dependency', async () => {
    project = projectWith({})
    expect(await auditLicenses(project.dir)).toEqual([])
  })

  it('fails when a direct dependency has no ledger row', async () => {
    project = projectWith({ withRow: false })
    const violations = await auditLicenses(project.dir)
    expect(violations.some((v) => v.message.includes('no row'))).toBe(true)
  })

  it('fails when the ledger licence differs from the installed licence', async () => {
    project = projectWith({ license: 'MIT', ledgerLicense: 'Apache-2.0' })
    expect(
      (await auditLicenses(project.dir)).some((v) =>
        v.message.includes('installed package declares'),
      ),
    ).toBe(true)
  })

  it('fails for a licence that is not on the allow-list', async () => {
    project = projectWith({ license: 'GPL-3.0-only' })
    expect((await auditLicenses(project.dir)).some((v) => v.message.includes('allow-list'))).toBe(
      true,
    )
  })

  it('fails when a public asset is not in the provenance ledger', async () => {
    project = projectWith({
      extraFiles: { 'public/models/arena.glb': 'x', 'public/data/occupancy.json': '{}' },
    })
    const violations = await auditLicenses(project.dir)
    expect(violations).toHaveLength(1)
    expect(violations[0]?.message).toContain('public/models/arena.glb')
  })

  it('accepts a listed asset with full provenance, and rejects an incomplete row', async () => {
    const complete = '| models/arena.glb | own work (Blender) | CC0-1.0 | no | 2030-01-01 |'
    project = projectWith({ assetRows: complete, extraFiles: { 'public/models/arena.glb': 'x' } })
    expect(await auditLicenses(project.dir)).toEqual([])
    project.cleanup()

    const incomplete = '| models/arena.glb | own work (Blender) |  |  |  |'
    project = projectWith({ assetRows: incomplete, extraFiles: { 'public/models/arena.glb': 'x' } })
    expect((await auditLicenses(project.dir)).length).toBeGreaterThan(0)
  })

  it('fails when the ledger lists a package that is not a dependency', async () => {
    project = makeTempProject({
      'package.json': JSON.stringify({ dependencies: {} }),
      'docs/licenses.md': ledger('| ghost | 1 | MIT | stale |'),
    })
    expect(
      (await auditLicenses(project.dir)).some((v) => v.message.includes('not a direct dependency')),
    ).toBe(true)
  })

  it('evaluates SPDX-style expressions', () => {
    expect(isLicenseAllowed('MIT')).toBe(true)
    expect(isLicenseAllowed('(MIT OR GPL-3.0-only)')).toBe(true)
    expect(isLicenseAllowed('MIT AND GPL-3.0-only')).toBe(false)
    expect(isLicenseAllowed('GPL-3.0-only')).toBe(false)
    expect(isLicenseAllowed('CC-BY-NC-4.0')).toBe(false)
  })

  it('parses markdown tables and sections', () => {
    const md = ledger('| a | 1 | MIT | x |')
    expect(parseTableRows(getSection(md, 'Direct dependencies') ?? '')).toEqual([
      ['a', '1', 'MIT', 'x'],
    ])
    expect(getSection(md, 'Nope')).toBeNull()
  })

  it('passes on the real repository', async () => {
    expect(await auditLicenses(repoRoot)).toEqual([])
  })
})
