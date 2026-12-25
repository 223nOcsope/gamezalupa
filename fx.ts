import * as T from "three"
import { shape, glow } from "./mesh"
import { play } from "./sound"
import type { Bolt, FX, Warn } from "../shared/state"
const up = new T.Vector3(0, 1, 0)
const rings = new Map<string, T.RingGeometry>()
const materials = new Map<string, T.MeshBasicMaterial>()
export function ring(
  group: T.Object3D,
  r: number,
  width: number,
  color: string,
  opacity = 1,
  length = 6.283,
) {
  const id = width + "_" + length
  if (!rings.has(id))
    rings.set(id, new T.RingGeometry(1 - width, 1, 64, 1, -length * 0.5 - Math.PI / 2, length))
  const k = color + "_" + opacity
  if (!materials.has(k))
    materials.set(
      k,
      new T.MeshBasicMaterial({ side: T.DoubleSide, color, depthWrite: false, transparent: true, opacity }),
    )
  const m = new T.Mesh(rings.get(id), materials.get(k))
  m.scale.setScalar(r)
  m.rotation.x = -Math.PI / 2
  group.add(m)
  return m
}
export function shot(b: Bolt) {
  const g = new T.Group()
  const c =
    b.kind === "danger"
      ? "#ff3a14"
      : b.kind === "dark"
        ? "#bb44ff"
        : b.kind === "fire"
          ? "#ff9514"
          : "#48ffba"
  glow(g, c, 0, 0, 0, b.kind === "arrow" ? 0.63 : 1.55)
  shape(g, "gem", c, 0, 0, -0.331, 0.211, 0.211, 1.08, false)
  shape(g, "gem", "#fffacc", 0, 0, 0, 0.29, 0.29, 0.596, false)
  g.position.y = 0.79
  g.rotation.y = b.angle
  return g
}
export function warning(w: Warn) {
  const g = new T.Group(),
    friendly = w.kind === "meteor"
  const c = friendly ? "#7ceaff" : "#ff2b21"
  const zone = ring(g, w.r, 1 - w.inner / w.r, c, friendly ? 0.2 : 0.32)
  zone.renderOrder = 1
  const outline = ring(g, w.r, 0.04, friendly ? "#6afaff" : "#ff4126")
  outline.renderOrder = 2
  if (w.inner) ring(g, w.inner, 0.04, "#ffb34e")
  const clock = ring(g, w.r, 0.031, friendly ? "#d8fbff" : "#ffb475", 0.91)
  clock.renderOrder = 3
  clock.name = "clock"
  if (w.kind === "rain" || friendly) {
    const s = shape(g, "gem", friendly ? "#ff9b37" : "#ff3535", 0, 4, 0, 0.73, 1.88, 0.73, false)
    s.name = "fall"
    glow(s, "#ff8125", 0, 0.22, 0, 1.76)
  }
  g.position.set(w.x, 0.042, w.z)
  return g
}
export function portal() {
  const g = new T.Group()
  for (let j = 0; j < 3; j++) {
    const m = ring(g, 1.41 - j * 0.18, 0.05, "#56faff", 0.9, 5.23)
    m.rotation.x = 0
    m.position.y = 1.43
    m.name = "r" + j
  }
  glow(g, "#0ce4ff", 0, 1.32, 0, 4.87)
  const center = ring(g, 1.19, 1, "#08e1ff", 0.38)
  center.rotation.x = 0
  center.position.y = 1.39
  ring(g, 1.58, 0.05, "#7ffbff")
  for (let i = 0; i < 12; i++) {
    const a = (i / 6) * Math.PI
    shape(g, "gem", "#9affff", 1.45 * Math.cos(a), 1.46 + 1.45 * Math.sin(a), 0, 0.19, 0.41, 0.19, false, a)
  }
  return g
}
const palette: Record<string, string> = {
  spawn: "#cc55ff",
  level: "#fff489",
  slash: "#fff6c2",
  spin: "#ffca4b",
  charge: "#ffbf52",
  ice: "#80f8ff",
  fire: "#ff6b0d",
  meteor: "#ff7d18",
  soul: "#c265ff",
  wind: "#8effe4",
  hit: "#fff9d8",
  hurt: "#ff4f38",
  crit: "#ffd74a",
  rain: "#ff403d",
  smash: "#ff4a1f",
  death: "#f28636",
  fall: "#ff3844",
  claw: "#ff4927",
  bolt: "#63e7ff",
}
type Effect = { g: T.Group; age: number; life: number; update: (s: number) => void }
export class Effects {
  children: Effect[] = []
  private buffer = new T.InstancedMesh(new T.OctahedronGeometry(0.5), new T.MeshBasicMaterial(), 768)
  private particle = new T.Object3D()
  private warm = new T.Color("#fff4bb")
  constructor(public scene: T.Scene) {
    this.buffer.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.buffer.count = 0
    this.buffer.frustumCulled = false
  }
  add(f: FX) {
    const k = f.kind,
      c = palette[k] || "#fff",
      r = f.r
    play(k)
    if (k === "cast") return
    const g = new T.Group()
    this.scene.add(g)
    g.position.set(f.x, 0.23, f.z)
    const small = ["hit", "hurt", "crit"].includes(k)
    const life = small ? 0.246 : k === "level" ? 0.85 : k === "slash" ? 0.254 : 0.444
    const blast = new T.Group()
    g.add(blast)
    if (k === "slash" || k === "spin") {
      g.rotation.y = f.angle || 0
      for (let j = 0; j < 3; j++) {
        const m = ring(blast, r * (1 - j * 0.07), 0.055, c, 1 - j * 0.26, k === "slash" ? 2.15 : 5.54)
        m.position.y = 0.56 + j * 0.15
      }
    } else if (k === "bolt" || k === "charge") {
      const end = new T.Vector3(f.to!.x - f.x, 0.56, f.to!.z - f.z)
      let a = new T.Vector3(0, 0.71, 0)
      for (let j = 1; j <= 7; j++) {
        const b = end.clone().multiplyScalar(j / 7)
        b.y += Math.random() * 0.56
        const mid = a.clone().lerp(b, 0.5)
        const m = shape(g, "box", c, mid.x, mid.y, mid.z, 0.08, a.distanceTo(b), 0.08, false)
        m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
        a = b
      }
    } else if (!small) {
      const rr = k === "ring" ? 11 : r
      ring(blast, rr, 0.073, c, 0.88)
      if (k !== "ring") ring(blast, rr, 0.99, c, 0.136)
      if (k !== "ring") glow(blast, c, 0, 0.38, 0, Math.min(4, rr * 2.7))
    }
    const count = small ? 4 : k === "ring" ? 32 : 15
    const sizes = Array.from({ length: count }, () => (small ? 0.068 : 0.104) + 0.086 * Math.random())
    const tint = new T.Color(c),
      spike = k === "ice" || k === "soul"
    this.children.push({
      g,
      age: 0,
      life,
      update: (s) => {
        blast.scale.set(
          Math.sin(s * Math.PI * 0.72) * 0.66 + 0.36,
          1 - s,
          Math.sin(s * Math.PI * 0.72) * 0.66 + 0.36,
        )
        blast.rotation.y = k === "spin" ? s * 6 : k === "slash" ? s * 1.6 - 0.8 : 0
        for (let i = 0; i < count && this.buffer.count < 768; i++) {
          const m = this.particle,
            a = i * 2.399 + g.rotation.y
          const size = k === "ring" ? 4 + s * (6 + (i % 3)) : r * (0.27 + (i % 5) * 0.117) * s
          m.position.set(
            f.x + Math.sin(a) * size,
            0.23 +
              (small ? 0.64 : 0) +
              Math.sin(s * 3.14) * (0.4 + (i % 4) * 0.24) +
              (k === "level" ? s * 1.54 : 0),
            f.z + Math.cos(a) * size,
          )
          const scale = sizes[i] * (1 - s * s)
          m.scale.set(scale * (spike ? 2 : 1), scale * (spike ? 9 : 2), scale)
          m.rotation.z = Math.sin(a) * s * 1.45
          m.updateMatrix()
          this.buffer.setMatrixAt(this.buffer.count, m.matrix)
          this.buffer.setColorAt(this.buffer.count++, i % 3 ? tint : this.warm)
        }
      },
    })
  }
  draw(dt: number) {
    if (!this.buffer.parent) this.scene.add(this.buffer)
    this.buffer.count = 0
    this.children = this.children.filter((a) => {
      a.age += dt
      if (a.age >= a.life) {
        this.scene.remove(a.g)
        return false
      }
      a.update(a.age / a.life)
      return true
    })
    this.buffer.visible = this.buffer.count > 0
    if (this.buffer.visible) {
      this.buffer.instanceMatrix.needsUpdate = true
      if (this.buffer.instanceColor) this.buffer.instanceColor.needsUpdate = true
    }
  }
}
