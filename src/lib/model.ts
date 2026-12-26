import * as THREE from 'three'

/**
 * Builds three.js objects from the pack's Minecraft item models, and the scene
 * they are shown in. scripts/render-thumbs.mjs runs this file through Node's
 * type stripping, so it may only import three.
 */

type Vec3 = [number, number, number]

interface TextureInfo {
  src: string
  /** Emissive map: the pack's `_e` texture. */
  glow?: string
  frames?: number
  /** Game ticks (1/20 s) per animation frame. */
  ticks?: number
}

interface Face {
  uv: [number, number, number, number]
  t: string
  r?: number
}

interface Cuboid {
  from: Vec3
  to: Vec3
  rotation?: { angle: number; axis: 'x' | 'y' | 'z'; origin: Vec3 }
  faces: Record<string, Face>
}

interface ModelFile {
  textures: Record<string, TextureInfo>
  elements: Cuboid[]
  /** The pose in an inventory slot, in degrees. */
  gui: Vec3
}

export interface WeaponModel {
  /** Centred on the origin, blade up, with a radius of about 1. */
  object: THREE.Object3D
  animate(seconds: number): void
  dispose(): void
}

/**
 * Each side's normal, then its corners seen from outside: top left, top right,
 * bottom left, bottom right. A corner's digits pick x, y and z from the
 * cuboid's `from` (0) or `to` (1).
 */
const SIDES: Record<string, { normal: Vec3; corners: string[] }> = {
  north: { normal: [0, 0, -1], corners: ['110', '010', '100', '000'] },
  south: { normal: [0, 0, 1], corners: ['011', '111', '001', '101'] },
  east: { normal: [1, 0, 0], corners: ['111', '110', '101', '100'] },
  west: { normal: [-1, 0, 0], corners: ['010', '011', '000', '001'] },
  up: { normal: [0, 1, 0], corners: ['010', '110', '011', '111'] },
  down: { normal: [0, -1, 0], corners: ['001', '101', '000', '100'] },
}

const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
}

/** One geometry for all faces that use the same texture. */
function geometryFor(texture: string, cuboids: Cuboid[]) {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const v = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const origin = new THREE.Vector3()

  for (const { from, to, rotation, faces } of cuboids) {
    turn.identity()
    origin.set(0, 0, 0)
    if (rotation) {
      const radians = THREE.MathUtils.degToRad(rotation.angle)
      turn.setFromAxisAngle(AXES[rotation.axis], radians)
      origin.fromArray(rotation.origin)
    }

    for (const [name, face] of Object.entries(faces)) {
      if (face.t !== texture) continue
      const side = SIDES[name]
      const first = positions.length / 3

      for (const corner of side.corners) {
        const [x, y, z] = [0, 1, 2].map(
          (i) => (corner[i] === '1' ? to : from)[i],
        )
        v.set(x, y, z).sub(origin).applyQuaternion(turn).add(origin)
        positions.push(v.x, v.y, v.z)
        v.fromArray(side.normal).applyQuaternion(turn)
        normals.push(v.x, v.y, v.z)
      }

      const [left, top, right, bottom] = face.uv
      let uv = [
        [left, top],
        [right, top],
        [left, bottom],
        [right, bottom],
      ]
      // Face rotation turns the texture clockwise in quarter turns.
      for (let quarter = (face.r ?? 0) / 90; quarter > 0; quarter--) {
        uv = [uv[2], uv[0], uv[3], uv[1]]
      }
      for (const [s, t] of uv) uvs.push(s / 16, 1 - t / 16)

      indices.push(first, first + 2, first + 1)
      indices.push(first + 1, first + 2, first + 3)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  )
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

/** Animated textures stack their frames vertically, first frame on top. */
function showFrame(texture: THREE.Texture, frame: number, frames: number) {
  texture.repeat.y = 1 / frames
  texture.offset.y = 1 - (frame + 1) / frames
}

async function loadTexture(name: string, frames: number) {
  const texture = await new THREE.TextureLoader().loadAsync(
    `/pack/textures/${name}.png`,
  )
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapT = THREE.RepeatWrapping
  showFrame(texture, 0, frames)
  return texture
}

function materialFor(map: THREE.Texture, glow: THREE.Texture | null) {
  const material = new THREE.MeshLambertMaterial({
    map,
    transparent: true,
    alphaTest: 0.05,
    emissive: glow ? 0xffffff : 0x000000,
    emissiveMap: glow,
    emissiveIntensity: 0.75,
  })
  // Glow textures are white where they are transparent, and three.js ignores
  // their alpha. Without this, whole handles light up white.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#ifdef USE_EMISSIVEMAP
        vec4 glow = texture2D( emissiveMap, vEmissiveMapUv );
        totalEmissiveRadiance *= glow.rgb * glow.a;
      #endif`,
    )
  }
  return material
}

