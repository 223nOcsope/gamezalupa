import * as T from "three"
import { classes } from "../shared/config/classes"
import { levels, exitOf, bound, center, halfWidth, pointAt } from "../shared/config/levels"
import { upgrades, rarities, type Perk } from "../shared/config/upgrades"
import {
  type World,
  type Player,
  type Command,
  type Pos,
  type Input,
  type Foe,
  type Pet,
  type Bolt,
  type Warn,
  reviveTime,
  distance,
  idle,
  cooldown,
} from "../shared/state"
import { animate, battleModel, disposeBaked, loadHero, shadow, sun } from "./mesh"
import { terrain } from "./terrain"
import { enemy } from "./monsters"
import { Effects, portal, ring, shot, warning } from "./fx"
import { art, icon, escape } from "./icons"
import { play } from "./sound"
import { strings as l, translate } from "./locale"
import "./battle.css"
import { FollowCamera } from "./camera"

const el = (s: string) => document.querySelector<HTMLElement>("#" + s)!
const values = new WeakMap<HTMLElement, string>()
const put = (id: string, v: string) => {
  const a = el(id)
  if (a && values.get(a) !== v) {
    a.innerHTML = v
    values.set(a, v)
  }
}
const dialog = () => document.querySelector("dialog")!.open
const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0")
const percent = (n: number, total: number) => Math.round((n / total) * 100) + "%"
type Entity = Player | Foe | Pet | Bolt | Warn
type View = {
  group: T.Group
  model?: T.Group
  tag?: HTMLElement
  swing: number
  target: Entity
  shield?: T.Mesh
  mark?: T.Mesh
  walk: number
}
type Action = "q" | "e" | "dodge" | "use" | "fire"
const keyMap: Record<string, Action> = { KeyQ: "q", KeyE: "e", Space: "dodge", KeyF: "use" }
const positions = new T.Vector3()
export class Battle {
  scene = new T.Scene()
  private still = new T.Scene()
  private cached = new T.WebGLRenderTarget(1, 1)
  private stillFrames = 0
  private lastView = new T.Matrix4()
  private projection = new T.Matrix4()
  camera = new FollowCamera()
  orbitId = -1
  analog = { x: 0, z: 0 }
  lastUpdate = 0
  origin = new T.Vector3()
  predicted = new T.Vector3()
  error = new T.Vector3()
  motion = new T.Vector3()

  fx = new Effects(this.scene)
  s?: World
  self?: Player
  views = new Map<string, View>()
  ground?: T.Group
  gate = portal()
  keys = new Set<string>()
  input: Input = idle()

