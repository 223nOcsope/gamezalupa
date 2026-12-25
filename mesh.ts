import * as T from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"

import type { Hero } from "../shared/config/classes"
const geos = new Map<string, T.BufferGeometry>()
const materials = new Map<string, T.Material>()
const standard = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const unlit = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
export function shape(
  parent: T.Object3D,
  type: string,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  lit = true,
  rz = 0,
  ry = 0,
) {
  const key = color + lit
  let mat = materials.get(key)
  if (!mat) {
    mat = lit
      ? new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.76 })
      : new T.MeshBasicMaterial({ color })
    materials.set(key, mat)
  }
  let geo = geos.get(type)
  if (!geo) {
    geo =
      type === "box"
        ? new T.BoxGeometry()
        : type === "stone"
          ? new T.IcosahedronGeometry(0.5)
          : type === "rock"
            ? new T.DodecahedronGeometry(0.5)
            : type === "gem"
              ? new T.OctahedronGeometry(0.5)
              : type === "cone"
                ? new T.ConeGeometry(0.5, 1, 7)
                : new T.CylinderGeometry(0.5, 0.5, 1, +type || 8)
    geos.set(type, geo)
  }
  const mesh = new T.Mesh(geo, mat)
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  mesh.rotation.set(0, ry, rz)
  parent.add(mesh)
  return mesh
}
// Bake static parts into at most two draws. Shared primitive buffers stay in the cache.
export function bake(group: T.Group) {
  const batches: T.Mesh[][] = [[], []]
  group.updateMatrixWorld(true)
  const inv = group.matrixWorld.clone().invert()
  group.traverse((o) => {
    if (o instanceof T.Mesh) batches[o.material.isMeshBasicMaterial ? 1 : 0].push(o)
  })
  group.clear()
  const v = new T.Vector3(),
    matrix = new T.Matrix4(),
    normal = new T.Matrix3()
  batches.forEach((list, i) => {
    if (!list.length) return
    // Allocate contiguous buffers once per batch. Do not clone each primitive.
    let count = 0,
      indices = 0
    for (const { geometry: g } of list) {
      count += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
    }
    const coords = new Float32Array(count * 3),
      norms = new Float32Array(count * 3),
      colors = new Float32Array(count * 3)
    const order = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let vertex = 0,
      idx = 0
    for (const m of list) {
      const { attributes: attrs, index } = m.geometry
      matrix.multiplyMatrices(inv, m.matrixWorld)
      normal.getNormalMatrix(matrix)
      const color = (m.material as T.MeshBasicMaterial).color
      for (let j = 0; j < (index?.count ?? attrs.position.count); j++)
        order[idx++] = vertex + (index ? index.getX(j) : j)
      for (let j = 0; j < attrs.position.count; j++, vertex++) {
        v.fromBufferAttribute(attrs.position, j)
          .applyMatrix4(matrix)
          .toArray(coords, vertex * 3)
        v.fromBufferAttribute(attrs.normal, j)
          .applyNormalMatrix(normal)
          .toArray(norms, vertex * 3)
        color.toArray(colors, vertex * 3)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(order, 1))
    geo.setAttribute("position", new T.BufferAttribute(coords, 3))
    geo.setAttribute("normal", new T.BufferAttribute(norms, 3))
    geo.setAttribute("color", new T.BufferAttribute(colors, 3))
    geo.userData.baked = true
    group.add(new T.Mesh(geo, i ? unlit : standard))
  })
  return group
}
export function disposeBaked(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh && o.geometry.userData.baked) o.geometry.dispose()
  })
}
function gradient() {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const v = c.getContext("2d")!,
    f = v.createRadialGradient(32, 32, 1, 32, 32, 32)
  f.addColorStop(0, "#fff")
  f.addColorStop(0.21, "#ffffffaa")
  f.addColorStop(0.56, "#ffffff47")
  f.addColorStop(1, "#ffffff00")
  v.fillStyle = f
  v.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
const soft = gradient(),
  plane = new T.PlaneGeometry()
const shadows = new Map<number, T.MeshBasicMaterial>()
export function shadow(o: T.Object3D, x: number, z: number, w: number, d: number, opacity = 0.85, y = 0.022) {
  if (!shadows.has(opacity))
    shadows.set(
      opacity,
      new T.MeshBasicMaterial({ map: soft, color: 0x030916, transparent: true, opacity, depthWrite: false }),
    )
  const m = new T.Mesh(plane, shadows.get(opacity))
  m.position.set(x, y, z)
  m.rotation.x = -Math.PI / 2
  m.scale.set(w, d, 1)
  o.add(m)
  return m
}
const halos = new Map<string, T.SpriteMaterial>()
export function glow(parent: T.Object3D, color: string, x: number, y: number, z: number, size: number) {
  if (!halos.has(color))
    halos.set(
      color,
      new T.SpriteMaterial({
        map: soft,
        color,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
  const sprite = new T.Sprite(halos.get(color))
  sprite.scale.setScalar(size)
  sprite.position.set(x, y, z)
  parent.add(sprite)
  return sprite
}
const loader = new GLTFLoader()
const files: Record<Hero, string> = {
  knight: "/models/knight.glb",
  mage: "/models/mage.glb",
  archer: "/models/archer.glb",
  necro: "/models/necro.glb",
}
const models = new Map<string, Promise<T.Group>>()
export function loadHero(hero: Hero) {
  if (!models.has(hero))
    models.set(
      hero,
      loader.loadAsync(files[hero]).then((gltf) => {
        const group = gltf.scene
        group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.material.side = T.DoubleSide
            o.material.roughness = 0.53
            o.material.metalness = 0.13
          }
        })
        if (hero === "knight") {
          const face = group.getObjectByName("Head")!
          for (const s of [-1, 1]) glow(face, "#1ccfff", 0.178 * s, 0.409, 0.61, 0.27)
        }
        return group
      }),
    )
  return models.get(hero)!
}
const fastMaterials = new Map<T.Material, T.Material>()
export function battleModel(asset: T.Group) {
  const model = asset.clone()
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mat = o.material
    if (!fastMaterials.has(mat))
      fastMaterials.set(
        mat,
        new T.MeshLambertMaterial({
          color: mat.color,
          map: mat.map,
          vertexColors: mat.vertexColors,
          side: mat.side,
        }),
      )
    o.material = fastMaterials.get(mat)!
  })
  return model
}
export function animate(model: T.Object3D, t: number, walk: number, swing = 0) {
  const bob = Math.sin(t * 2.7),
    stride = Math.sin(t * 14) * walk
  for (const part of model.children) {
    if (part.name === "Head") part.rotation.y = bob * 0.073
    if (part.name === "Cape") part.rotation.z = 0.074 * Math.sin(t * 2.2)
    if (part.name === "ArmL") part.rotation.x = 0.044 * bob + stride * 0.39 - Math.sin(swing * Math.PI) * 1.25
    if (part.name === "ArmR") part.rotation.x = -stride * 0.43 - bob * 0.045
    if (part.name === "LegL") part.rotation.x = -stride * 0.53
    if (part.name === "LegR") part.rotation.x = stride * 0.53
  }
  model.position.y = 0.018 * bob + 0.075 * Math.abs(stride)
}
export function sun(o: T.Object3D, color: number, intensity: number, x: number, y: number, z: number) {
  const l = new T.DirectionalLight(color, intensity)
  l.position.set(x, y, z)
  o.add(l)
  return l
}
