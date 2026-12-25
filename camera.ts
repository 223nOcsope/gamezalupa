import * as T from "three"
import { type Pos, type Foe } from "../shared/state"
const { sin, cos } = Math
const limit = T.MathUtils.clamp
const yawStart = 0,
  pitchStart = 0.51,
  distanceStart = 15.8
export class FollowCamera extends T.PerspectiveCamera {
  yaw = yawStart
  pitch = pitchStart
  range = distanceStart
  wanted = limit(Number(localStorage.cameraDistance) || distanceStart, 5.6, 32)
  followPoint = new T.Vector3()
  private raycaster = new T.Raycaster()
  private mouse = new T.Vector2()
  private base = new T.Vector3()
  private top = new T.Vector3()
  private hit = new T.Vector3()
  constructor() {
    super(44, innerWidth / innerHeight, 0.18, 105)
    this.range = this.wanted
  }
  zoomBy(steps: number) {
    this.wanted = limit(this.wanted * Math.exp(steps * 0.136), 5.6, 32)
    localStorage.cameraDistance = String(this.wanted)
  }
  orbit(x: number, y: number) {
    this.yaw -= x * 0.006
    this.pitch = limit(this.pitch + y * 0.005, 0.215, 1.1)
  }
  resetView() {
    this.wanted = distanceStart
    this.pitch = pitchStart
    this.yaw = yawStart
    this.zoomBy(0)
  }
  follow(p: Pos, dt: number) {
    const f = dt ? 1 - Math.exp(-dt * 15) : 1
    this.range += (this.wanted - this.range) * f
    this.followPoint.x += (p.x - this.followPoint.x) * f
    this.followPoint.z += (p.z - this.followPoint.z) * f
    this.followPoint.y = 0.98
    // Pull back and raise the view a little at maximum zoom-out.
    const tilt = Math.min(1.19, this.pitch + Math.max(0, this.range - distanceStart) * 0.015)
    this.position
      .set(sin(this.yaw) * cos(tilt), sin(tilt), cos(this.yaw) * cos(tilt))
      .multiplyScalar(this.range)
      .add(this.followPoint)
    this.lookAt(this.followPoint)
    this.updateMatrixWorld()
  }
  worldInput(x: number, z: number) {
    return { x: x * cos(this.yaw) + z * sin(this.yaw), z: z * cos(this.yaw) - x * sin(this.yaw) }
  }
  aimAt(pointer: [number, number], me: Pos, foes: Foe[], locate: (m: Foe) => Pos) {
    this.mouse.set((2 * pointer[0]) / innerWidth - 1, 1 - (2 * pointer[1]) / innerHeight)
    this.raycaster.setFromCamera(this.mouse, this)
    const ray = this.raycaster.ray
    ray.at(Math.min(96, ray.origin.y / Math.max(0.001, -ray.direction.y)), this.hit)
    let nearest = Infinity
    for (const m of foes) {
      const pos = locate(m),
        big = m.kind === "boss",
        h = big ? 4.1 : m.kind === "elite" ? 2.37 : 1.26
      this.base.set(pos.x, 0.33, pos.z)
      this.top.set(pos.x, h, pos.z)
      const d = ray.distanceSqToSegment(this.base, this.top)
      const depth = this.base.distanceToSquared(ray.origin)
      if (d < (big ? 1.31 : 0.346) && depth < nearest) {
        this.hit.copy(this.base)
        nearest = depth
      }
    }
    return { ax: this.hit.x - me.x, az: this.hit.z - me.z }
  }
}
