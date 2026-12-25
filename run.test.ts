import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { WebSocket } from "ws"
import { setImmediate as yieldIO } from "node:timers/promises"
import { attach } from "../server/network"
import { distance, idle, type World, type Reply, type Command, type Join, tickRate } from "../shared/state"
import { exitOf, levels, pointAt } from "../shared/config/levels"
import { heroes, type Hero } from "../shared/config/classes"
import { Game } from "../server/game"

async function harness() {
  const http = createServer(),
    server = attach(http, true)
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok))
  const url = "ws://127.0.0.1:" + (http.address() as { port: number }).port + "/ws"
  async function connect(hero: Hero, code = "", token = "") {
    const socket = new WebSocket(url, { origin: process.env.PUBLIC_ORIGIN })
    const client = {
      socket,
      id: "",
      token: "",
      code: "",
      error: "",
      s: null as unknown as World,
      send: (m: Command | Join) => socket.send(JSON.stringify(m)),
    }
    socket.on("message", (raw) => {
      const r: Reply = JSON.parse(raw.toString())
      if (r.type === "welcome") Object.assign(client, r)
      if (r.type === "state") client.s = r.state
      if (r.type === "error") client.error = r.message
    })
    await new Promise<void>((ok) => socket.once("open", ok))
    client.send({ type: "join", hero, code, token, name: hero })
    for (let i = 0; i < 100 && !client.id && !client.error; i++) await yieldIO()
    assert.ok(client.id || client.error)
    return client
  }
  async function advance(ticks = 4) {
    await yieldIO()
    await yieldIO()
    for (let i = 0; i < ticks; i++) server.step()
    await yieldIO()
    await yieldIO()
  }
  return {
    connect,
    advance,
    close() {
      server.close()
      http.close()
    },
  }
}
for (const party of [["mage"], heroes] as Hero[][])
  test("WebSocket • " + party.join(", "), async (t) => {
    // Reproducible formations, perks and critical hits. The production server uses live randomness.
    let seed = 20260915
    t.mock.method(Math, "random", () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    const { connect, advance, close } = await harness()
    t.after(close)
    const host = await connect(party[0]),
      team = [host]
    for (const hero of party.slice(1)) team.push(await connect(hero, host.code))
    await advance()
    assert.equal(host.s.players.length, party.length)
    assert.ok(!JSON.stringify(host.s).includes(host.token))
    if (party.length === 4) assert.ok((await connect("mage", host.code)).error)
    host.send({ type: "start" })
    await advance()
    assert.equal(host.s.mode, "lobby")
    async function start() {
      for (const a of team) a.send({ type: "ready", value: true })
      await advance()
      host.send({ type: "start" })
      await advance()
      assert.equal(host.s.mode, "play")
    }
    await start()
    const traveled = new Map<number, number>()
    const seen = new Set<number>(),
      phases = new Set<number>(),
      waves = new Set<number>()
    let choices = 0
    for (let i = 0; i < 4500 && String(host.s.mode) === "play"; i++) {
      const s = host.s
      seen.add(s.stage)
      traveled.set(s.stage, Math.max(traveled.get(s.stage) || 0, ...s.players.map((p) => -p.z)))
      if (s.stage === 3) waves.add(s.wave)
      const boss = s.foes.find((m) => m.kind === "boss")
      if (boss) phases.add(boss.phase)
      for (const a of team) {
        const p = s.players.find((p) => p.id === a.id)!
        if (!p.hp) continue
        if (p.options.length) {
          assert.equal(new Set(p.options).size, 3)
          const order = ["twins", "chain", "multi", "boom", "leech", "fury", "crit", "heart"]
          const key = [...p.options].sort(
            (a, b) => ((order.indexOf(a) + 11) % 12) - ((order.indexOf(b) + 11) % 12),
          )[0]
          a.send({ type: "choose", key })
          choices++
          continue
        }
        const dead = s.players.find((b) => !b.hp)
        const target =
          dead ||
          (s.portal
            ? exitOf(levels[s.stage])
            : [...s.foes].sort((a, b) => distance(a, p) - distance(b, p))[0])
        if (!target) continue
        const ax = target.x - p.x,
          az = target.z - p.z,
          d = Math.hypot(ax, az) || 0.001
        const use = !!dead || s.portal
        const desired = use ? 1 : p.hero === "knight" ? 1.9 : 6.5
        const run =
          use || p.hero === "knight" ? (d > desired ? 1 : 0) : Math.max(-1, Math.min(1, d - desired))
        const side = !use && p.hero !== "knight" && d < 11 ? 0.83 : 0
        let x = (ax * run + az * side) / d,
          z = (az * run - ax * side) / d
        const danger = s.warnings.find(
          (w) => w.kind !== "meteor" && distance(w, p) < w.r + 0.6 && distance(w, p) >= w.inner,
        )
        if (danger && !use) {
          x = p.x - danger.x || 0.1
          z = p.z - danger.z || 0.05
          if (danger.inner && distance(p, danger) < 7) {
            x = -x
            z = -z
          }
        }
        a.send({
          type: "input",
          data: {
            x,
            z,
            ax,
            az,
            fire: !use,
            q: !use && (p.hero === "necro" || d < 5),
            e: !use && (p.hero === "knight" ? d > 3 : d < 11),
            dodge: !!danger && danger.time < 0.33,
            use,
          },
        })
      }
      await advance()
    }
    console.log(
      "Итог",
      host.s.mode,
      Math.round(host.s.time) + " с",
      host.s.players.map((p) => [p.hero, p.lv, p.kills, p.deaths, p.damage]),
      choices,
    )
    assert.equal(host.s.mode, "win")
    assert.equal(seen.size, levels.length)
    levels.forEach((level, i) => assert.ok(traveled.get(i)! >= level.length - (level.boss ? 32 : 4)))
    assert.equal(waves.size, levels[3].waves.length)
    assert.equal(phases.size, 3)
    assert.ok(choices > 0)
    for (const a of team) assert.equal(a.s.mode, "win")
    host.send({ type: "again" })
    await advance()
    assert.equal(host.s.mode, "lobby")
    assert.equal(host.s.players[0].lv, 1)
    await start()
    for (let i = 0; i < 1400 && String(host.s.mode) === "play"; i++) await advance(6)
    assert.equal(String(host.s.mode), "loss")
    host.send({ type: "again" })
    await advance()
    assert.equal(String(host.s.mode), "lobby")
  })
test("Возвращение в комнату и смена ведущего", async (t) => {
  const h = await harness()
  t.after(h.close)
  const a = await h.connect("mage"),
    b = await h.connect("knight", a.code)
  a.socket.terminate()
  await h.advance(8)
  const c = await h.connect("mage", a.code, a.token)
  assert.equal(a.id, c.id)
  c.send({ type: "leave" })
  await h.advance()
  assert.equal(b.s.host, b.id)
})
test("Сервер ограничивает ввод, защищает выбор и поднимает союзника", () => {
  const g = new Game("TEST"),
    p = g.join("1", "knight"),
    q = g.join("2", "mage")
  p.ready = q.ready = true
  g.command(p, { type: "start" })
  const start = p.x
  g.command(p, { type: "input", data: { ...idle(), x: 900, z: 900 } })
  g.tick()
  assert.ok(p.x - start < 0.2)
  q.xp = q.next
  g.tick()
  g.command(q, { type: "choose", key: "army" })
  assert.equal(q.options.length, 3)
  g.hurt(q, 1000)
  assert.ok(q.hp)
  for (let i = 0; i < tickRate * 10 + 2; i++) g.tick()
  assert.equal(q.options.length, 0)
  assert.ok(g.foes.length)
  assert.equal(Object.keys(q.build).length, 1)
  q.safe = 0
  g.hurt(q, 1000)
  assert.equal(q.hp, 0)
  for (let i = 0; i < 60; i++) {
    g.command(p, { type: "input", data: { ...idle(), use: true } })
    g.tick()
  }
  assert.ok(q.hp > 0)
  assert.equal(p.saves, 1)
})
test("Кольцо оставляет центр безопасным, фазы нельзя пропустить", () => {
  const g = new Game("TEST"),
    p = g.join("1", "mage")
  p.ready = true
  g.command(p, { type: "start" })
  g.enter(levels.length - 1)
  g.wave = levels.at(-1)!.waves.length - 1
  Object.assign(p, pointAt(levels.at(-1)!, levels.at(-1)!.camps.at(-1)! - 8))
  for (let i = 0; i < 60; i++) g.tick()
  const boss = g.foes[0]
  g.damage(p, boss, 1e6)
  g.tick()
  assert.equal(boss.phase, 2)
  const hp = boss.hp
  g.damage(p, boss, 1e6)
  assert.equal(boss.hp, hp)
  for (let i = 0; i < 30; i++) g.tick()
  const ring = g.warnings.find((w) => w.kind === "ring")!
  assert.ok(ring.inner > 0)
  p.safe = 0
  p.x = ring.x
  p.z = ring.z
  ring.time = 0.01
  const life = p.hp
  g.updateZone(ring)
  assert.equal(p.hp, life)
  ring.time = 0.01
  p.z += ring.inner + 1
  g.updateZone(ring)
  assert.ok(p.hp < life)
})
test("Каждый класс применяет базовую атаку и оба умения", () => {
  for (const hero of heroes) {
    const g = new Game("TEST"),
      p = g.join("Тест", hero)
    g.spawn("imp", { x: 0, z: -2 })
    const victim = g.foes[0]
    g.attack(p, 0)
    if (hero === "knight") assert.ok(victim.hp < victim.max)
    else assert.ok(g.bolts.length)
    g.attack(p, 1)
    g.attack(p, 2)
    assert.ok(p.cd.slice(0, 3).every((n) => n > 0))
    if (hero === "mage") {
      assert.ok(victim.freeze)
      assert.ok(g.warnings.length)
    }
    if (hero === "necro") {
      assert.equal(g.pets.length, 2)
      assert.ok(victim.curse)
    }
    if (hero === "archer") assert.ok(g.bolts.length >= 8)
    if (hero === "knight") assert.ok(p.safe)
  }
})
test("Короткое нажатие между двумя тактами сервера не пропадает", () => {
  const g = new Game("TEST"),
    p = g.join("Стрела", "archer")
  p.ready = true
  g.command(p, { type: "start" })
  g.command(p, { type: "input", data: { ...idle(), q: true } })
  g.command(p, { type: "input", data: idle() })
  g.tick()
  assert.ok(p.cd[1] > 0)
  assert.equal(g.bolts.length, 7)
})
test("Маршруты имеют разные входы, позиции отрядов и выходы", () => {
  assert.equal(levels.length, 5)
  for (const [stage, l] of levels.entries()) {
    assert.equal(l.waves.length, l.camps.length)
    assert.ok(l.length >= 90)
    assert.ok(l.camps.every((n, i) => n >= 0 && n <= l.length && (!i || n >= l.camps[i - 1])))
    const game = new Game("TRAIL")
    const p = game.join("Проводник", "knight")
    game.enter(stage)
    for (let i = 0; i < 200; i++) game.move(p, Math.PI, 1)
    assert.equal(p.z, -l.length - 3)
    assert.ok(distance(p, exitOf(l)) < 10)
    for (let i = 0; i < 200; i++) game.move(p, 0, 1)
    assert.equal(p.z, 5)
  }
})
