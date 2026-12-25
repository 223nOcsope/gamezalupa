import { test } from "node:test"
import assert from "node:assert/strict"
import { Vector3 } from "three"
import { FollowCamera } from "../client/camera"
test("На любом расстоянии и после поворота камеры прицел попадает в точку, D ведёт вправо", () => {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720 })
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {} })
  const cam = new FollowCamera()
  const me = { x: 1.72, z: -1.3 }
  for (const turn of [0, 234, 520, -320]) {
    cam.orbit(turn, turn * 0.11)
    for (const steps of [-15, 10, 20]) {
      cam.zoomBy(steps)
      cam.follow(me, 0)
      const right = cam.worldInput(1, 0)
      const hit = new Vector3(me.x + right.x, 0, me.z + right.z).project(cam)
      assert.ok(hit.x > 0)
      const target = cam.aimAt([(hit.x + 1) * 640, (1 - hit.y) * 360], me, [], (m) => m)
      assert.ok(Math.hypot(target.ax - right.x, target.az - right.z) < 0.00001)
    }
  }
})
