import * as T from "three"
import { bake, animate, loadHero, shadow, shape, sun, glow } from "./mesh"
import { type Hero, heroes } from "../shared/config/classes"
export class Studio {
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  root = new T.Group()
  character?: T.Group
  magnification = 1
  angle = -0.23
  selected?: Hero
  dust: T.Points
  constructor() {
    const scene = this.scene
    scene.add(this.root, new T.HemisphereLight(0xfffaff, 0x646898, 1.31))
    sun(scene, 0xffe6c6, 2.38, -4, 6, 3)
    sun(scene, 0x8beaff, 3.8, 2, 4, -4)
    sun(scene, 0xff852e, 2.26, -5, 1, -3)
    sun(scene, 0xffae57, 1.36, 5, 1, 1)
    const platform = new T.Group()
    const disc = (y: number, r: number, h: number, c: string, b = false) =>
      shape(platform, "48", c, 0, y, 0, r, h, r, !b)
    disc(-0.28, 4.87, 0.17, "#243146")
    disc(-0.18, 4.81, 0.06, "#99815d")
    disc(-0.118, 4.63, 0.163, "#313e51")
    disc(-0.034, 4.52, 0.045, "#675836")
    disc(-0.028, 4.43, 0.045, "#46516a")
    disc(-0.002, 3.71, 0.016, "#edb445", true)
    disc(0.006, 3.675, 0.014, "#343f50")
    disc(0.018, 3.46, 0.012, "#aa955d")
    disc(0.026, 3.42, 0.012, "#435062")
    for (let j = 0; j < 48; j++) {
      const a = (j * 2 * Math.PI) / 48
      const put = (r: number, y: number, w: number, h: number, d: number, col: string, angle = 0) =>
        shape(platform, "box", col, Math.sin(a) * r, y, Math.cos(a) * r, w, h, d, false, 0, a + angle)
      put(2.06, 0.009, 0.013, 0.012, 0.39, "#142339")
      put(1.63, 0.037, 0.016, 0.006, 0.12, "#ba9862")
      if (j % 2) {
        put(2.02, 0.014, 0.112, 0.006, 0.112, "#ffcc6d", Math.PI / 4)
        put(2.02, 0.023, 0.062, 0.007, 0.062, "#87542e", Math.PI / 4)
      } else {
        put(2.02, 0.008, 0.029, 0.009, 0.21, "#ffcb73", -0.29)
        put(2.04, 0.008, 0.029, 0.009, 0.11, "#ffcb73", 0.82)
      }
    }
    scene.add(bake(platform))
    shadow(scene, 0, 0, 6.65, 5.25, 0.99, -0.421)
    shadow(scene, 0, 0, 4.3, 3.4, 0.95, 0.041)
    shadow(scene, 0, 0, 2.48, 1.8, 0.95, 0.046)
    this.root.position.y = 0.04
    const pos = []
    for (let i = 0; i < 100; i++)
      pos.push((Math.random() - 0.5) * 12, Math.random() * 7 - 2, Math.random() * 4 - 2)
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
    this.dust = new T.Points(
      g,
      new T.PointsMaterial({
        color: 0xffba57,
        size: 0.022,
        transparent: true,
        opacity: 0.88,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    scene.add(this.dust)
    for (const s of [-1, 1]) glow(scene, "#fa5e17", s * 1.88, 0.5, -0.35, 0.8)
    this.camera.position.set(0, 3.7, 17)
    this.camera.lookAt(0, 0, 0)
  }
  async select(hero: Hero) {
    if (hero === this.selected) return
    this.selected = hero
    this.angle = -0.24
    const model = (await loadHero(hero)).clone()
    if (this.selected !== hero) return
    this.character = model
    this.root.clear()
    this.root.add(model)
    heroes.forEach((h) => void loadHero(h))
  }
  resize(w: number, h: number) {
    const c = this.camera
    const rect = document.getElementById("drag")!.getBoundingClientRect()
    const px = Math.min(rect.height / 4.34, rect.width / 5.24) * this.magnification
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height * 0.5 + px * 1.59
    c.left = -w / (2 * px)
    c.right = -c.left
    c.top = h / (2 * px)
    c.bottom = -c.top
    c.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
    c.updateProjectionMatrix()
  }
  draw(renderer: T.WebGLRenderer, t: number, dt: number) {
    if (this.character) animate(this.character, t, 0)
    this.root.rotation.y += (this.angle - this.root.rotation.y) * Math.min(1, dt * 11)
    const a = this.dust.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      a.setY(i, a.getY(i) > 5 ? -2 : a.getY(i) + dt * ((i % 5) + 1) * 0.056)
      a.setX(i, a.getX(i) + Math.sin(i + t) * dt * 0.046)
    }
    a.needsUpdate = true
    renderer.render(this.scene, this.camera)
  }
}
