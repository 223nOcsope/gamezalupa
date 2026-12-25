import "./style.css"
import * as T from "three"
import { classes, heroes, type Hero } from "../shared/config/classes"
import { capacity, type World, type Command, type Join, type Reply } from "../shared/state"
import { Studio } from "./studio"
import { Battle } from "./battle"
import { play, sound, toggle, unlock } from "./sound"
import { art, icon, escape } from "./icons"
import { strings as l, translate } from "./locale"
const el = (s: string) => document.querySelector<HTMLElement>(s)!
const panel = el("#panel"),
  menu = el("#menu"),
  pick = el("#pick"),
  drag = el("#drag"),
  dialog = document.querySelector("dialog")!
const canvas = document.querySelector("canvas")!
let renderer: T.WebGLRenderer
const probe = document.createElement("canvas").getContext("webgl2")
const debug = probe?.getExtension("WEBGL_debug_renderer_info")
const software = !!(
  debug &&
  probe &&
  /swiftshader|llvmpipe|software/i.test(probe.getParameter(debug.UNMASKED_RENDERER_WEBGL))
)
probe?.getExtension("WEBGL_lose_context")?.loseContext()
try {
  renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !software,
    powerPreference: "high-performance",
  })
} catch (e) {
  dialog.innerHTML =
    "<h2>Нужен WebGL 2</h2>Включите аппаратное ускорение в браузере или попробуйте другой браузер."
  dialog.showModal()
  throw e
}
const studio = new Studio()
let me = "",
  token = "",
  ws: WebSocket | undefined,
  world: World | undefined,
  signature = "",
  connecting = false,
  notice = 0
let code = (new URLSearchParams(location.search).get("room") || "").trim().toUpperCase().slice(0, 6)
let hero: Hero = heroes.find((h) => h === localStorage.hero) || "knight",
  nick: string = localStorage.nick || ""
const send = (c: Command | Join) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(c))
}
const battle = new Battle(send)
let ping = 0,
  frames = 0,
  sample = performance.now()
