import type { ModelParser, ModelParseResult } from '../viewer/loader'

/**
 * A controllable GLTF parser for tests: the test resolves or rejects the parse
 * explicitly, so the async pipeline can be driven deterministically (no GPU,
 * decision D12).
 */
export class FakeModelParser implements ModelParser {
  onParse: ((buffer: ArrayBuffer) => void) | null = null
  disposed = false
  resolveWith: ModelParseResult | null = null
  rejectWith: unknown = null

  parse(
    buffer: ArrayBuffer,
    onLoad: (result: ModelParseResult) => void,
    onError: (error: unknown) => void,
  ): void {
    this.onParse = (b) => {
      if (this.resolveWith) onLoad(this.resolveWith)
      else if (this.rejectWith !== null) onError(this.rejectWith)
      void b
    }
    // Simulate async: run on the next microtask.
    Promise.resolve().then(() => this.onParse?.(buffer))
  }

  dispose(): void {
    this.disposed = true
  }
}
