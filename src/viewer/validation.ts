import {
  companionPath,
  MAX_IMPORT_BYTES,
  ModelImportSizeError,
  type ModelSource,
} from './modelSource'
import type { ValidationRequest, ValidationResponse, ValidatorReport } from './validationProtocol'

export const validationFormat = (name: string): 'gltf' | 'glb' | undefined => {
  const extension = /\.(glb|gltf)$/i.exec(name)?.[1]?.toLowerCase()
  return extension === 'glb' || extension === 'gltf' ? extension : undefined
}

export const MAX_VALIDATION_BYTES = Math.min(128 * 1024 * 1024, MAX_IMPORT_BYTES)
const sizeError = () => new Error('Validation is limited to 128 MiB including companions')

export async function validateModel(
  source: ModelSource,
  signal: AbortSignal,
): Promise<ValidatorReport> {
  const format = validationFormat(source.name)
  if (!format) throw new Error('Select a glTF or GLB file to validate')
  if ((source.size ?? 0) > MAX_VALIDATION_BYTES) throw sizeError()
  let bytes: ArrayBuffer
  try {
    bytes = await source.arrayBuffer(MAX_VALIDATION_BYTES)
  } catch (error) {
    if (error instanceof ModelImportSizeError) throw sizeError()
    throw new Error('Could not read the model for validation')
  }
  signal.throwIfAborted()
  let remaining = MAX_VALIDATION_BYTES - bytes.byteLength
  if (remaining < 0) throw sizeError()
  const worker = new Worker(new URL('./validationWorker.ts', import.meta.url), { type: 'module' })
  return new Promise<ValidatorReport>((resolve, reject) => {
    const end = (report?: ValidatorReport, error?: unknown) => {
      worker.terminate()
      signal.removeEventListener('abort', abort)
      clearTimeout(timeout)
      if (report) resolve(report)
      else reject(error)
    }
    const abort = () => end(undefined, signal.reason)
    const timeout = setTimeout(() => end(undefined, new Error('Validation timed out')), 60_000)
    signal.addEventListener('abort', abort, { once: true })
    const send = (value: ValidationRequest) =>
      worker.postMessage(value, 'bytes' in value && value.bytes ? [value.bytes] : [])
    let pending = Promise.resolve()
    worker.onmessage = ({ data }: MessageEvent<ValidationResponse>) => {
      if (data.type === 'done') end(data.report)
      else if (data.type === 'error')
        end(undefined, new Error('Khronos Validator could not read this file as glTF'))
      else {
        pending = pending
          .then(async () => {
            signal.throwIfAborted()
            const files = await source.openResources?.(signal, false)
            const path = files ? companionPath(files.modelPath, data.uri) : null
            const blob = path ? await files?.read(path, signal, remaining) : null
            if (!blob) {
              send({ type: 'resource', id: data.id })
              return
            }
            if (blob.size > remaining) throw sizeError()
            remaining -= blob.size
            const buffer = await blob.arrayBuffer()
            if (!signal.aborted) send({ type: 'resource', id: data.id, bytes: buffer })
          })
          .catch((error: unknown) => {
            if (!signal.aborted) {
              if (
                error instanceof ModelImportSizeError ||
                (error instanceof Error && error.message.includes('128 MiB'))
              ) {
                end(undefined, sizeError())
              } else send({ type: 'resource', id: data.id })
            }
          })
      }
    }
    worker.onerror = () => end(undefined, new Error('Could not start the local validation worker'))
    send({ type: 'start', bytes, format })
  })
}
