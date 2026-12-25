import { randomUUID } from "node:crypto"
import { classes, heroes, type Hero } from "../shared/config/classes"
import { enemies, type Enemy } from "../shared/config/enemies"
import { levels, bound, center, halfWidth, exitOf, pointAt } from "../shared/config/levels"
import { roll, type Perk } from "../shared/config/upgrades"
import {
  angleTo,
  distance,
  offset,
  idle,
  cooldown,
  reviveTime,
  choiceTime,
  capacity,
  tickRate,
  type Pos,
  type Player,
  type Foe,
  type Bolt,
  type Pet,
  type Warn,
  type Input,
  type Command,
  type World,
  type FX,
} from "../shared/state"

type Unit = Player & {
  _queued: Partial<Input>
  _input: Input
  _age: number
  _hits: number
  _dash: number
  _dir: number
  _offline: number
  _token: string
}
type Mob = Foe & {
  _awake?: boolean
  _cd: number
  _spell: number
  _pattern: number
  _tick: number
  _caster?: string
}
type Shot = Bolt & {
  _owner: string
  _power: number
  _speed: number
  _life: number
  _through: number
  _hit: string[]
}
type Ally = Pet & { _ttl: number; _cd: number }
type Zone = Warn & { _owner: string; _power: number }
const dt = 1 / tickRate
const dec = (n: number) => Math.max(0, n - dt)
function nearest<T extends Pos>(p: Pos, arr: T[]): T | undefined {
  let n: T | undefined,
    d = Infinity
  for (const a of arr) {
    const l = distance(a, p)
    if (l < d) {
      n = a
      d = l
    }
  }
  return n
}
function fresh(name: string, hero: Hero): Unit {
  const max = classes[hero].hp
  return {
    id: randomUUID().slice(0, 12),
    name,
    hero,
    hp: max,
    max,
    x: 0,
    z: 0,
    angle: Math.PI,
    online: true,
    ready: false,
    lv: 1,
    xp: 0,
    next: 55,
    build: {},
    options: [],
    timer: 0,
    cd: [0, 0, 0, 0],
    safe: 0,
    revive: 0,
    kills: 0,
    damage: 0,
    deaths: 0,
    saves: 0,
    _token: randomUUID(),
    _input: idle(),
    _queued: {},
    _hits: 0,
    _age: 0,
    _dash: 0,
    _dir: 0,
    _offline: 0,
  }
}
export class Game implements World {
  mode: World["mode"] = "lobby"
  stage = 0
  wave = 0
  time = 0
  wait = 0
  host = ""
  portal = false
  players: Unit[] = []
  foes: Mob[] = []
  pets: Ally[] = []
  bolts: Shot[] = []
  warnings: Zone[] = []
  fx: FX[] = []
  private _id = 0
  constructor(public code: string) {}
  id() {
    return (++this._id).toString(36)
  }
  join(name: string, hero: Hero, token?: string) {
    const prev = this.players.find((p) => p._token === token && !p.online)
    if (prev) {
      prev.online = true
      prev._offline = 0
      return prev
    }
    if (this.mode !== "lobby") throw Error("Забег уже начался. Дождитесь нового лобби.")
    if (this.players.length >= capacity) throw Error("В лобби нет мест")
    if (!heroes.includes(hero) || typeof name !== "string" || !name.trim()) throw Error("Введите имя героя")
    const p = fresh(
      name
        .replace(/[\u0000-\u001f\u202a-\u202e<>]/g, "")
        .trim()
        .slice(0, 16),
      hero,
    )
    if (!p.name) throw Error("Введите имя героя")
    this.players.push(p)
    if (!this.host) this.host = p.id
    return p
  }
  disconnect(p: Unit, leave = false) {
    p.online = false
    p.ready = false
    p._input = idle()
    p._queued = {}
    p._offline = leave ? 0 : 30
    if (leave) this.remove(p)
  }
  remove(p: Unit) {
    this.players = this.players.filter((a) => a !== p)
    this.pets = this.pets.filter((a) => a.owner !== p.id)
    if (this.host === p.id) this.host = (this.players.find((a) => a.online) || this.players[0])?.id || ""
  }
  command(p: Unit, c: Command) {
    if (!p.online || !c) return
    if (c.type === "again" && p.id === this.host && (this.mode === "win" || this.mode === "loss")) {
      this.mode = "lobby"
      this.stage = this.wave = this.time = this.wait = 0
      this.clear()
      for (const a of this.players)
        Object.assign(a, fresh(a.name, a.hero), {
          id: a.id,
          _token: a._token,
          online: a.online,
          _offline: a._offline,
        })
      return
    }
    if (this.mode === "lobby") {
      if (c.type === "class" && heroes.includes(c.hero) && !p.ready) {
        p.hero = c.hero
        p.hp = p.max = classes[p.hero].hp
      }
      if (c.type === "ready") p.ready = c.value === true
      if (c.type === "start" && p.id === this.host && this.players.every((a) => a.ready && a.online)) {
        this.mode = "play"
        this.enter(0)
      }
      return
    }
    if (this.mode !== "play") return
    if (c.type === "choose" && p.options.includes(c.key)) this.choose(p, c.key)
    if (c.type === "input" && c.data) {
      const d = c.data
      if (![d.x, d.z, d.ax, d.az].every((v) => Number.isFinite(v) && Math.abs(v) < 1000)) return
      p._age = 0
      for (const key of ["fire", "q", "e", "dodge"] as const)
        if (d[key] === true && !p._input[key]) p._queued[key] = true
      p._input = {
        x: d.x,
        z: d.z,
        ax: d.ax,
        az: d.az,
        fire: d.fire === true,
        q: d.q === true,
        e: d.e === true,
        dodge: d.dodge === true,
        use: d.use === true,
      }
    }
  }
  clear() {
    this.foes = []
    this.warnings = []
    this.pets = []
    this.bolts = []
    this.fx = []
    this.portal = false
  }
  move(p: Pos, a: number, d: number) {
    bound(levels[this.stage], Object.assign(p, offset(p, a, d)))
  }
  enter(stage: number) {
    this.clear()
    this.stage = stage
    this.wave = 0
    this.wait = 1.6
    this.players.forEach((p, i) => {
      p.x = (i - (this.players.length - 1) / 2) * 1.6
      p.z = 0
      p.angle = -0.62
      p.hp = Math.min(p.max, p.hp + p.max * 0.5)
      p.safe = 2
      p.revive = 0
      p._dash = 0
      p.cd.fill(0)
      p._input = idle()
      p._queued = {}
    })
  }
  spawn(kind: Enemy, pos: Pos) {
    const max = Math.round(
      enemies[kind].hp * (1 + (this.players.length - 1) * (kind === "boss" ? 0.84 : 0.43)),
    )
    this.foes.push({
      ...bound(levels[this.stage], pos),
      kind,
      id: this.id(),
      angle: 0,
      hp: max,
      max,
      phase: 1,
      barrier: 0,
      freeze: 0,
      curse: 0,
      _cd: 0.8,
      _spell: 1.75,
      _pattern: 0,
      _tick: 0,
    })
    this.effect("spawn", pos, 1)
  }
  waveStart() {
    const level = levels[this.stage],
      list = [...level.waves[this.wave]]
    const camp = pointAt(level, level.camps[this.wave])
    if (!list.includes("boss")) {
      for (let i = 1; i < this.players.length; i++) list.push(list[i % list.length])
    }
    const columns = Math.min(4, list.length)
    list.forEach((k, i) => {
      const x = camp.x + ((i % columns) - (columns - 1) / 2) * 2.02
      const z = camp.z - Math.floor(i / columns) * 2 + (k === "bow" ? -2 : Math.random() * 1.4)
      this.spawn(k, k === "boss" ? camp : { x, z })
    })
  }
  effect(kind: string, p: Pos, r: number, extra: Partial<FX> = {}) {
    this.fx.push({ x: p.x, z: p.z, r, kind, ...extra })
  }
  offer(p: Unit) {
    if (p.xp < p.next || p.options.length || !p.hp) return
    p.xp -= p.next
    p.next += 19
    p.lv++
    p.options = roll(p.hero, p.build)
    p.timer = choiceTime
    p.hp = Math.min(p.max, p.hp + 20)
    p._dash = 0
    p._input = idle()
    p._queued = {}
    this.effect("level", p, 2)
  }
  choose(p: Unit, k: Perk) {
    p.build[k] = (p.build[k] || 0) + 1
    if (k === "heart") {
      p.max += 35
      p.hp += 35
    }
    p.timer = 0
    p.options = []
    p.safe = 1.15
    p._input = idle()
    p._queued = {}
    this.offer(p)
  }
  hurt(p: Unit, n: number) {
    if (p.safe > 0 || p.timer || !p.hp || !p.online) return
    n = Math.round(n * (p.hero === "knight" ? 0.8 : 1))
    p.hp = Math.max(0, p.hp - n)
    p.safe = 0.29
    this.effect("hurt", p, 0.5, { value: "−" + n })
    if (!p.hp) {
      p.deaths++
      this.effect("fall", p, 1.3)
    }
  }
  damage(p: Unit, m: Mob, n: number) {
    if (m.hp <= 0 || (m.kind === "boss" && !m._awake && distance(m, p) > 13.5)) return
    const crit = Math.random() < 0.05 + 0.12 * (p.build.crit || 0)
    n = Math.round(n * (1 + 0.2 * (p.build.fury || 0)) * (crit ? 2 : 1) * (m.curse > 0 ? 1.45 : 1))
    // Do not skip a phase when several spells hit on the same tick.
    const floor = m.kind === "boss" && m.phase < 3 ? Math.floor(m.max * (m.phase === 1 ? 0.68 : 0.34)) : 0
    const actual = Math.min(m.hp - floor, n)
    if (m.barrier || actual <= 0) return
    p.damage += actual
    m.hp -= actual
    this.effect(crit ? "crit" : "hit", m, 0.4, { value: String(n) })
    if (p.hp && p.build.leech) p.hp = Math.min(p.max, p.hp + actual * 0.06 * p.build.leech)
    if (!m.hp) {
      p.kills++
      this.effect("death", m, m.kind === "boss" ? 3 : 1)
      for (const a of this.players) {
        a.xp += enemies[m.kind].xp
        if (a.hero === "necro" && a.hp) a.hp = Math.min(a.max, a.hp + 4)
      }
    }
  }
  area(p: Unit, center: Pos, r: number, n: number, freeze = 0, skip?: Mob) {
    for (const m of this.foes)
      if (m !== skip && distance(m, center) <= r + (m.kind === "boss" ? 1 : 0.35)) {
        if (m.kind !== "boss") m.freeze = Math.max(m.freeze, freeze)
        this.damage(p, m, n)
      }
  }
  shot(p: Pos, owner: string, kind: Bolt["kind"], angle: number, power: number, through = 0) {
    const speed = kind === "danger" ? 7 : kind === "arrow" ? 22 : 15
    this.bolts.push({
      x: p.x,
      z: p.z,
      id: this.id(),
      kind,
      angle,
      _power: power,
      _owner: owner,
      _through: through,
      _hit: [],
      _speed: speed,
      _life: 24 / speed,
    })
  }
  zone(c: Pos, r: number, delay: number, kind: Warn["kind"], owner: string, power: number, inner = 0) {
    this.warnings.push({
      id: this.id(),
      x: c.x,
      z: c.z,
      r,
      inner,
      delay,
      time: delay,
      kind,
      _owner: owner,
      _power: power,
    })
  }
  attack(p: Unit, i: number) {
    const { hero, build: b, angle: a } = p,
      h = classes[hero],
      n = h.power
    const aim = offset(p, a, Math.min(11, Math.hypot(p._input.ax, p._input.az)))
    p.cd[i] = h.cd[i] * (i === 0 ? 1 : cooldown(p))
    this.effect("cast", p, i, { value: p.id, angle: a })
    const volley = (kind: Bolt["kind"], count: number, spread: number, power: number, pierce = 0) => {
      for (let j = 0; j < count; j++)
        this.shot(p, p.id, kind, a + (j - (count - 1) / 2) * spread, power, pierce)
    }
    if (hero === "knight") {
      const reach = 1 + 0.3 * (b.reach || 0)
      if (i === 0) {
        this.effect("slash", p, 3 * reach, { angle: a })
        for (const m of this.foes)
          if (
            distance(p, m) < 3 * reach + (m.kind === "boss" ? 1 : 0.2) &&
            (distance(p, m) < 1.25 || Math.cos(angleTo(p, m) - a) > 0.18)
          ) {
            this.damage(p, m, n)
            for (let j = 0; j < (b.echo || 0); j++) this.damage(p, m, n * 0.55)
          }
      } else if (i === 1) {
        this.effect("spin", p, 4.2 * reach)
        this.area(p, p, 4.2 * reach, n * 2.7)
        p.safe = 0.48
      } else {
        const from = { x: p.x, z: p.z }
        this.move(p, a, Math.min(5, distance(p, aim)))
        p.safe = 0.65
        this.effect("charge", from, 2.4, { to: { x: p.x, z: p.z } })
        this.area(p, p, 2.5 * reach, n * 2, 1.6)
      }
    } else if (hero === "mage") {
      if (i === 0) volley("fire", 1 + (b.twins || 0), 0.105, n * (++p._hits % 4 === 0 ? 2 : 1))
      if (i === 1) {
        this.area(p, p, 5, n * 1.6, 2)
        this.effect("ice", p, 5)
      }
      if (i === 2) this.zone(aim, 4, 0.65, "meteor", p.id, n * 3.6)
    } else if (hero === "archer") {
      if (i === 0) volley("arrow", 1 + (b.multi || 0), 0.115, n, 2 * (b.pierce || 0))
      if (i === 1) volley("arrow", 7, 0.21, 1.42 * n, 6)
      if (i === 2) {
        this.move(p, a, -3.6)
        p.safe = 0.72
        this.effect("wind", p, 2)
        const targets = this.foes.filter((m) => m.hp).sort((a, b) => distance(a, p) - distance(b, p))
        for (let j = 0; j < 3 && targets.length; j++)
          this.shot(p, p.id, "arrow", angleTo(p, targets[j % targets.length]) + 0.028 * (j - 1), n * 1.35, 1)
      }
    } else {
      if (i === 0) volley("dark", 1, 0, n)
      if (i === 1) {
        this.pets = this.pets.filter((v) => v.owner !== p.id)
        for (let j = 0; j < 2 + (b.army || 0); j++)
          this.pets.push({
            ...offset(p, (6.28 * j) / (2 + (b.army || 0)), 1),
            owner: p.id,
            id: this.id(),
            angle: 0,
            _ttl: 12,
            _cd: 0.3,
          })
        this.effect("soul", p, 2.4)
      }
      if (i === 2) {
        this.effect("soul", aim, 4.6)
        for (const m of this.foes)
          if (distance(aim, m) < 4.6) {
            m.curse = 5
            m._caster = p.id
            m._tick = 1
            this.damage(p, m, n * 1.3)
          }
      }
    }
  }
  updatePlayer(p: Unit, reviving: Set<string>) {
    p.safe = dec(p.safe)
    p.cd = p.cd.map(dec)
    p._age += dt
    if (p._age > 0.55) {
      p._input = idle()
      p._queued = {}
    }
    if (p.timer) {
      p.timer = dec(p.timer)
      if (!p.timer) this.choose(p, p.options[0])
      return
    }
    if (!p.hp || !p.online) return
    const d = { ...p._input, ...p._queued },
      dir = Math.atan2(d.x, d.z),
      moving = d.x || d.z
    p._queued = {}
    if (d.ax || d.az) p.angle = Math.atan2(d.ax, d.az)
    if (d.use) {
      const ally = nearest(
        p,
        this.players.filter((a) => a.online && !a.hp),
      )
      if (ally && distance(p, ally) < 2.5) {
        if (!reviving.has(ally.id)) ally.revive += dt
        reviving.add(ally.id)
        if (ally.revive >= reviveTime) {
          ally.hp = ally.max * 0.48
          ally.revive = 0
          ally.safe = 2.2
          p.saves++
          this.effect("level", ally, 2)
        }
        return
      }
      if (this.portal && distance(p, exitOf(levels[this.stage])) < 2.3 && this.stage < levels.length - 1) {
        this.enter(this.stage + 1)
        return
      }
    }
    if (d.dodge && !p.cd[3]) {
      p._dir = moving ? dir : p.angle
      p._dash = 0.18
      p.safe = 0.38
      p.cd[3] = (p.hero === "archer" ? 1.45 : 2.9) * cooldown(p)
      this.effect("wind", p, 1.2)
    }
    if (p._dash > 0) {
      this.move(p, p._dir, 17 * dt)
      p._dash = dec(p._dash)
      return
    }
    if (moving) this.move(p, dir, classes[p.hero].speed * (1 + 0.12 * (p.build.swift || 0)) * dt)
    if (d.q && !p.cd[1]) this.attack(p, 1)
    else if (d.e && !p.cd[2]) this.attack(p, 2)
    else if (d.fire && !p.cd[0]) this.attack(p, 0)
  }
  updateBolt(s: Shot) {
    Object.assign(s, offset(s, s.angle, s._speed * dt))
    s._life -= dt
    if (s.kind === "danger") {
      for (const p of this.players)
        if (p.hp && p.online && !p.timer && distance(p, s) < 0.74) {
          this.hurt(p, s._power)
          return false
        }
    } else {
      const p = this.players.find((a) => a.id === s._owner)
      if (!p) return false
      for (const m of this.foes) {
        if (!m.hp || s._hit.includes(m.id) || distance(m, s) > (m.kind === "boss" ? 1.45 : 0.85)) continue
        s._hit.push(m.id)
        this.damage(p, m, s._power)
        if (s.kind === "fire") {
          this.effect("fire", s, 2)
          this.area(p, s, 2, s._power * 0.55, 0, m)
          if (m.kind !== "boss" && Math.random() < (p.build.frost || 0) * 0.25) m.freeze = 1.5
          if (p.build.chain) {
            let prev = m
            const seen = new Set([m])
            for (let i = 0; i < 3; i++) {
              const next = nearest(
                prev,
                this.foes.filter((x) => x.hp && !seen.has(x)),
              )
              if (!next || distance(prev, next) > 5) break
              this.effect("bolt", prev, 0.3, { to: { x: next.x, z: next.z } })
              seen.add(next)
              prev = next
              this.damage(p, next, s._power * 0.55 * p.build.chain)
            }
          }
        }
        if (s.kind === "arrow" && p.build.boom) {
          this.effect("fire", s, 2)
          this.area(p, s, 2, s._power * 0.6 * p.build.boom, 0, m)
        }
        if (--s._through < 0) return false
      }
    }
    return (
      s._life > 0 &&
      Math.abs(s.x - center(levels[this.stage], s.z)) < halfWidth(levels[this.stage], s.z) + 1 &&
      s.z >= -levels[this.stage].length - 4 &&
      s.z < 6
    )
  }
  boss(m: Mob, targets: Unit[]) {
    const phase = m.hp > m.max * 0.68 ? 1 : m.hp > m.max * 0.34 ? 2 : 3
    if (m.phase < phase) {
      m.phase++
      m.barrier = 1.75
      m._pattern = m.phase - 1
      this.effect("rain", m, 4)
      for (let j = 0; j < m.phase; j++)
        this.spawn(m.phase === 3 ? "bow" : "wolf", offset(m, (j * 6.28) / m.phase, 7))
      m._spell = 0.7
    }
    m.barrier = dec(m.barrier)
    m._spell = dec(m._spell)
    if (m._spell) return
    m._spell = 4.8 - 0.65 * m.phase
    const mode = m._pattern++ % m.phase
    if (mode === 0) {
      for (const a of targets) this.zone(a, 2.7, 1.38, "rain", m.id, 32)
    } else if (mode === 1) {
      this.zone(m, 11, 1.65, "ring", m.id, 34, 3.8)
    } else {
      this.zone(m, 2, 1.08, "nova", m.id, 19)
      for (const a of targets) this.zone(a, 3.2, 1.35, "rain", m.id, 30)
    }
  }
  updateMob(m: Mob, targets: Unit[]) {
    if (!m.hp) return
    if (m.curse) {
      m.curse = dec(m.curse)
      m._tick = dec(m._tick)
      if (!m._tick) {
        m._tick = 1
        const owner = this.players.find((p) => p.id === m._caster && p.build.plague)
        if (owner) {
          this.area(owner, m, 2.2, 12 * owner.build.plague!)
          this.effect("soul", m, 2.2)
        }
      }
    }
    m.freeze = dec(m.freeze)
    if (!m.hp || m.freeze || !targets.length) return
    const t = nearest(m, targets)!,
      d = distance(m, t),
      a = angleTo(m, t),
      h = enemies[m.kind]
    if (!m._awake) {
      if (d > 13.5 && m.hp === m.max) return
      m._awake = true
    }
    m.angle = a
    m._cd = dec(m._cd)
    if (m.kind === "boss") this.boss(m, targets)
    const winding = this.warnings.some((w) => w._owner === m.id && (w.kind === "smash" || w.kind === "claw"))
    if (!winding && d > h.range * 0.8) this.move(m, a, dt * h.speed * (m.curse ? 0.55 : 1))
    if (d <= h.range && !m._cd) {
      m._cd = h.cd
      if (m.kind === "bow") this.shot(m, m.id, "danger", a, h.power)
      else {
        const big = m.kind === "boss" || m.kind === "elite"
        this.zone(
          big ? m : offset(m, a, 0.65),
          big ? h.range + 0.48 : 1.35,
          big ? 0.87 : 0.43,
          big ? "smash" : "claw",
          m.id,
          h.power,
        )
      }
    }
    for (const other of this.foes) {
      if (other === m || !other.hp) continue
      const gap = m.kind === "boss" || other.kind === "boss" ? 2 : 1.04
      const d = distance(m, other)
      if (d < gap) this.move(m, angleTo(other, m), (gap - d) * 0.27)
    }
  }
  updateZone(w: Zone) {
    w.time = dec(w.time)
    if (
      w.kind !== "meteor" &&
      !this.foes.some((m) => m.id === w._owner && m.hp && (!m.freeze || w.kind === "rain"))
    )
      return false
    if (w.time > 0) return true
    this.effect(w.kind, w, w.r)
    if (w.kind === "nova") {
      for (let j = 0; j < 12; j++) this.shot(w, w._owner, "danger", (j * 6.28) / 12, w._power)
    } else if (w.kind === "meteor") {
      const owner = this.players.find((p) => p.id === w._owner)
      if (owner) this.area(owner, w, w.r, w._power)
    } else
      for (const p of this.players) {
        const d = distance(w, p)
        if (d <= w.r && d >= w.inner) this.hurt(p, w._power)
      }
    return false
  }
  tick() {
    for (const p of [...this.players]) if (!p.online && (p._offline -= dt) <= 0) this.remove(p)
    if (!this.players.some((a) => a.online)) return
    if (this.mode !== "play") return
    this.time += dt
    if (this.wait > 0) {
      this.wait = dec(this.wait)
      if (!this.wait) this.waveStart()
    }
    const reviving = new Set<string>()
    for (const p of this.players) this.updatePlayer(p, reviving)
    for (const p of this.players) if (!reviving.has(p.id)) p.revive = 0
    this.pets = this.pets.filter((s) => {
      const p = this.players.find((a) => a.id === s.owner)
      if (!p || (s._ttl -= dt) <= 0) return false
      const t = nearest(
        s,
        this.foes.filter((m) => m.hp),
      )
      if (t && p.hp && p.online && !p.timer) {
        s.angle = angleTo(s, t)
        s._cd = dec(s._cd)
        if (distance(s, t) > 1.38) this.move(s, s.angle, dt * 6.5)
        else if (!s._cd) {
          s._cd = 0.78
          this.damage(p, t, 14 * (1 + 0.5 * (p.build.bone || 0)))
          this.effect("slash", s, 1.4, { angle: s.angle })
        }
      }
      return true
    })
    this.bolts = this.bolts.filter((s) => this.updateBolt(s))
    const targets = this.players.filter((p) => p.hp && p.online && !p.timer)
    for (const m of this.foes) this.updateMob(m, targets)
    this.warnings = this.warnings.filter((w) => this.updateZone(w))
    this.foes = this.foes.filter((m) => m.hp > 0)
    const level = levels[this.stage]
    if (!this.players.some((p) => p.hp && p.online)) {
      this.mode = "loss"
      return
    }
    if (!this.wait && !this.portal) {
      if (level.waves[this.wave].includes("boss") && !this.foes.some((m) => m.kind === "boss")) {
        this.mode = "win"
        return
      }
      if (!this.foes.length) {
        this.bolts = []
        this.warnings = []
        if (this.wave + 1 < level.waves.length) {
          this.wave++
          this.wait = level.camps[this.wave] === level.camps[this.wave - 1] ? 2.3 : 0.36
        } else {
          this.portal = true
          this.effect("level", exitOf(level), 2)
        }
      }
    }
    for (const p of this.players) this.offer(p)
  }
}
