// Original, generated assets. The smoke suite needs no downloads or demo-model license.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { Buffer } from 'node:buffer'

const uint = (value, width = 4) => {
  const bytes = Buffer.alloc(width)
  bytes.writeUIntLE(value, 0, width)
  return bytes
}
const float = (values) => {
  const bytes = Buffer.alloc(values.length * 4)
  values.forEach((value, index) => bytes.writeFloatLE(value, index * 4))
  return bytes
}

function chunk(name, data) {
  const payload = Buffer.concat([Buffer.from(name), data])
  let crc = 0xffffffff
  for (const byte of payload) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  const lengths = Buffer.alloc(8)
  lengths.writeUInt32BE(data.length)
  lengths.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 4)
  return Buffer.concat([lengths.subarray(0, 4), payload, lengths.subarray(4)])
}

function testTexture(size = 2, variant = 0) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  const colors = [
    [245, 35, 35],
    [30, 210, 60],
    [30, 55, 245],
    [240, 180, 30],
  ]
  const stride = 1 + size * 3
  const pixels = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    const line = y * stride + 1
    const top = y < size / 2 ? 0 : 2
    for (let x = 0; x < size; x++) {
      const color = colors[(top + (x < size / 2 ? 0 : 1) + variant) % colors.length]
      pixels[line + x * 3] = color[0]
      pixels[line + x * 3 + 1] = color[1]
      pixels[line + x * 3 + 2] = color[2]
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Deterministic synthetic scene with repeated detailed meshes and unique large maps. */
export async function writeGraphicsFixtures(root) {
  const presets = [
    { label: 'representative', divisions: 64, tiles: 4, maps: 2, resolution: 2048 },
    { label: 'stress', divisions: 128, tiles: 6, maps: 4, resolution: 4096 },
  ]
  const results = []
  for (const { label, divisions, tiles, maps, resolution } of presets) {
    const stride = divisions + 1
    const vertices = stride ** 2
    const faces = 2 * divisions ** 2
    const positions = Buffer.alloc(vertices * 12)
    const uv = Buffer.alloc(vertices * 8)
    const triangles = Buffer.alloc(faces * 3 * 2)
    for (let row = 0; row < stride; row++) {
      for (let col = 0; col < stride; col++) {
        const i = row * stride + col
        const u = col / divisions
        const v = row / divisions
        positions.writeFloatLE(u, i * 12)
        positions.writeFloatLE(v, i * 12 + 4)
        positions.writeFloatLE(
          Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI * 2) * 0.085,
          i * 12 + 8,
        )
        uv.writeFloatLE(u, i * 8)
        uv.writeFloatLE(1 - v, i * 8 + 4)
        if (col === divisions || row === divisions) continue
        const first = (row * divisions + col) * 12
        for (const [offset, index] of [
          i,
          i + 1,
          i + stride,
          i + 1,
          i + stride + 1,
          i + stride,
        ].entries()) {
          triangles.writeUInt16LE(index, first + offset * 2)
        }
      }
    }
    const geometry = [positions, uv, triangles]
    const pictures = Array.from({ length: maps }, (_, i) => testTexture(resolution, i))
    const chunks = [...geometry, ...pictures]
    let byteLength = 0
    const bufferViews = chunks.map((bytes) => {
      const view = { buffer: 0, byteOffset: byteLength, byteLength: bytes.length }
      byteLength += 4 * Math.ceil(bytes.length / 4)
      return view
    })
    const nodes = Array.from({ length: tiles ** 2 }, (_, i) => ({
      mesh: i % maps,
      translation: [i % tiles, Math.floor(i / tiles), 0],
      name: `${label} tile ${i + 1}`,
    }))
    const manifest = {
      asset: { version: '2.0', generator: 'GLB Viewer graphics fixture generator' },
      extensionsUsed: ['KHR_materials_unlit'],
      scene: 0,
      scenes: [{ nodes: nodes.map((_, i) => i) }],
      nodes,
      materials: pictures.map((_, index) => ({
        pbrMetallicRoughness: { baseColorTexture: { index } },
        extensions: { KHR_materials_unlit: {} },
      })),
      meshes: pictures.map((_, material) => ({
        primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material }],
      })),
      textures: pictures.map((_, source) => ({ source })),
      images: pictures.map((_, index) => ({ bufferView: index + 3, mimeType: 'image/png' })),
      buffers: [{ byteLength }],
      bufferViews,
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: vertices,
          type: 'VEC3',
          min: [0, 0, -0.085],
          max: [1, 1, 0.085],
        },
        { bufferView: 1, componentType: 5126, count: vertices, type: 'VEC2' },
        { bufferView: 2, componentType: 5123, count: faces * 3, type: 'SCALAR' },
      ],
    }
    const data = Buffer.alloc(byteLength)
    chunks.forEach((bytes, i) => bytes.copy(data, bufferViews[i].byteOffset))
    const asset = binaryGltf(manifest, data)
    const file = join(root, label + '.glb')
    await writeFile(file, asset)
    results.push({
      label,
      file,
      bytes: asset.length,
      triangles: faces * nodes.length,
      maps,
      resolution,
    })
  }
  return results
}

