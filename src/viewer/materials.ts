import * as THREE from 'three'

type LegacyMaterial = THREE.MeshPhongMaterial & THREE.MeshLambertMaterial

function isLegacy(material: THREE.Material): boolean {
  const m = material as THREE.Material & {
    isMeshPhongMaterial?: boolean
    isMeshLambertMaterial?: boolean
  }
  return Boolean(m.isMeshPhongMaterial || m.isMeshLambertMaterial)
}

/**
 * Phong shininess → standard roughness. The usual approximate inverse of the
 * Blinn-Phong exponent; exact conversion does not exist, and this lands close
 * enough that a converted model reads the same under the same rig.
 */
function shininessToRoughness(shininess: number | undefined): number {
  if (shininess == null || !(shininess > 0)) return 1
  return THREE.MathUtils.clamp(Math.sqrt(2 / (shininess + 2)), 0, 1)
}

function toStandard(source: THREE.Material): THREE.MeshStandardMaterial {
  const legacy = source as LegacyMaterial
  const std = new THREE.MeshStandardMaterial({
    name: legacy.name,
    color: legacy.color?.clone() ?? new THREE.Color(0xffffff),
    map: legacy.map ?? null,
    normalMap: legacy.normalMap ?? null,
    bumpMap: legacy.bumpMap ?? null,
    aoMap: legacy.aoMap ?? null,
    alphaMap: legacy.alphaMap ?? null,
    emissive: legacy.emissive?.clone() ?? new THREE.Color(0x000000),
    emissiveMap: legacy.emissiveMap ?? null,
    roughness: shininessToRoughness((source as THREE.MeshPhongMaterial).shininess),
    // Neither source model carries a metalness channel; dielectric is the safe
    // default, and the inspector's metal slider offsets from here.
    metalness: 0,
    transparent: legacy.transparent,
    opacity: legacy.opacity,
    alphaTest: legacy.alphaTest,
    side: legacy.side,
    flatShading: legacy.flatShading,
    vertexColors: legacy.vertexColors,
    depthWrite: legacy.depthWrite,
    wireframe: legacy.wireframe,
  })
  if (legacy.normalScale) std.normalScale.copy(legacy.normalScale)
  return std
}

/**
 * Rewrites Phong/Lambert materials to `MeshStandardMaterial` in place.
 *
 * OBJ and FBX author for the legacy lighting model, but the whole inspector —
 * the metal/rough sliders and every material override — reads and writes PBR
 * standard fields. Without this pass those controls silently do nothing on a
 * non-glTF model, which reads as a broken panel rather than a format limit.
 *
 * Shared materials convert once; each replaced original is disposed exactly
 * once, after every mesh referencing it has been repointed.
 */
export function toStandardMaterials(root: THREE.Object3D): void {
  const converted = new Map<THREE.Material, THREE.MeshStandardMaterial>()

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    const convert = (material: THREE.Material): THREE.Material => {
      if (!isLegacy(material)) return material
      let std = converted.get(material)
      if (!std) {
        std = toStandard(material)
        converted.set(material, std)
      }
      return std
    }
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(convert)
      : convert(mesh.material)
  })

  for (const original of converted.keys()) original.dispose()
}