  pointer?: [number, number]
  aim = new T.Group()
  prevChoice = ""
  touches = new Map<number, string>()
  constructor(private send: (c: Command) => void) {
    window.setInterval(() => this.transmit(), 40)
    window.addEventListener("keydown", (e) => {
      if (e.repeat || dialog() || this.s?.mode !== "play") return
      if (e.code.startsWith("Digit")) this.pick(+e.code.slice(-1) - 1)
      if (e.code === "Equal" || e.code === "NumpadAdd") this.camera.zoomBy(-1)
      if (e.code === "Minus" || e.code === "NumpadSubtract") this.camera.zoomBy(1)
      if (e.code === "KeyR") this.camera.resetView()
      if (!this.active()) return
      if (["Tab", "Space"].includes(e.code)) e.preventDefault()
      if (e.code === "Tab") el("builds").classList.add("open")
      this.keys.add(e.code)
      if (keyMap[e.code]) this.input[keyMap[e.code]] = true
      this.transmit()
    })
    window.addEventListener("keyup", (e) => {
      if (e.code === "Tab") el("builds")?.classList.remove("open")
      this.keys.delete(e.code)
      if (keyMap[e.code]) this.input[keyMap[e.code]] = false
      if (!e.repeat && ["KeyA", "KeyS", "KeyW", "KeyD"].includes(e.code)) this.transmit()
    })
    window.addEventListener("blur", () => this.resetInput())
    window.addEventListener(
      "wheel",
      (e) => {
        if (!this.s || dialog()) return
        e.preventDefault()
        this.camera.zoomBy(T.MathUtils.clamp(e.deltaY * (e.deltaMode ? 0.24 : 0.01), -3, 3))
      },
      { passive: false },
    )
    window.addEventListener("contextmenu", (e) => {
      if (this.s) e.preventDefault()
    })
    const move = (e: PointerEvent) => {
      if (this.orbitId === e.pointerId) {
        this.camera.orbit(e.movementX, e.movementY)
        return
      }
      if (!this.active()) return
      if (e.pointerType === "touch") {
        const role = this.touches.get(e.pointerId)
        if (role === "move") {
          const pad = el("stick").getBoundingClientRect()
          const x = e.clientX - pad.x - pad.width / 2,
            z = e.clientY - pad.y - pad.height / 2
          const factor = Math.max(pad.width * 0.3, Math.hypot(x, z))
          this.analog.x = x / factor
          this.analog.z = z / factor
          el("nub").style.transform =
            "translate(" + (x / factor) * pad.width * 0.33 + "px," + (z / factor) * pad.height * 0.33 + "px)"
          return
        }
        if (role !== "fire") return
      }
      this.pointer = [e.clientX, e.clientY]
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerdown", (e) => {
      if (!this.active()) return
      const target = e.target as HTMLElement
      if (e.button === 2) {
        this.orbitId = e.pointerId
        this.pointer = undefined
        return
      }
      const skill = target.closest<HTMLElement>("[data-key]")?.dataset.key as Action | undefined
      if (skill) {
        this.input[skill] = true
        this.touches.set(e.pointerId, skill)
        this.transmit()
        return
      }
      if (target.closest("button,dialog,#overlay,nav")) return
      if (e.pointerType === "touch" && target.closest("#stick")) {
        this.touches.set(e.pointerId, "move")
        move(e)
        return
      }
      if (e.button === 0) {
        this.touches.set(e.pointerId, "fire")
        move(e)
        this.input.fire = true
        this.transmit()
      }
    })
    const release = (e: PointerEvent) => {
      if (this.orbitId === e.pointerId) this.orbitId = -1
      const k = this.touches.get(e.pointerId)
      if (k === "move") {
        this.analog.x = this.analog.z = 0
        if (el("nub")) el("nub").style.transform = ""
      } else if (k) this.input[k as Action] = false
      this.touches.delete(e.pointerId)
    }
    window.addEventListener("pointerup", release)
    window.addEventListener("pointercancel", release)
    window.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLElement>("[data-pick]")
      if (button) this.pick(Number(button.dataset.pick))
      const zoom = (e.target as Element).closest<HTMLElement>("[data-zoom]")?.dataset.zoom
      if (zoom === "0") {
        this.camera.resetView()
        this.pointer = undefined
        this.input.ax = idle().ax
        this.input.az = idle().az
      } else if (zoom) this.camera.zoomBy(Number(zoom))
    })
  }
  active() {
    return this.s?.mode === "play" && !dialog() && !this.self?.timer && !!this.self?.hp
  }
  pick(idx: number) {
    const key = this.self?.options[idx]
    if (key) this.send({ type: "choose", key })
  }
  resetInput() {
    this.orbitId = -1
    this.analog = { x: 0, z: 0 }
    this.input = idle()
    this.keys.clear()
    this.touches.clear()
    el("builds")?.classList.remove("open")
    if (this.s?.mode === "play") this.send({ type: "input", data: this.input })
  }
  transmit() {
    if (!this.active()) return
    const k = this.keys,
      d = this.input
    const x = +k.has("KeyD") - +k.has("KeyA"),
      z = +k.has("KeyS") - +k.has("KeyW")
    Object.assign(d, this.camera.worldInput(x || this.analog.x, z || this.analog.z))
    if (this.pointer && this.self) {
      Object.assign(
        d,
        this.camera.aimAt(
          this.pointer,
          this.predicted,
          this.s!.foes,
          (m) => this.views.get(m.id)?.group.position ?? m,
        ),
      )
    }
    this.send({ type: "input", data: d })
  }
  resize(w: number, h: number) {
    const c = this.camera
    c.aspect = w / h
    c.updateProjectionMatrix()
  }
  clear() {
    this.resetInput()
    this.s = this.self = undefined
    this.prevChoice = ""
    this.views.clear()
    if (this.ground) disposeBaked(this.ground)
    this.still.clear()
    this.stillFrames = 0
    this.scene.clear()
    this.fx.children = []
    put("labels", "")
    put("hud", "")
    put("overlay", "")
  }
  enter(s: World, p: Player) {
    this.views.clear()
    put("labels", "")
    if (this.ground) disposeBaked(this.ground)
    this.still.clear()
    this.stillFrames = 0
    this.scene.clear()
    this.fx.children = []
    const { group, fog } = terrain(s.stage)
    this.ground = group
    this.scene.background = new T.Color(fog)
    this.scene.fog = new T.Fog(fog, 33, 57)
    this.still.fog = this.scene.fog
    this.still.background = this.scene.background
    this.scene.add(group, new T.HemisphereLight(0xfffaff, 0x939acd, 1.52))
    sun(this.scene, 0xffebce, 1.86, -5, 9, 3)
    sun(this.scene, 0x5bcaff, 1.33, 4, 3, -6)
    const exit = exitOf(levels[s.stage])
    this.gate.position.set(exit.x, 0.09, exit.z)
    this.scene.add(this.gate)
    this.aim.clear()
    ring(this.aim, 0.3, 0.113, "#ffffe4", 0.85)
    ring(this.aim, 0.054, 1, "#ffec92")
    this.scene.add(this.aim)
    this.pointer = undefined
    this.input = idle()
    this.predicted.set(p.x, 0, p.z)
    this.error.set(0, 0, 0)
    this.camera.follow(p, 0)
    this.lastUpdate = performance.now()
    this.ui(p)
  }
  add(a: Entity) {
    const group = new T.Group(),
      v: View = { group, target: a, swing: 0, walk: 0 }
    group.position.set(a.x, 0, a.z)
    if ("delay" in a) group.add(warning(a))
    else if ("kind" in a && !("hp" in a)) group.add(shot(a))
    else {
      group.rotation.y = a.angle
      const big = "kind" in a && a.kind === "boss"
      shadow(group, 0, 0, big ? 5.4 : 2.63, big ? 4.8 : 1.946, 0.92, 0.015)
      if ("hero" in a) {
        loadHero(a.hero).then((asset) => {
          v.model = battleModel(asset)
          v.model.scale.setScalar(0.689)
          group.add(v.model)
        })
        ring(group, 0.8, 0.049, this.self?.id === a.id ? "#ffde68" : classes[a.hero].color, 0.94).position.y =
          0.073
        v.shield = ring(group, 1, 0.054, "#8affff", 0.91)
        v.shield.position.y = 0.12
      } else {
        v.model = enemy("kind" in a ? a.kind : "pet")
        group.add(v.model)
        v.mark = ring(group, big ? 1.47 : 0.64, 0.083, "#c86aff")
        v.mark.position.y = 0.076
      }
      if ("hp" in a && !big) {
        v.tag = document.createElement("div")
        v.tag.className = "nametag " + ("hero" in a ? "mate" : "mob")
        values.delete(el("labels"))
        el("labels").append(v.tag)
      }
    }
    this.scene.add(group)
    this.views.set(a.id, v)
    return v
  }
  update(s: World, id: string) {
    const p = s.players.find((a) => a.id === id)
    if (!p) return
    const prev = this.s
    this.self = p
    if (!prev || prev.stage !== s.stage) this.enter(s, p)
    this.s = s
    const age = Math.min(0.09, (performance.now() - this.lastUpdate) / 1000)
    this.lastUpdate = performance.now()
    this.error.set(p.x - this.predicted.x, 0, p.z - this.predicted.z)
    if (this.error.lengthSq() > 4 || !p.hp) {
      this.predicted.set(p.x, 0, p.z)
      this.error.set(0, 0, 0)
    } else if (this.active() && this.motion.lengthSq() > 0)
      this.error.addScaledVector(this.motion, age * 0.48)
    this.gate.visible = s.portal
    const visible = new Set<string>()
    for (const a of [...s.players, ...s.foes, ...s.pets, ...s.bolts, ...s.warnings]) {
      visible.add(a.id)
      const v = this.views.get(a.id) ?? this.add(a)
      v.target = a
      if ("delay" in a) {
        const clock = v.group.getObjectByName("clock")!
        clock.scale.setScalar(a.inner + (a.r - a.inner) * (1 - a.time / a.delay))
        const fall = v.group.getObjectByName("fall")
        if (fall) fall.position.y = 0.37 + (5 * a.time) / a.delay
      } else if ("hp" in a) {
        const player = "hero" in a
        if (v.shield && player) v.shield.visible = !!(a.safe > 0.32 || a.timer)
        if (v.mark && !player) v.mark.visible = !!(a.freeze || a.curse || a.barrier)
        if (v.tag) {
          const str =
            (player
              ? "<b>" + (!a.online ? translate("Отключён") : a.hp ? escape(a.name) : "Поднять · F") + "</b>"
              : "") +
            '<i><u style="width:' +
            percent(a.hp ? a.hp : player ? a.revive : 0, a.hp ? a.max : reviveTime) +
            '"></u></i>'
          if (str !== v.tag.dataset.html) {
            v.tag.innerHTML = str
            v.tag.dataset.html = str
          }
        }
      }
    }
    for (const [key, v] of this.views)
      if (!visible.has(key)) {
        this.scene.remove(v.group)
        v.tag?.remove()
        this.views.delete(key)
      }
    for (const f of s.fx) {
      if (f.kind === "cast") {
        const v = this.views.get(f.value!)
        if (v) v.swing = 1
      }
      if (f.value && f.kind !== "cast") {
        const text = document.createElement("span")
        text.className = "dmg " + f.kind
        text.textContent = f.value
        this.place(text, f, 1.82)
        values.delete(el("labels"))
        el("labels").append(text)
        setTimeout(() => text.remove(), 640)
      }
      this.fx.add(f)
    }
    this.updateHud(s, p)
    if (s.mode !== "play" && s.mode !== prev?.mode) this.results(s)
    else if (s.mode !== "play" && s.host !== prev?.host) this.restart(s)
  }
  place(tag: HTMLElement, p: Pos, y: number, clamp = false) {
    positions.set(p.x, y, p.z).project(this.camera)
    let x = ((positions.x + 1) * innerWidth) / 2,
      z = ((1 - positions.y) * innerHeight) / 2
    if (clamp) {
      const hide = positions.z > 1 || positions.z < 0 || x < 0 || z < 0 || x > innerWidth || z > innerHeight
      if (tag.hidden !== hide) tag.hidden = hide
      if (hide) return
    }
    tag.style.left = Math.round(x) + "px"
    tag.style.top = Math.round(z) + "px"
  }
  draw(renderer: T.WebGLRenderer, t: number, dt: number) {
    const s = this.s,
      p = this.self
    if (!s || !p) return
    const f = 1 - Math.exp(-dt * 20)
    const c = this.camera
    // Prediction is visual only. Reconcile against each authoritative snapshot.
    this.motion.set(this.input.x, 0, this.input.z).normalize()
    if (
      !this.active() ||
      (this.input.use && s.players.some((a) => !a.hp && distance(p, a) < 2.5)) ||
      performance.now() - this.lastUpdate > 210
    )
      this.motion.setScalar(0)
    this.motion.multiplyScalar(classes[p.hero].speed * (1 + 0.12 * (p.build.swift || 0)))
    this.predicted.addScaledVector(this.motion, Math.min(dt, 0.07))
    this.predicted.addScaledVector(this.error, f)
    bound(levels[s.stage], this.predicted)
    this.error.multiplyScalar(1 - f)
    c.follow(this.predicted, dt)
    const fog = this.scene.fog as T.Fog
    fog.near = c.range + 5
    fog.far = c.range + 28
    if (this.ground) {
      this.ground.userData.cutaway.value = c.range
      for (const o of this.ground.children)
        if (o instanceof T.Sprite) {
          o.visible =
            Math.abs(o.position.z - p.z) < 36 &&
            -this.origin.copy(o.position).applyMatrix4(c.matrixWorldInverse).z > c.range + 0.4
        } else if (o.userData.section !== undefined) {
          const diff = o.userData.section - p.z
          const behind = diff * Math.cos(c.yaw)
          o.visible = Math.abs(diff) < 48 && behind < 13 + c.range * 0.5 + Math.abs(Math.sin(c.yaw)) * 28
        }
    }
    for (const v of this.views.values()) {
      const a = v.target,
        group = v.group,
        m = v.model
      if ("delay" in a) {
        group.position.set(0, 0, 0)
        continue
      }
      const local = a.id === p.id
      const dist = distance(a, group.position)
      group.position.x += (a.x - group.position.x) * f
      group.position.z += (a.z - group.position.z) * f
      if (local) group.position.copy(this.predicted)
      if (!m) continue
      const angle = local && this.active() ? Math.atan2(this.input.ax, this.input.az) : a.angle
      group.rotation.y +=
        Math.atan2(Math.sin(angle - group.rotation.y), Math.cos(angle - group.rotation.y)) * f
      v.walk += ((dist > 0.05 ? 1 : 0) - v.walk) * f
      if ("hero" in a) {
        v.swing = Math.max(0, v.swing - dt * 3.25)
        animate(m, t, v.walk, v.swing)
        m.rotation.z = a.hp ? 0 : 1.39
        m.position.y += a.hp ? 0 : 0.46
      } else {
        m.position.y = Math.abs(Math.sin(t * 7 + a.x)) * 0.149 * v.walk
        m.rotation.z = Math.sin(t * 8 + a.z) * 0.068 * v.walk
        if (v.mark && "freeze" in a)
          v.mark.material = newColor(a.barrier ? "#ffcd5b" : a.freeze ? "#72faff" : "#b953ff")
      }
      if (v.tag)
        this.place(
          v.tag,
          group.position,
          "hero" in a
            ? a.hp
              ? 2.54
              : 1
            : "kind" in a && a.kind === "elite"
              ? 3
              : "kind" in a && a.kind === "guard"
                ? 2.51
                : 1.75,
          true,
        )
    }
    this.fx.draw(dt)
    this.aim.visible = this.active() && !!this.pointer
    this.aim.position.set(this.predicted.x + this.input.ax, 0.149, this.predicted.z + this.input.az)
    this.radar(s, p)
    if (s.portal) {
      for (let j = 0; j < 3; j++)
        this.gate.getObjectByName("r" + j)!.rotation.z = t * (j % 2 ? -1 : 1) * (1 + j * 0.53)
    }
    if (this.ground && renderer.getPixelRatio() < 1) {
      // On low-end devices, reuse static scenery until the camera or viewport changes.
      const { width, height } = renderer.domElement
      this.projection.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
      const same = this.projection.elements.every(
        (v, i) => Math.abs(v - this.lastView.elements[i]) < 0.000015,
      )
      if (!same || this.cached.width !== width || this.cached.height !== height) {
        this.stillFrames = 0
        this.lastView.copy(this.projection)
        this.cached.setSize(width, height)
      } else this.stillFrames++
      if (this.stillFrames === 3) {
        this.still.add(this.ground)
        renderer.setRenderTarget(this.cached)
        renderer.render(this.still, c)
        renderer.setRenderTarget(null)
        this.scene.background = this.cached.texture
      }
    } else this.stillFrames = 0
    if (this.stillFrames === 0 && this.ground?.parent === this.still) {
      this.scene.add(this.ground)
      this.scene.background = this.still.background
    }
    renderer.render(this.scene, this.camera)
  }
  radar(s: World, p: Player) {
    const ctx = (el("radar") as HTMLCanvasElement).getContext("2d")!
    ctx.clearRect(0, 0, 200, 200)
    ctx.save()
    ctx.translate(100, 100)
    ctx.rotate(this.camera.yaw)
    const level = levels[s.stage],
      scale = 4.2
    ctx.scale(scale, scale)
    ctx.translate(-p.x, -p.z)
    const lo = Math.max(-level.length - 3, Math.floor(p.z) - 34)
    const hi = Math.min(5, Math.ceil(p.z) + 34)
    ctx.beginPath()
    for (let z = lo; z <= hi; z++) ctx.lineTo(center(level, z) + halfWidth(level, z), z)
    for (let z = hi; z >= lo; z--) ctx.lineTo(center(level, z) - halfWidth(level, z), z)
    ctx.closePath()
    ctx.fillStyle = "#374d59"
    ctx.fill()
    ctx.strokeStyle = "#bba775"
    ctx.lineWidth = 0.39
    ctx.stroke()
    ctx.beginPath()
    for (let z = lo; z <= hi; z++) ctx.lineTo(center(level, z), z)
    ctx.strokeStyle = "#e2d4a84d"
    ctx.lineWidth = 2.3
    ctx.stroke()
    const dot = (pt: Pos, r: number, c: string, pin = false) => {
      const dx = pt.x - p.x,
        dz = pt.z - p.z,
        k = pin ? Math.max(1, Math.hypot(dx, dz) / 19) : 1
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(p.x + dx / k, p.z + dz / k, r / scale, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const a of s.foes) dot(a, a.kind === "boss" ? 10 : 5, "#ff7461", true)
    if (s.portal) dot(exitOf(level), 10, "#4efaff", true)
    for (const a of s.players)
      dot(a, a.id === p.id ? 8 : 6, a.hp ? (a.id === p.id ? "#ffde70" : "#73ffbb") : "#fff", true)
    ctx.restore()
  }
  ui(p: Player) {
    const h = classes[p.hero]
    values.delete(el("hud"))
    el("hud").innerHTML =
      `<div id="map"><canvas id="radar" width="200" height="200"></canvas><div><button data-zoom="-1" title="Приблизить (+)">+</button><button data-zoom="0" title="Сброс камеры (R)">${icon("rune")}</button><button data-zoom="1" title="Отдалить (−)">−</button></div></div><div id="team"></div><div id="stage"></div><div id="boss"></div><div id="prompt"></div>
 <div id="bottom"><div class="vitals"><div class="portrait">${art(p.hero)}<b id="lv"></b></div><div class="bars"><strong id="my-name">${escape(p.name)}</strong><div class="health"><i id="hp"></i><b id="hp-text"></b></div><div class="xp"><i id="xp"></i></div><small id="xp-text"></small></div></div>
 <div id="abilities">${[0, 1, 2, 3].map((i) => '<button data-key="' + ["fire", "q", "e", "dodge"][i] + '" title="' + (i === 3 ? translate("Уклонение") : h.skills[i].join(" · ")) + '">' + (i === 3 ? '<span class="art evade">' + icon("speed") + "</span>" : art(p.hero, i)) + '<u id="cool' + i + '"></u><b id="sec' + i + '"></b><kbd>' + [translate("ЛКМ"), "Q", "E", translate("Пробел")][i] + "</kbd></button>").join("")}</div>
 <div id="perks"></div></div><div id="builds" class="frame"></div>
 <div id="stick"><div id="nub"></div></div><button id="act" data-key="use">F</button>`
  }
  updateHud(s: World, p: Player) {
    const level = levels[s.stage],
      h = classes[p.hero],
      boss = s.foes.find((m) => m.kind === "boss")
    const exit = exitOf(level)
    const closest = [...s.foes].sort((a, b) => distance(a, p) - distance(b, p))[0]
    const destination = s.portal ? exit : (closest ?? pointAt(level, level.camps[s.wave]))
    const meters = Math.round(distance(destination, p))
    const angle = Math.atan2(destination.x - p.x, p.z - destination.z) + this.camera.yaw
    const direction =
      '<span style="display:inline-block;transform:rotate(' + angle + 'rad)">↑</span> ' + meters + " м"
    const progress = Math.max(0, Math.min(100, (-p.z * 100) / level.length))
    put(
      "stage",
      "<small>Этап " +
        (s.stage + 1) +
        " / " +
        levels.length +
        " · " +
        clock(s.time) +
        "</small><b>" +
        level.name +
        "</b><span>" +
        (s.portal
          ? "Портал · " + direction
          : (level.theme === "crypt" ? "Волна " : "Участок ") +
            (s.wave + 1) +
            " / " +
            level.waves.length +
            " · " +
            (s.wait > 1
              ? "Начало через " + Math.ceil(s.wait)
              : meters > 10 || !closest
                ? "До цели " + direction
                : "Врагов · " + s.foes.length)) +
        '</span><div class="route"><i style="width:' +
        progress +
        '%"></i>' +
        level.camps.map((pos) => '<em style="left:' + (pos / level.length) * 100 + '%"></em>').join("") +
        "</div>",
    )
    const alarm = s.warnings.find((w) => w.kind === "nova" || w.kind === "ring" || w.kind === "rain")?.kind
    const note =
      alarm === "nova"
        ? translate("Залп во все стороны")
        : alarm === "ring"
          ? translate("В укрытие внутри кольца!")
          : alarm === "rain"
            ? translate("Метеоры · покиньте круги")
            : boss?.barrier
              ? translate("Смена фазы · босс защищён")
              : ""
    put(
      "boss",
      boss
        ? "<b>" +
            level.boss +
            " · Фаза " +
            boss.phase +
            '</b><i><u style="width:' +
            percent(boss.hp, boss.max) +
            '"></u></i><small>' +
            note +
            "</small>"
        : "",
    )
    put(
      "team",
      s.players
        .filter((a) => a.id !== p.id)
        .map(
          (a) =>
            "<div>" +
            art(a.hero) +
            "<div><b>" +
            escape(a.name) +
            '</b><i><u style="width:' +
            percent(a.hp, a.max) +
            '"></u></i><small>' +
            (!a.online ? translate("Нет связи") : a.hp ? translate("Ур. ") + a.lv : translate("Пал в бою")) +
            "</small></div></div>",
        )
        .join(""),
    )
    put("lv", String(p.lv))
    el("hp").style.width = percent(p.hp, p.max)
    el("xp").style.width = percent(p.xp, p.next)
    put("hp-text", Math.ceil(p.hp) + " / " + p.max)
    put("xp-text", translate("Опыт · ") + p.xp + " / " + p.next)
    for (let i = 0; i < 4; i++) {
      const cd = (h.cd[i] ?? (p.hero === "archer" ? 1.45 : 2.9)) * (i ? cooldown(p) : 1)
      el("cool" + i).style.height = percent(p.cd[i], cd)
      put("sec" + i, p.cd[i] && i ? String(Math.ceil(p.cd[i] * 10) / 10) : "")
    }
    const fallen = s.players.find((a) => a.online && !a.hp && distance(p, a) < 2.5)
    put(
      "prompt",
      !p.hp
        ? translate("Вы пали · дождитесь помощи союзника")
        : fallen
          ? "Удерживайте F · поднять " + escape(fallen.name) + " · " + percent(fallen.revive, reviveTime)
          : s.portal
            ? distance(p, exit) < 2.3
              ? "F · перейти на следующий этап"
              : "Войдите в голубой портал и нажмите F"
            : "",
    )
    const build = Object.keys(p.build) as Perk[]
    put(
      "perks",
      "<div>" +
        build
          .map(
            (k) =>
              '<span title="' +
              upgrades[k].name +
              '" class="rarity' +
              upgrades[k].rarity +
              '">' +
              icon("rune") +
              p.build[k] +
              "</span>",
          )
          .join("") +
        "</div><small><kbd>Tab</kbd> Улучшения · " +
        (p.lv - 1) +
        "</small>",
    )
    put(
      "builds",
      "<h2>" +
        h.name +
        " · Ур. " +
        p.lv +
        "</h2><p>" +
        h.skills[3].join(" · ") +
        "</p>" +
        build
          .map(
            (k) =>
              '<p class="rarity' +
              upgrades[k].rarity +
              '">' +
              upgrades[k].name +
              " × " +
              p.build[k] +
              "<small>" +
              upgrades[k].info +
              "</small></p>",
          )
          .join(""),
    )
    if (s.mode !== "play") return
    const signature = p.options.join("-") + p.lv
    if (signature !== this.prevChoice) {
      this.prevChoice = signature
      if (p.timer) {
        this.resetInput()
        values.delete(el("overlay"))
        el("overlay").innerHTML =
          '<div class="choice"><div class="caption">Уровень ' +
          p.lv +
          "</div><h1>" +
          l.upgrade +
          '</h1><p id="protection"></p><div class="offers">' +
          p.options
            .map((k, i) => {
              const u = upgrades[k]
              const glyph = u.hero
                ? art(
                    p.hero,
                    ["echo", "twins", "multi", "pierce", "boom"].includes(k)
                      ? 0
                      : ["reach", "frost", "army"].includes(k)
                        ? 1
                        : ["plague", "chain"].includes(k)
                          ? 2
                          : 3,
                  )
                : icon(
                    k === "heart"
                      ? "heart"
                      : k === "swift"
                        ? "speed"
                        : k === "haste"
                          ? "clock"
                          : k === "fury"
                            ? "sword"
                            : "rune",
                  )
              return (
                '<button class="frame rarity' +
                u.rarity +
                '" data-pick="' +
                i +
                '"><kbd>' +
                (i + 1) +
                "</kbd>" +
                glyph +
                "<small>" +
                rarities[u.rarity] +
                "</small><b>" +
                u.name +
                "</b><p>" +
                u.info +
                "</p></button>"
              )
            })
            .join("") +
          "</div><p>Когда время истечёт, применится первое улучшение</p></div>"
      } else put("overlay", "")
    }
    if (p.timer) put("protection", translate("Защита действует ещё ") + Math.ceil(p.timer) + " с")
  }
  results(s: World) {
    play(s.mode)
    values.delete(el("overlay"))
    el("overlay").innerHTML =
      `<div class="results frame"><div class="caption">Этап ${s.stage + 1} / ${levels.length} · ${clock(s.time)}</div><h1>${s.mode === "win" ? l.victory : l.loss}</h1>
 <table><thead><tr>${[translate("Герой"), translate("Ур."), translate("Урон"), translate("Убийств"), translate("Падений"), translate("Спасено")].map((k) => "<th>" + k + "</th>").join("")}</tr></thead><tbody>${s.players.map((p) => "<tr><td>" + art(p.hero) + escape(p.name) + "</td><td>" + p.lv + "</td><td>" + p.damage + "</td><td>" + p.kills + "</td><td>" + p.deaths + "</td><td>" + p.saves + "</td></tr>").join("")}</tbody></table>
 <div id="restart"></div><button class="link" data-act="leave">Выйти из комнаты</button></div>`
    this.restart(s)
  }
  restart(s: World) {
    put(
      "restart",
      s.host === this.self?.id
        ? '<button class="primary" data-act="again">' + l.again + "</button>"
        : translate("Ожидаем решения ведущего"),
    )
  }
}
const colors = new Map<string, T.MeshBasicMaterial>()
function newColor(color: string) {
  if (!colors.has(color))
    colors.set(
      color,
      new T.MeshBasicMaterial({ color, transparent: true, side: T.DoubleSide, depthWrite: false }),
    )
  return colors.get(color)!
}
