import { validateBytes } from 'gltf-validator'
import type { ValidationRequest, ValidationResponse } from './validationProtocol'

const send = (value: ValidationResponse) => self.postMessage(value)
const reads = new Map<number, (bytes?: ArrayBuffer) => void>()
let nextRead = 0

self.addEventListener('message', async ({ data }: MessageEvent<ValidationRequest>) => {
  if (data.type === 'resource') {
    const finish = reads.get(data.id)
    reads.delete(data.id)
    finish?.(data.bytes)
    return
  }
  try {
    const report = await validateBytes(new Uint8Array(data.bytes), {
      format: data.format,
      writeTimestamp: false,
      maxIssues: 200,
      externalResourceFunction: (uri) =>
        new Promise((resolve, reject) => {
          const id = nextRead++
          reads.set(id, (bytes) => {
            if (bytes) resolve(new Uint8Array(bytes))
            else reject(new Error('Missing or unapproved companion resource'))
          })
          send({ type: 'read', uri, id })
        }),
    })
    send({
      type: 'done',
      report: { validatorVersion: report.validatorVersion, issues: report.issues },
    })
  } catch {
    send({ type: 'error' })
  }
})
