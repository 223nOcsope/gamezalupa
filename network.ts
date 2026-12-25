import { randomInt } from "node:crypto"
import type { Server } from "node:http"
import { WebSocketServer, WebSocket } from "ws"
import { tickRate, type Join, type Command, type Reply } from "../shared/state"
import { Game } from "./game"

function serialize(key: string, v: unknown) {
  if (key.startsWith("_")) return undefined
  return typeof v === "number" ? Math.round(v * 1000) / 1000 : v
}
export function attach(server: Server, manual = false) {
  const rooms = new Map<string, Game>()
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 2048, perMessageDeflate: false })
  const peers = new Map<WebSocket, { game: Game; p: Game["players"][number] }>()
  wss.on("connection", (ws, req) => {
    if (process.env.PUBLIC_ORIGIN && req.headers.origin !== process.env.PUBLIC_ORIGIN) {
      ws.close(1008)
      return
    }
    let rate = 0,
      start = frame,
      alive = true
    const send = (r: Reply) => ws.send(JSON.stringify(r))
    const ping = setInterval(() => {
      if (!alive || (!peers.has(ws) && Date.now() - connected > 30000)) return ws.terminate()
      alive = false
      ws.ping()
    }, 15000)
    const connected = Date.now()
    ws.on("pong", () => (alive = true))
    ws.on("error", () => ws.terminate())
    ws.on("close", () => {
      clearInterval(ping)
      const a = peers.get(ws)
      if (a) a.game.disconnect(a.p)
      peers.delete(ws)
    })
    ws.on("message", (raw) => {
      if (frame - start >= tickRate) {
        rate = 0
        start = frame
      }
      if (++rate > 110) {
        ws.close(1008)
        return
      }
      try {
        const c = JSON.parse(raw.toString()) as Join | Command
        const a = peers.get(ws)
        if (!c || typeof c !== "object") return
        if (c.type === "join" && !a) {
          let code = String(c.code || "").toUpperCase()
          let game = rooms.get(code)
          if (!code) {
            if (rooms.size >= Number(process.env.MAX_ROOMS || 100)) throw Error("Сервер заполнен")
            do {
              code = Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join(
                "",
              )
            } while (rooms.has(code))
            game = new Game(code)
          }
          if (!game) throw Error("Комната закрыта или ссылка устарела")
          const p = game.join(c.name, c.hero, c.token)
          unchanged.delete(game)
          rooms.set(code, game)
          peers.set(ws, { game, p })
          send({ type: "welcome", code, id: p.id, token: p._token })
        } else if (a && c.type !== "join") {
          if (c.type === "ping" && Number.isFinite(c.stamp)) {
            send({ type: "pong", stamp: c.stamp })
          } else if (c.type === "leave") {
            a.game.disconnect(a.p, true)
            peers.delete(ws)
            ws.close()
          } else a.game.command(a.p, c)
        }
      } catch (e) {
        send({
          type: "error",
          message: e instanceof SyntaxError ? "Ошибка сообщения" : String((e as Error).message),
        })
      }
    })
  })
  const unchanged = new WeakMap<Game, string>()
  let frame = 0
  function step() {
    frame++
    for (const [code, game] of rooms) {
      game.tick()
      if (!game.players.length) {
        rooms.delete(code)
        continue
      }
      if (frame % 2) continue
      const state = JSON.stringify({ type: "state", state: game }, serialize)
      if (game.mode !== "play" && unchanged.get(game) === state) continue
      if (game.mode === "play") unchanged.delete(game)
      else unchanged.set(game, state)
      for (const [ws, a] of peers)
        if (a.game === game && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 128 * 1024)
          ws.send(state)
      game.fx = []
    }
  }
  const timer = manual ? undefined : setInterval(step, 1000 / tickRate)
  return {
    step,
    close() {
      clearInterval(timer)
      for (const ws of wss.clients) ws.terminate()
      wss.close()
    },
  }
}
