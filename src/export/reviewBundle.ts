import { strToU8, zipSync } from '../viewer/bundledZip'
import type { Look } from '../state/look'
import type { Viewer } from '../viewer/Viewer'

export function reviewBundle(
  name: string,
  image: Uint8Array,
  look: Look,
  view: Viewer['reviewView'],
  capture: object,
): Uint8Array {
  const report = { format: 'glbviewer-review', version: 1, media: name, look, view, capture }
  return zipSync(
    {
      [name]: image,
      'review.json': Uint8Array.from(strToU8(JSON.stringify(report, null, 2) + '\n')),
    },
    { level: 0 },
  )
}
