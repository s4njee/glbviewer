// Vendors the Draco decoder shipped inside the pinned three.js package into
// public/draco/ so the app serves the decoder from its own origin (plan
// decision D4) instead of loading it from gstatic.com.
//
// The decoder version is implicitly locked to the three version in
// package.json — upgrading three means upgrading this copy.

import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = join(here, '..', 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco')
const target = join(here, '..', 'public', 'draco')

function copyDir(from, to) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from)) {
    if (entry === 'README.md') continue
    const src = join(from, entry)
    const dst = join(to, entry)
    if (statSync(src).isDirectory()) {
      copyDir(src, dst)
    } else {
      copyFileSync(src, dst)
    }
  }
}

copyDir(source, target)
console.log(`Draco decoder vendored from three@0.184.0 into public/draco/`)

// Keep the same KTX2 worker API as three.js, but with a transcoder that does
// not require JavaScript eval under the packaged app's content policy.
const basisSource = join(here, '..', 'vendor', 'basis')
const basisTarget = join(here, '..', 'public', 'basis')
copyDir(basisSource, basisTarget)
console.log('Local KTX2 transcoder copied into public/basis/')
