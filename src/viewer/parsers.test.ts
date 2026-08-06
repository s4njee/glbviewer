import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFbxParser, createObjParser, createStlParser } from './parsers'
import type { ModelParseResult, ModelParser } from './loader'

/** Runs a parser over a text payload and returns its result (or throws). */
function parse(parser: ModelParser, text: string): ModelParseResult {
  const buffer = new TextEncoder().encode(text).buffer as ArrayBuffer
  let result: ModelParseResult | null = null
  let failure: unknown = null
  parser.parse(
    buffer,
    (r) => {
      result = r
    },
    (e) => {
      failure = e
    },
  )
  if (failure) throw failure
  return result!
}

function meshesOf(scene: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = []
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh)
  })
  return out
}

const OBJ_SOURCE = `# a single quad
v -1 0 -1
v 1 0 -1
v 1 0 1
v -1 0 1
f 1 2 3
f 1 3 4
`

const STL_SOURCE = `solid tri
facet normal 0 1 0
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 0 1
endloop
endfacet
endsolid tri
`

// Minimal ASCII FBX 7.3: one pyramid with a phong material, which is the
// legacy-material case the standard-material conversion exists for.
const FBX_SOURCE = `; FBX 7.3.0 project file
FBXHeaderExtension:  {
\tFBXHeaderVersion: 1003
\tFBXVersion: 7300
}
Objects:  {
\tGeometry: 1000, "Geometry::Pyramid", "Mesh" {
\t\tVertices: *15 {
\t\t\ta: -1,0,-1,1,0,-1,1,0,1,-1,0,1,0,1.6,0
\t\t}
\t\tPolygonVertexIndex: *16 {
\t\t\ta: 0,1,4,-1,1,2,4,-2,2,3,4,-3,3,0,4,-4
\t\t}
\t\tGeometryVersion: 124
\t}
\tModel: 2000, "Model::Pyramid", "Mesh" {
\t\tVersion: 232
\t\tShading: Y
\t}
\tMaterial: 3000, "Material::Stone", "" {
\t\tVersion: 102
\t\tShadingModel: "phong"
\t\tMultiLayer: 0
\t\tProperties70:  {
\t\t\tP: "DiffuseColor", "Color", "", "A",0.8,0.55,0.35
\t\t\tP: "ShininessExponent", "Number", "", "A",24
\t\t}
\t}
}
Connections:  {
\tC: "OO",1000,2000
\tC: "OO",3000,2000
\tC: "OO",2000,0
}
`

describe('OBJ parser', () => {
  it('parses geometry and reports no clips', async () => {
    const result = parse(await createObjParser(), OBJ_SOURCE)
    const meshes = meshesOf(result.scene)
    expect(meshes).toHaveLength(1)
    expect(meshes[0]!.geometry.getAttribute('position').count).toBe(6)
    expect(result.animations).toEqual([])
  })

  it('hands back a standard material the inspector can drive', async () => {
    const result = parse(await createObjParser(), OBJ_SOURCE)
    const material = meshesOf(result.scene)[0]!.material as THREE.MeshStandardMaterial
    expect(material.isMeshStandardMaterial).toBe(true)
    expect(material.metalness).toBe(0)
  })
})

describe('STL parser', () => {
  it('wraps the bare geometry in a mesh with normals and a material', async () => {
    const result = parse(await createStlParser(), STL_SOURCE)
    const meshes = meshesOf(result.scene)
    expect(meshes).toHaveLength(1)
    expect(meshes[0]!.geometry.getAttribute('normal')).toBeDefined()
    expect((meshes[0]!.material as THREE.MeshStandardMaterial).isMeshStandardMaterial).toBe(true)
  })
})

describe('FBX parser', () => {
  it('converts the file’s phong materials to standard ones', async () => {
    const result = parse(await createFbxParser(), FBX_SOURCE)
    const meshes = meshesOf(result.scene)
    expect(meshes).toHaveLength(1)
    expect(meshes[0]!.name).toBe('Pyramid')
    const material = meshes[0]!.material as THREE.MeshStandardMaterial
    // FBXLoader itself produces a MeshPhongMaterial here.
    expect(material.isMeshStandardMaterial).toBe(true)
    expect(material.roughness).toBeGreaterThan(0)
    expect(material.roughness).toBeLessThan(1)
  })
})

describe('parser error handling', () => {
  it('routes a malformed file to onError instead of throwing', async () => {
    const parser = await createFbxParser()
    let failure: unknown = null
    parser.parse(
      new TextEncoder().encode('not an fbx at all').buffer as ArrayBuffer,
      () => {},
      (e) => {
        failure = e
      },
    )
    expect(failure).not.toBeNull()
  })
})