function binaryGltf(manifest, data) {
  const pad = (bytes, value = 0) =>
    Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, value)])
  const json = pad(Buffer.from(JSON.stringify(manifest)), 32)
  const bin = data === undefined ? [] : [uint(pad(data).length), Buffer.from('BIN\0'), pad(data)]
  return Buffer.concat([
    Buffer.from('glTF'),
    uint(2),
    uint(20 + json.length + bin.reduce((size, bytes) => size + bytes.length, 0)),
    uint(json.length),
    Buffer.from('JSON'),
    json,
    ...bin,
  ])
}

export async function writeSmokeFixtures(root) {
  const mesh = join(root, 'project', 'geometry')
  const images = join(root, 'project', 'textures')
  const models = join(root, 'project', 'models')
  await Promise.all([mesh, images, models].map((folder) => mkdir(folder, { recursive: true })))
  const shell = {
    asset: { version: '2.0', generator: 'GLB Viewer smoke fixture generator' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Fixture panel' }],
    materials: [
      {
        doubleSided: true,
        pbrMetallicRoughness: { baseColorTexture: { index: 0 } },
        extensions: { KHR_materials_unlit: {} },
      },
    ],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] },
    ],
    textures: [{ source: 0 }],
    images: [{ uri: '../textures/caf%C3%A9%20chip.png' }],
    buffers: [{ uri: '../geometry/panel.bin', byteLength: 148 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 48 },
      { buffer: 0, byteOffset: 48, byteLength: 32 },
      { buffer: 0, byteOffset: 80, byteLength: 12 },
      { buffer: 0, byteOffset: 92, byteLength: 8 },
      { buffer: 0, byteOffset: 100, byteLength: 24 },
      { buffer: 0, byteOffset: 124, byteLength: 24 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: 'VEC3',
        min: [-1, 0, 0],
        max: [1, 2, 0],
      },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR' },
      { bufferView: 3, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 4, componentType: 5126, count: 2, type: 'VEC3' },
      { bufferView: 5, componentType: 5126, count: 2, type: 'VEC3' },
    ],
    animations: ['Sweep', 'Lift'].map((name, index) => ({
      name,
      samplers: [{ input: 3, output: 4 + index }],
      channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
    })),
  }
  const geometry = Buffer.concat([
    float([-1, 0, 0, 1, 0, 0, 1, 2, 0, -1, 2, 0]),
    float([0, 1, 1, 1, 1, 0, 0, 0]),
    ...[0, 1, 2, 0, 2, 3].map((value) => uint(value, 2)),
    float([0, 1]),
    float([0, 0, 0, 0.2, 0, 0]),
    float([0, 0, 0, 0, 0.2, 0]),
  ])
  const png = testTexture()
  const embedded = {
    ...shell,
    buffers: [{ byteLength: geometry.length + png.length }],
    images: [{ bufferView: 6, mimeType: 'image/png' }],
    bufferViews: [
      ...shell.bufferViews,
      { buffer: 0, byteOffset: geometry.length, byteLength: png.length },
    ],
  }
  // A static, lit asset with a non-default authored transform for the handoff test.
  const look = structuredClone(embedded)
  delete look.animations
  delete look.extensionsUsed
  delete look.materials[0].extensions
  Object.assign(look.materials[0].pbrMetallicRoughness, {
    metallicFactor: 0.4,
    roughnessFactor: 0.55,
  })
  look.nodes[0].translation = [3, 2, -1]
  const files = {
    model: join(models, 'panel.gltf'),
    geometry: join(mesh, 'panel.bin'),
    texture: join(images, 'café chip.png'),
    embedded: join(root, 'embedded.glb'),
    externalGlb: join(models, 'external.glb'),
    handoff: join(root, 'handoff.glb'),
    remote: join(models, 'blocked.gltf'),
    requiredExtension: join(root, 'required-extension.glb'),
    malformed: join(root, 'broken.gltf'),
  }
  await Promise.all([
    writeFile(files.model, JSON.stringify(shell)),
    writeFile(files.geometry, geometry),
    writeFile(files.texture, png),
    writeFile(files.embedded, binaryGltf(embedded, Buffer.concat([geometry, png]))),
    writeFile(files.externalGlb, binaryGltf(shell)),
    writeFile(files.handoff, binaryGltf(look, Buffer.concat([geometry, png]))),
    writeFile(
      files.requiredExtension,
      binaryGltf(
        {
          ...embedded,
          extensionsRequired: ['VENDOR_viewer_unknown'],
          extensionsUsed: [...embedded.extensionsUsed, 'VENDOR_viewer_unknown'],
        },
        Buffer.concat([geometry, png]),
      ),
    ),
    writeFile(
      files.remote,
      JSON.stringify({ ...shell, images: [{ uri: 'https://example.invalid/blocked.png' }] }),
    ),
    writeFile(files.malformed, '{ broken glTF'),
  ])
  return files
}