const meter = document.createElement("output")
meter.id = "meter"
meter.hidden = true
document.body.append(meter)
setInterval(() => {
  if (!meter.hidden && world && !document.hidden) send({ type: "ping", stamp: performance.now() })
}, 1000)
function toast(msg: string) {
  const box = el("#toast")
  box.textContent = translate(msg)
  box.classList.add("visible")
  clearTimeout(notice)
  notice = window.setTimeout(() => box.classList.remove("visible"), 2700)
}
let quality = software ? 0.7 : 1.55
function resize() {
  const w = innerWidth,
    h = innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio, menu.hidden ? quality : Math.max(1, quality), 2050 / w))
  renderer.setSize(w, h, false)
  if (menu.hidden) battle.resize(w, h)
  else studio.resize(w, h)
}
window.addEventListener("resize", resize)
function nav() {
  el("nav").innerHTML =
    '<button data-act="help" title="Управление">' +
    icon("book") +
    "<span>" +
    l.help +
    '</span></button><button data-act="sound" title="' +
    (sound ? translate("Выключить") : translate("Включить")) +
    ' звук">' +
    icon(sound ? "sound" : "mute") +
    '</button><button data-act="full" title="На весь экран">' +
    icon("full") +
    "</button>"
}
function show(content: string) {
  battle.resetInput()
  dialog.innerHTML =
    '<button class="close" title="Закрыть" data-act="close">' + icon("x") + "</button>" + content
  dialog.showModal()
}
function help() {
  show(
    "<h2>" +
      l.help +
      "</h2>" +
      l.controls.map(([k, d]) => '<div class="control"><kbd>' + k + "</kbd>" + d + "</div>").join("") +
      '<p class="muted" style="margin-top:1rem">Красные зоны предупреждают об атаке. При выборе улучшения вы защищены 10 секунд. Игра идёт, пока меню открыто.</p>' +
      (world ? '<button class="link" data-act="leave">Покинуть комнату</button>' : ""),
  )
}
function controls() {
  const user = world?.players.find((p) => p.id === me)
  const lock = user?.ready || connecting
  const arrow = (f: boolean) =>
    '<button class="cycle" ' +
    (lock ? "disabled" : "") +
    ' data-act="' +
    (f ? "next" : "prev") +
    '" title="' +
    (f ? translate("Следующий") : translate("Предыдущий")) +
    ' герой">' +
    icon(f ? "right" : "left") +
    "</button>"
  pick.innerHTML =
    '<div class="caption">' +
    l.choose +
    '</div><div class="picks">' +
    arrow(false) +
    heroes
      .map(
        (h) =>
          '<button class="tile ' +
          (hero === h ? "on" : "") +
          '" aria-pressed="' +
          (hero === h) +
          '" ' +
          (lock ? "disabled" : "") +
          ' data-hero="' +
          h +
          '">' +
          art(h) +
          "<strong>" +
          classes[h].name +
          "</strong>" +
          (hero === h ? "<em>" + icon("check") + "</em>" : "") +
          "</button>",
      )
      .join("") +
    arrow(true) +
    "</div>"
  void studio.select(hero)
  el("#showcase").classList.toggle("joined", !!world)
}
function stats() {
  const h = classes[hero]
  return (
    '<div class="stats">' +
    [h.hp, h.power, h.speed]
      .map(
        (v, i) =>
          "<div>" +
          icon(i === 0 ? "heart" : i === 1 ? "sword" : "speed") +
          "<b>" +
          String(v).replace(".", ",") +
          "</b><small>" +
          l.stats[i] +
          "</small></div>",
      )
      .join("") +
    "</div>"
  )
}
function choose() {
  controls()
  const h = classes[hero]
  panel.innerHTML = `<div class="title"><div><h1>${h.name}</h1><div class="role">${icon("rune")}${h.role}</div></div><svg class="sigil" viewBox="0 0 64 64" fill="none" stroke="#e8bd73"><path d="M32 2 58 32 32 62 6 32Z M32 9 52 32 32 55 12 32Z" opacity=".7"/><path d="M3 32h7m44 0h7M32 1v6m0 50v6" stroke-width="2"/><g transform="translate(15 15) scale(1.42)">${icon(hero === "knight" ? "sword" : hero === "archer" ? "speed" : "rune").replace("class=", 'width="24" height="24" class=')}</g></svg></div>
 ${stats()}<div class="caption">${l.skills}</div>
 <div class="skills">${h.skills.map(([s, d], i) => '<div class="skill">' + art(hero, i) + "<div><strong>" + s + "<kbd>" + l.keys[i] + "</kbd></strong><p>" + d + "</p></div></div>").join("")}</div>
 <form><label class="entry">${icon("user")}<input id="nick" autocomplete="nickname" aria-label="Никнейм" maxlength="16" placeholder="${l.nick}"><button type="button" data-act="random" title="Случайное имя">${icon("dice")}</button></label>
 <button class="primary" ${connecting ? "disabled" : ""}>${icon("people")}${connecting ? translate("Подключение…") : code ? l.join + " · " + escape(code) : l.create}</button>
 <button class="link" type="button" data-act="${code ? "home" : "code"}">${icon(code ? "left" : "link")}${code ? translate("Создать своё лобби") : l.byCode}</button></form>`
  const input = document.querySelector<HTMLInputElement>("#nick")!
  input.value = nick
  input.oninput = () => (nick = input.value)
  panel.querySelector("form")!.onsubmit = (e) => {
    e.preventDefault()
    if (connecting) return
    if (!nick.trim()) {
      input.focus()
      toast(translate("Введите никнейм или нажмите на кубик"))
      return
    }
    localStorage.nick = nick.trim()
    connect()
  }
  resize()
}
function lobby(s: World) {
  const p = s.players.find((a) => a.id === me)!
  hero = p.hero
  controls()
  const host = s.host === me,
    all = s.players.every((a) => a.ready && a.online)
  panel.innerHTML = `<div class="title"><h1>${l.lobby}</h1><button class="code" data-act="invite">${s.code} ${icon("copy")}</button></div>
 <p class="muted">Участники · ${s.players.length} из ${capacity}</p>
 <div class="members">${Array.from({ length: capacity }, (_, i) => {
   const a = s.players[i]
   return a
     ? `<div class="person">${art(a.hero)}<div><b>${a.id === s.host ? icon("crown") : ""}${escape(a.name)}${a.id === me ? " (вы)" : ""}</b><small>${classes[a.hero].name}</small></div><small class="${a.ready ? "yes" : ""}">${!a.online ? translate("Нет связи") : a.ready ? translate("Готов") : translate("В лобби")}</small></div>`
     : '<div class="person free">' + icon("user") + "Свободное место</div>"
 }).join("")}</div>
 <button class="outline" data-act="invite">${icon("link")}Скопировать приглашение</button>
 <button class="${host && p.ready ? "outline" : "primary"}" data-act="ready">${icon(p.ready ? "x" : "check")}${p.ready ? l.cancel : l.ready}</button>
 ${host && p.ready ? '<button class="primary" data-act="start" ' + (all ? "" : "disabled") + ">" + icon("play") + l.start + "</button>" : ""}
 <p class="center muted">${host ? (s.players.length === 1 ? translate("Можно начать одному или позвать друзей") : all ? translate("Отряд готов к бою") : translate("Дождитесь готовности отряда")) : p.ready ? translate("Ожидаем старта от ведущего") : translate("Выберите героя и подтвердите готовность")}</p>
 <button class="link" data-act="leave">${icon("exit")}${l.leave}</button>`
  resize()
}
function update(s: World) {
  const prev = world
  world = s
  if (s.mode === "lobby") {
    const sig = JSON.stringify([s.players, s.host])
    if (sig !== signature || prev?.mode !== "lobby") {
      signature = sig
      document.body.classList.remove("playing")
      menu.hidden = false
      el("#sky").hidden = false
      battle.clear()
      lobby(s)
    }
  } else {
    if (!menu.hidden) {
      dialog.close()
      menu.hidden = true
      el("#sky").hidden = true
      document.body.classList.add("playing")
      window.scrollTo(0, 0)
      resize()
    }
    battle.update(s, me)
  }
}
function home() {
  if (ws) {
    send({ type: "leave" })
    ws.close()
    ws = undefined
  }
  connecting = false
  sessionStorage.removeItem("resume")
  code = token = me = signature = ""
  world = undefined
  history.replaceState(null, "", "/")
  dialog.close()
  battle.clear()
  document.body.classList.remove("playing")
  menu.hidden = false
  el("#sky").hidden = false
  choose()
}
let attempts = 0
function connect() {
  connecting = true
  if (!world) choose()
  const sock = (ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws",
  ))
  sock.onopen = () => send({ type: "join", code, name: nick, hero, token })
  sock.onmessage = (e) => {
    if (sock !== ws) return
    const r = JSON.parse(e.data) as Reply
    if (r.type === "pong") {
      ping = Math.round(performance.now() - r.stamp)
      return
    }
    if (r.type === "welcome") {
      attempts = 0
      connecting = false
      token = r.token
      code = r.code
      me = r.id
      history.replaceState(null, "", "/?room=" + code)
      sessionStorage.resume = JSON.stringify({ code, token })
    } else if (r.type === "error") {
      toast(r.message)
      if (!world || connecting) home()
    } else update(r.state)
  }
  sock.onclose = () => {
    if (sock !== ws) return
    if (token && attempts++ < 12) {
      toast(translate("Восстанавливаем соединение…"))
      window.setTimeout(() => {
        if (sock === ws) connect()
      }, 1200)
    } else {
      toast(translate("Нет связи с сервером"))
      home()
    }
  }
}
function change(next: Hero) {
  if (connecting || world?.players.find((a) => a.id === me)?.ready) return
  localStorage.hero = next
  if (world) send({ type: "class", hero: next })
  else {
    hero = next
    choose()
  }
}
document.addEventListener("pointerdown", unlock)
document.addEventListener("click", async (e) => {
  const b = (e.target as Element).closest("button")
  if (!b) return
  if (b.dataset.act !== "sound") play("select")
  if (b.dataset.hero) change(b.dataset.hero as Hero)
  const a = b.dataset.act
  if (a === "next" || a === "prev") change(heroes[(heroes.indexOf(hero) + (a === "next" ? 1 : 3)) % 4])
  if (a === "random") {
    nick =
      [
        translate("Кедр"),
        translate("Руна"),
        translate("Ворон"),
        translate("Астра"),
        translate("Уголёк"),
        translate("Мистраль"),
        translate("Гром"),
        translate("Искра"),
        translate("Туман"),
        translate("Рысь"),
      ][Math.floor(Math.random() * 10)] + Math.floor(10 + Math.random() * 90)
    ;(el("#nick") as HTMLInputElement).value = nick
  }
  if (a === "code") {
    show(
      '<h2>Код лобби</h2><form><label class="entry"><input placeholder="6 символов" maxlength="6" minlength="6" required autofocus></label><button class="primary">Продолжить</button></form>',
    )
    dialog.querySelector("form")!.onsubmit = (e) => {
      e.preventDefault()
      code = dialog.querySelector("input")!.value.trim().toUpperCase()
      dialog.close()
      choose()
      el("#nick").focus()
    }
  }
  if (a === "home" || a === "leave") home()
  if (a === "ready") send({ type: "ready", value: !world?.players.find((p) => p.id === me)?.ready })
  if (a === "start" || a === "again") send({ type: a })
  if (a === "invite") {
    try {
      await navigator.clipboard.writeText(location.href)
      toast(translate("Ссылка-приглашение скопирована"))
    } catch {
      show('<h2>Ссылка на лобби</h2><label class="entry"><input readonly></label>')
      const input = dialog.querySelector("input")!
      input.value = location.href
      input.select()
    }
  }
  if (a === "help") help()
  if (a === "close") dialog.close()
  if (a === "sound") {
    toggle()
    nav()
  }
  if (a === "full") {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast(translate("Полноэкранный режим недоступен"))
    }
  }
})
window.addEventListener("keydown", (e) => {
  if (dialog.open || e.target instanceof HTMLInputElement || e.repeat) return
  if (e.code === "F3") {
    e.preventDefault()
    meter.hidden = !meter.hidden
    sample = performance.now()
    frames = 0
  }
  if (e.code === "Escape") {
    e.preventDefault()
    help()
  }
  if (!menu.hidden && ["ArrowLeft", "ArrowRight"].includes(e.code))
    change(heroes[(heroes.indexOf(hero) + (e.code === "ArrowRight" ? 1 : 3)) % 4])
})
drag.addEventListener(
  "wheel",
  (e) => {
    if (innerHeight > innerWidth) return
    e.preventDefault()
    studio.magnification = T.MathUtils.clamp(studio.magnification - e.deltaY * 0.00043, 0.71, 1.08)
    resize()
  },
  { passive: false },
)
drag.onpointerdown = (e) => drag.setPointerCapture(e.pointerId)
drag.onpointermove = (e) => {
  if (drag.hasPointerCapture(e.pointerId)) studio.angle += e.movementX * 0.013
}
nav()
choose()
if (code && sessionStorage.resume) {
  const stored = JSON.parse(sessionStorage.resume)
  if (stored.code === code) {
    token = stored.token
    connect()
  }
}
let last = performance.now(),
  slow = 0,
  fast = 0
