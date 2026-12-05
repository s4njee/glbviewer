import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { assetBudget, estimateTexture } from './budget'
import { flattenSceneGraph } from './graph'
import { shareHealth } from './healthReport'

describe('asset budgets', () => {
  it('includes mip levels but does not shrink the number of array layers', () => {
    const texture = new THREE.DataArrayTexture(new Uint8Array(4 * 2 * 2 * 3), 2, 2, 3)
    texture.generateMipmaps = true
    expect(estimateTexture(texture)).toEqual({ bytes: (4 + 1) * 4 * 3, extent: 2 })
  })

  it('deduplicates shared geometry and textures and reports an actionable limit', () => {
    const treeRoot = new THREE.Group()
    const material = new THREE.MeshBasicMaterial({
      map: new THREE.Texture({ width: 2048, height: 16 }),
    })
    material.map!.generateMipmaps = false
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3))
    treeRoot.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material))
    const budget = assetBudget(flattenSceneGraph(treeRoot), () => [material], 1024)
    expect(budget.geometryBytes).toBe(48)
    expect(budget.estimatedTextureBytes).toBe(2048 * 16 * 4)
    expect(budget.issues).toEqual([
      expect.objectContaining({
        nodeId: 0,
        code: 'device-texture-limit',
        target: 'scene.children[0]',
      }),
    ])
  })

  it('removes potentially private text and retains only standardized anchors', () => {
    const report = shareHealth(
      {
        stats: { triangles: 1, vertices: 3, meshes: 1, materials: 1, textures: 0, fileSize: null },
        geometryBytes: 64,
        estimatedTextureBytes: 0,
        unknownTextureCount: 0,
        issues: [],
      },
      3,
      [{ code: 'blocked-resource', subject: 'private-url', message: 'private-message' }],
      {
        validatorVersion: '2.0.0',
        issues: {
          numErrors: 1,
          numWarnings: 0,
          numInfos: 0,
          numHints: 0,
          messages: [
            {
              code: 'EXAMPLE',
              message: 'private-file',
              pointer: '/nodes/3/extras/private-key',
              severity: 0,
            },
          ],
        },
      },
    )
    expect(report).not.toContain('private')
    expect(JSON.parse(report)).toMatchObject({
      previewSceneDrawCalls: 3,
      gltfValidation: { errors: 1, findings: [{ anchor: '/nodes/3' }] },
    })
  })
})
