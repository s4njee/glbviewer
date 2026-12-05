// Original model used only for the README gallery. No imported art or textures.
import { Buffer } from 'node:buffer'
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

const surface = (name, color, metalness, roughness, emissive = 0) =>
  new THREE.MeshStandardMaterial({ name, color, roughness, metalness, emissive })

export async function makeShowcaseModel() {
  const scene = new THREE.Scene()
  const ceramic = surface('Porcelain alloy', 0xd5e4e9, 0.34, 0.29)
  const slate = surface('Graphite', 0x293443, 0.42, 0.38)
  const steel = surface('Machined titanium', 0x7e9ca9, 0.76, 0.28)
  const blue = surface('Glacier blue', 0x087a9b, 0.32, 0.28)
  const amber = surface('Safety orange', 0xff7638, 0.21, 0.38)
  const glass = surface('Sensor glass', 0x0e3655, 0.48, 0.12, 0x052544)
  const status = surface('Telemetry LEDs', 0x71eaff, 0.12, 0.25, 0x2489a4)

  const group = (parent, name, x = 0, y = 0, z = 0) => {
    const node = new THREE.Group()
    node.name = name
    node.position.set(x, y, z)
    parent.add(node)
    return node
  }
  const mesh = (parent, name, geometry, material, x = 0, y = 0, z = 0) => {
    const node = new THREE.Mesh(geometry, material)
    node.name = name
    node.position.set(x, y, z)
    parent.add(node)
    return node
  }
  const box = (parent, name, size, material, x, y, z) =>
    mesh(parent, name, new THREE.BoxGeometry(...size), material, x, y, z)
  const tube = (parent, name, radius, length, material, x, y, z) =>
    mesh(parent, name, new THREE.CylinderGeometry(radius, radius, length, 36), material, x, y, z)
  const flat = (parent, name, outline, thickness, bevel, material, x = 0, y = 0, z = 0) => {
    const profile = new THREE.Shape()
    outline.forEach(([u, v], i) => (i === 0 ? profile.moveTo(u, -v) : profile.lineTo(u, -v)))
    profile.closePath()
    const geometry = new THREE.ExtrudeGeometry(profile, {
      depth: thickness,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      steps: 1,
    }).rotateX(-Math.PI / 2)
    return mesh(parent, name, geometry, material, x, y, z)
  }

  const craft = group(scene, 'Asteria_Survey_Drone')
  const hull = group(craft, 'Airframe')
  const outline = [
    [-0.43, -0.95],
    [0.43, -0.95],
    [0.67, -0.42],
    [0.62, 0.48],
    [0.34, 1.11],
    [-0.34, 1.11],
    [-0.62, 0.48],
    [-0.67, -0.42],
  ]
  flat(hull, 'GraphiteChassis', outline, 0.21, 0.065, slate, 0, -0.22)
  flat(
    hull,
    'CeramicShell',
    outline.map(([x, z]) => [x * 0.94, z * 0.94]),
    0.15,
    0.075,
    ceramic,
    0,
    0.03,
  )
  flat(
    hull,
    'BlueSpine',
    [
      [-0.18, -0.78],
      [0.18, -0.78],
      [0.29, -0.27],
      [0.23, 0.21],
      [0.16, 0.66],
      [-0.16, 0.66],
      [-0.23, 0.21],
      [-0.29, -0.27],
    ],
    0.06,
    0.035,
    blue,
    0,
    0.207,
  )
  flat(
    hull,
    'Intake',
    [
      [-0.22, -0.63],
      [0.22, -0.63],
      [0.26, -0.38],
      [0.19, -0.22],
      [-0.19, -0.22],
      [-0.26, -0.38],
    ],
    0.03,
    0.022,
    slate,
    0,
    0.277,
  )
  for (let i = 0; i < 5; i++)
    box(hull, `CoolingFin_${i + 1}`, [0.37, 0.021, 0.021], steel, 0, 0.327, -0.57 + i * 0.056)
  flat(
    hull,
    'NoseCap',
    [
      [-0.25, 0.71],
      [0.25, 0.71],
      [0.17, 0.97],
      [-0.17, 0.97],
    ],
    0.024,
    0.022,
    amber,
    0,
    0.265,
  )
  for (const side of [-1, 1]) {
    const mark = side < 0 ? 'Port' : 'Starboard'
    for (let i = 0; i < 3; i++) {
      box(
        hull,
        `${mark}Marker_${i + 1}`,
        [0.069, 0.012, 0.12],
        i === 0 ? amber : steel,
        side * (0.35 + 0.08 * i),
        0.193,
        0.13,
      )
    }
    const wing = flat(
      craft,
      `${mark}Spar`,
      [
        [-0.73, -0.18],
        [0.55, -0.09],
        [0.55, 0.13],
        [-0.63, 0.34],
      ],
      0.12,
      0.055,
      slate,
      side * 1.02,
      -0.06,
      -0.13,
    )
    if (side < 0) wing.rotation.y = Math.PI
  }

  const rotors = []
  for (const [side, label] of [
    [-1, 'Port'],
    [1, 'Starboard'],
  ]) {
    const pod = group(craft, `${label}_Nacelle`, side * 1.28, 0.04, -0.15)
    rotors.push(pod)
    const frame = (name, radius, ring, material, y) => {
      const shape = new THREE.TorusGeometry(radius, ring, 14, 72).rotateX(-Math.PI / 2)
      return mesh(pod, name, shape, material, 0, y, 0)
    }
    frame('DuctShroud', 0.561, 0.102, ceramic, 0.084)
    frame('ThrustRing', 0.555, 0.069, slate, -0.073)
    frame('Liner', 0.481, 0.027, steel, 0.042)
    const fan = group(pod, `${label}_Impeller`, 0, -0.015, 0)
    tube(fan, 'Motor', 0.143, 0.123, amber, 0, 0.026, 0)
    tube(fan, 'Hub', 0.074, 0.08, steel, 0, 0.083, 0)
    for (let i = 0; i < 7; i++) {
      const blade = group(fan, `BladeMount_${i + 1}`)
      blade.rotation.y = (i * Math.PI * 2) / 7
      flat(
        blade,
        `Blade_${i + 1}`,
        [
          [0.11, -0.026],
          [0.28, -0.011],
          [0.45, 0.107],
          [0.41, 0.176],
          [0.22, 0.087],
          [0.11, 0.049],
        ],
        0.024,
        0.005,
        slate,
      )
    }
    for (let i = 0; i < 3; i++) {
      const mount = group(pod, `MarkerMount_${i + 1}`)
      mount.rotation.y = side * (1.24 + i * 0.29)
      box(mount, `SafetyStripe_${i + 1}`, [0.087, 0.053, 0.14], amber, 0, 0.163, 0.558)
    }
    box(pod, 'OpticalBeacon', [0.18, 0.045, 0.082], status, 0, 0.02, 0.638)
  }

  const sensor = group(craft, 'SensorGimbal', 0, -0.24, 0.96)
  const housing = mesh(sensor, 'GimbalShell', new THREE.SphereGeometry(0.26, 32, 20), slate)
  housing.scale.set(1, 0.82, 1)
  const bezel = tube(sensor, 'LensBezel', 0.157, 0.089, steel, 0, -0.014, 0.21)
  bezel.rotation.x = Math.PI / 2
  const lens = tube(sensor, 'SurveyLens', 0.106, 0.035, glass, 0, -0.014, 0.267)
  lens.rotation.x = Math.PI / 2
  for (const x of [-0.274, 0.274])
    box(craft, 'RangeFinder', [0.09, 0.085, 0.055], status, x, -0.007, 1.056)

  const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 100)
  camera.name = 'Studio_Perspective'
  camera.position.set(3.3, 3.32, 5.86)
  camera.lookAt(0.1, -0.04, 0.05)
  scene.add(camera)

  const times = [0, 0.7, 1.4, 2.1, 2.8, 3.5]
  const pitch = [0, -0.65, -0.32, 0.68, 0.34, 0]
  const tracks = [
    ...rotors.map(
      (node, i) =>
        new THREE.QuaternionKeyframeTrack(
          `${node.name}.quaternion`,
          times,
          pitch.flatMap((angle) =>
            new THREE.Quaternion()
              .setFromEuler(new THREE.Euler(angle, 0, i === 1 ? angle * 0.12 : -angle * 0.12))
              .toArray(),
          ),
        ),
    ),
    new THREE.VectorKeyframeTrack(
      `${craft.name}.position`,
      times,
      [0, 0, 0, 0, 0.24, 0, 0, 0.3, 0, 0, 0.42, 0, 0, 0.19, 0, 0, 0, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      `${sensor.name}.quaternion`,
      times,
      [0, 0.52, 0.88, -0.8, -0.38, 0].flatMap((yaw) =>
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, yaw, 0)).toArray(),
      ),
    ),
  ]
  const animation = new THREE.AnimationClip('Flight Check', 3.5, tracks)

  // The showcase uses uniform materials, so it does not need UV buffers.
  scene.traverse((node) => {
    if (node.isMesh) node.geometry.deleteAttribute('uv')
  })

  // GLTFExporter uses the browser FileReader to assemble a GLB. The model has
  // no texture images, so only a Blob-to-byte adapter is needed in Node.
  const savedReader = globalThis.FileReader
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      void blob.arrayBuffer().then((bytes) => {
        this.result = bytes
        this.onloadend?.()
      })
    }
  }
  try {
    return Buffer.from(
      await new GLTFExporter().parseAsync(scene, { binary: true, animations: [animation] }),
    )
  } finally {
    globalThis.FileReader = savedReader
  }
}