renderer.setAnimationLoop((ms) => {
  if (document.hidden || (!menu.hidden && ms - last < 30)) return
  const dt = Math.min(0.12, (ms - last) / 1000)
  last = ms
  if (!meter.hidden) {
    frames++
    if (ms - sample > 1000) {
      meter.textContent =
        Math.round((1000 * frames) / (ms - sample)) +
        " FPS · " +
        canvas.width +
        " × " +
        canvas.height +
        (world ? " · " + ping + " мс" : "")
      sample = ms
      frames = 0
    }
  }
  // Reduce fill rate on integrated GPUs and software WebGL.
  slow = menu.hidden ? Math.max(0, slow + (dt > 0.043 ? 1 : -1)) : 0
  fast = menu.hidden && dt < 0.023 ? fast + 1 : 0
  if (fast > 240 && quality < Math.min(1.55, devicePixelRatio)) {
    quality = Math.min(1.55, quality + 0.12)
    fast = 0
    resize()
  }
  if (menu.hidden && slow >= 20 && quality > 0.5) {
    quality = Math.max(0.5, renderer.getPixelRatio() * 0.78)
    slow = 0
    resize()
  }
  if (menu.hidden) battle.draw(renderer, ms / 1000, dt)
  else studio.draw(renderer, ms / 1000, dt)
})
