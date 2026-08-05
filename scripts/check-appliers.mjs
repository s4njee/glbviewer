// Verifies plan decision D7: no three.js property assignment happens outside
// the six appliers and the construction/install code. The UI and state layers
// must never touch three.js objects; the boundary lint rule already blocks
// `three` imports there. This grep scans src/ui and src/state for the property
// mutation patterns that would indicate an applier bypass.
//
// src/viewer is deliberately excluded here — the boundary lint rule
// (Story 0.8) already restricts three to src/viewer, and within src/viewer the
// appliers are the sanctioned mutation surface.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = join(here, '..')

// Patterns that indicate mutating a three.js scene object directly.
const PATTERNS = [
  /\.(position|scale|rotation|quaternion|color|intensity|visible|material|background|environment)\s*(\[|\.|=)/,
  /\.shadow\.(mapSize|radius|bias|camera)/,
  /\.toneMapping\s*=/,
]

function walk(dir) {
  let out = []
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) out = out.concat(walk(p))
    else if (p.endsWith('.ts') || p.endsWith('.tsx')) out.push(p)
  }
  return out
}

let failures = 0
for (const dir of ['src/ui', 'src/state']) {
  for (const file of walk(join(root, dir))) {
    if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue
    const src = readFileSync(file, 'utf8')
    const lines = src.split('\n')
    lines.forEach((line, i) => {
      for (const re of PATTERNS) {
        if (re.test(line)) {
          console.error(
            `${file}:${i + 1}: possible three.js mutation outside an applier: ${line.trim()}`,
          )
          failures += 1
        }
      }
    })
  }
}

if (failures > 0) {
  console.error(`\nD7 violation: ${failures} three.js mutation(s) found in src/ui or src/state.`)
  process.exit(1)
}
console.log('appliers: no three.js mutations in src/ui or src/state')