/**
 * Most weapons are modelled upright and leaned 45 degrees by their inventory
 * pose. The others lie at odd angles: apply their pose, then undo the lean.
 */
function upright([x, y, z]: Vec3) {
  const pose = new THREE.Quaternion()
  if (x === 0 && y === 0 && Math.abs(z + 45) < 7) return pose
  const rad = THREE.MathUtils.degToRad
  pose.setFromEuler(new THREE.Euler(rad(x), rad(y), rad(z)))
  return pose.premultiply(
    new THREE.Quaternion().setFromAxisAngle(AXES.z, Math.PI / 4),
  )
}

/** Centres the model and scales it to its bulk, ignoring stray particles. */
function fit(body: THREE.Group) {
  body.updateMatrixWorld(true)
  const points = body.children.flatMap((child) => {
    const position = (child as THREE.Mesh).geometry.getAttribute('position')
    return Array.from({ length: position.count }, (_, i) =>
      new THREE.Vector3()
        .fromBufferAttribute(position, i)
        .applyMatrix4(child.matrixWorld),
    )
  })
  const centre = new THREE.Box3()
    .setFromPoints(points)
    .getCenter(new THREE.Vector3())
  const distances = points.map((p) => p.distanceTo(centre))
  distances.sort((a, b) => a - b)
  const radius = distances[Math.floor((distances.length - 1) * 0.99)]

  body.position.sub(centre)
  const object = new THREE.Group()
  object.add(body)
  object.scale.setScalar(1 / radius)
  return object
}

export async function loadWeapon(id: string): Promise<WeaponModel> {
  const response = await fetch(`/pack/models/${id}.json`)
  if (!response.ok) throw new Error(`Model ${id}: HTTP ${response.status}`)
  const file = (await response.json()) as ModelFile

  const parts = await Promise.all(
    Object.entries(file.textures).map(async ([key, info]) => {
      const frames = info.frames ?? 1
      const [map, glow] = await Promise.all([
        loadTexture(info.src, frames),
        info.glow ? loadTexture(info.glow, frames) : null,
      ])
      const mesh = new THREE.Mesh(
        geometryFor(key, file.elements),
        materialFor(map, glow),
      )
      const maps = glow ? [map, glow] : [map]
      return { mesh, maps, frames, ticks: info.ticks ?? 1 }
    }),
  )

  const body = new THREE.Group()
  body.add(...parts.map((part) => part.mesh))
  body.quaternion.copy(upright(file.gui))

  return {
    object: fit(body),
    animate(seconds) {
      for (const { maps, frames, ticks } of parts) {
        if (frames === 1) continue
        const frame = Math.floor((seconds * 20) / ticks) % frames
        for (const map of maps) showFrame(map, frame, frames)
      }
    },
    dispose() {
      for (const { mesh, maps } of parts) {
        mesh.geometry.dispose()
        mesh.material.dispose()
        for (const map of maps) map.dispose()
      }
    },
  }
}

/** The renderer, lights and camera, shared by the site and the thumbnails. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  })

  const scene = new THREE.Scene()
  const front = new THREE.DirectionalLight(0xffffff, 2.2)
  front.position.set(-2, 3, 5)
  const rim = new THREE.DirectionalLight(0xffb066, 1.1)
  rim.position.set(4, -1, -3)
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x59506b, 2.1), front, rim)

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50)

  // Weapons lean to the upper left like items in a slot, and spin around their
  // own length, so they never turn edge-on into a thin line for long.
  const lean = new THREE.Group()
  lean.rotation.z = Math.PI / 4
  const spin = new THREE.Group()
  spin.rotation.y = -0.45
  lean.add(spin)
  scene.add(lean)

  return { renderer, scene, camera, spin }
}
