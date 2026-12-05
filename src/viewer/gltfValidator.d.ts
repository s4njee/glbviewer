declare module 'gltf-validator' {
  export function validateBytes(
    data: Uint8Array,
    options: {
      format: 'glb' | 'gltf'
      writeTimestamp: boolean
      maxIssues: number
      externalResourceFunction: (uri: string) => Promise<Uint8Array>
    },
  ): Promise<import('./validationProtocol').ValidatorReport>
}
