import type { BudgetIssue } from './budget'
import type { ModelDiagnostic } from './modelSource'
import type { Stats } from './types'
import type { ValidatorReport } from './validationProtocol'

const safeAnchor =
  /^\/(?:accessors|animations|buffers|bufferViews|cameras|images|materials|meshes|nodes|samplers|scenes|skins|textures)\/\d+/

/** Whitelist report fields. Never serialize model names, URIs, or arbitrary message text. */
export function shareHealth(
  budget: {
    stats: Stats
    geometryBytes: number
    estimatedTextureBytes: number
    unknownTextureCount: number
    issues: BudgetIssue[]
  },
  calls: number | null,
  importIssues: readonly ModelDiagnostic[],
  validation: ValidatorReport | null,
): string {
  return (
    JSON.stringify(
      {
        schema: 'glb-viewer.asset-health',
        version: 1,
        asset: budget.stats,
        geometryBytes: budget.geometryBytes,
        estimatedTextureBytes: budget.estimatedTextureBytes,
        unknownTextureCount: budget.unknownTextureCount,
        previewSceneDrawCalls: calls,
        viewerIssues: [
          ...budget.issues.map(({ code, target }) => ({ code, target })),
          ...importIssues.map(({ code }) => ({ code })),
        ],
        gltfValidation: validation && {
          validatorVersion: validation.validatorVersion,
          errors: validation.issues.numErrors,
          warnings: validation.issues.numWarnings,
          messagesTruncated: !!validation.issues.truncated,
          findings: validation.issues.messages.map(({ code, severity, pointer, offset }) => ({
            code,
            severity,
            anchor: pointer?.match(safeAnchor)?.[0],
            offset,
          })),
        },
      },
      null,
      2,
    ) + '\n'
  )
}
