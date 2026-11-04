import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectImports, findWallViolations, type ImportEdge } from '../helpers/imports.ts'
import { repoRoot } from '../helpers/tmp.ts'

const srcDir = path.join(repoRoot, 'src')

describe('W1: community, social, identity, seat, venue and 3D code never import commerce or dev', () => {
  it('holds for the real source tree', () => {
    expect(findWallViolations(collectImports(srcDir), srcDir)).toEqual([])
  })

  it('detects a community file importing commerce (alias and relative forms)', () => {
    const edges: ImportEdge[] = [
      { file: path.join(srcDir, 'domain/community/x.ts'), specifier: '@/domain/commerce/money' },
      { file: path.join(srcDir, 'domain/social/y.ts'), specifier: '../commerce/index.ts' },
      { file: path.join(srcDir, 'stadium3d/z.tsx'), specifier: '../domain/commerce/catalog.ts' },
    ]
    expect(findWallViolations(edges, srcDir)).toHaveLength(3)
  })

  it('detects commerce importing community, a package, or UI code', () => {
    const file = path.join(srcDir, 'domain/commerce/x.ts')
    const edges: ImportEdge[] = [
      { file, specifier: '../community/eligibility.ts' },
      { file, specifier: '@/domain/seats/seat' },
      { file, specifier: 'zod' },
      { file, specifier: '@/features/store' },
    ]
    expect(findWallViolations(edges, srcDir)).toHaveLength(4)
  })

  it('allows commerce to import itself and the shared id types', () => {
    const file = path.join(srcDir, 'domain/commerce/x.ts')
    const edges: ImportEdge[] = [
      { file, specifier: './money.ts' },
      { file, specifier: '../shared/ids.ts' },
      { file, specifier: '@/domain/shared/ids' },
    ]
    expect(findWallViolations(edges, srcDir)).toEqual([])
  })

  it('detects shipped code importing src/dev', () => {
    const edges: ImportEdge[] = [
      { file: path.join(srcDir, 'app/page.tsx'), specifier: '@/dev/mock-payment-provider' },
      {
        file: path.join(srcDir, 'domain/shared/x.ts'),
        specifier: '../../dev/mock-payment-provider.ts',
      },
    ]
    expect(findWallViolations(edges, srcDir)).toHaveLength(2)
  })

  it('lets src/dev import commerce (it exists to exercise the boundary)', () => {
    const edges: ImportEdge[] = [
      {
        file: path.join(srcDir, 'dev/mock.ts'),
        specifier: '../domain/commerce/payment-provider.ts',
      },
    ]
    expect(findWallViolations(edges, srcDir)).toEqual([])
  })
})
