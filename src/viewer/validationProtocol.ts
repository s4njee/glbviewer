export interface ValidatorIssue {
  code: string
  message: string
  severity: 0 | 1 | 2 | 3
  pointer?: string
  offset?: number
}

export interface ValidatorReport {
  validatorVersion: string
  issues: {
    numErrors: number
    numWarnings: number
    numInfos: number
    numHints: number
    truncated?: boolean
    messages: ValidatorIssue[]
  }
}

export type ValidationRequest =
  | { type: 'start'; bytes: ArrayBuffer; format: 'gltf' | 'glb' }
  | { type: 'resource'; id: number; bytes?: ArrayBuffer }

export type ValidationResponse =
  | { type: 'read'; uri: string; id: number }
  | { type: 'done'; report: ValidatorReport }
  | { type: 'error' }
