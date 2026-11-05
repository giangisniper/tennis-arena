/**
 * Lets Node-run scripts import viewer code that uses the "@/..." path alias (tsconfig paths).
 * Usage: node --import ./scripts/alias-register.mjs scripts/layout/sightlines.ts
 * No dependency: it uses Node's built-in module hooks.
 */
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const src = path.resolve(import.meta.dirname, '..', 'src')

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = path.join(src, specifier.slice(2))
      for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), base]) {
        if (existsSync(candidate) && !candidate.endsWith(path.sep)) {
          return nextResolve(pathToFileURL(candidate).href, context)
        }
      }
    }
    // Extensionless relative imports inside src (the viewer code), resolved to .ts/.tsx/index.ts.
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith(pathToFileURL(src).href) &&
      !path.extname(specifier)
    ) {
      const base = path.resolve(path.dirname(new URL(context.parentURL).pathname), specifier)
      for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
      }
    }
    return nextResolve(specifier, context)
  },
})
