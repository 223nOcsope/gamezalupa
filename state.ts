import type { Hero } from "./config/classes"
import type { Enemy } from "./config/enemies"
import type { Build, Perk } from "./config/upgrades"
export const capacity = 4,
  choiceTime = 10,
  reviveTime = 1.6,
  tickRate = 30
export type Pos = { x: number; z: number }
export type Input = {
  x: number
  z: number
  ax: number
  az: number
  fire: boolean
  q: boolean
  e: boolean
  dodge: boolean
  use: boolean
}
export const idle = (): Input => ({
  x: 0,
  z: 0,
  ax: -2.3,
  az: 3.25,
  fire: false,
  q: false,
  e: false,
  dodge: false,
  use: false,
})
export type Actor = Pos & { id: string; angle: number; hp: number; max: number }
export type Player = Actor & {
  hero: Hero
  name: string
  online: boolean
  ready: boolean
  lv: number
  xp: number
  next: number
  build: Build
  options: Perk[]
  timer: number
  cd: number[]
  safe: number
  revive: number
  kills: number
  damage: number
  deaths: number
  saves: number
}
export type Foe = Actor & { kind: Enemy; freeze: number; curse: number; phase: number; barrier: number }
export type Pet = Pos & { id: string; owner: string; angle: number }
export type Bolt = Pos & { id: string; kind: "fire" | "dark" | "arrow" | "danger"; angle: number }
export type Warn = Pos & {
  id: string
  r: number
  inner: number
  time: number
  delay: number
  kind: "smash" | "nova" | "ice" | "rain" | "meteor" | "ring" | "claw"
}
export type FX = Pos & { kind: string; r: number; angle?: number; to?: Pos; value?: string }
export type World = {
  code: string
  host: string
  mode: "lobby" | "play" | "win" | "loss"
  stage: number
  wave: number
  wait: number
  time: number
  portal: boolean
  players: Player[]
  foes: Foe[]
  pets: Pet[]
  bolts: Bolt[]
  warnings: Warn[]
  fx: FX[]
}
export type Command =
  | { type: "ping"; stamp: number }
  | { type: "input"; data: Input }
  | { type: "choose"; key: Perk }
  | { type: "ready"; value: boolean }
  | { type: "class"; hero: Hero }
  | { type: "start" | "again" | "leave" }
export type Join = { type: "join"; code: string; name: string; hero: Hero; token?: string }
export type Reply =
  | { type: "pong"; stamp: number }
  | { type: "welcome"; id: string; token: string; code: string }
  | { type: "state"; state: World }
  | { type: "error"; message: string }
export const distance = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.z - b.z)
export const angleTo = (a: Pos, b: Pos) => Math.atan2(b.x - a.x, b.z - a.z)
export const offset = (p: Pos, a: number, d: number) => ({
  x: p.x + Math.sin(a) * d,
  z: p.z + Math.cos(a) * d,
})
export const cooldown = (p: Player) => Math.pow(0.85, p.build.haste || 0)
