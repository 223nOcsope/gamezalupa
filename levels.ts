import type { Enemy } from "./enemies"
import type { Pos } from "../state"
export type Level = {
  name: string
  theme: "wood" | "town" | "ruins" | "crypt" | "abyss"
  length: number
  width: number
  curve: number
  period: number
  camps: number[]
  waves: Enemy[][]
  boss?: string
}
// Distances along the route in metres. Repeated positions give successive waves in one hall.
export const levels: Level[] = [
  {
    name: "Лесная тропа",
    theme: "wood",
    length: 92,
    width: 7,
    curve: 4.7,
    period: 12,
    camps: [9, 31, 56, 79],
    waves: [
      ["imp", "imp", "imp", "imp"],
      ["imp", "imp", "imp"],
      ["imp", "imp", "imp", "imp"],
      ["imp", "imp", "imp", "imp", "imp"],
    ],
  },
  {
    name: "Заброшенная деревня",
    theme: "town",
    length: 110,
    width: 8.6,
    curve: 3.9,
    period: 15,
    camps: [10, 37, 67, 96],
    waves: [
      ["wolf", "imp", "wolf"],
      ["bow", "imp", "wolf", "wolf"],
      ["wolf", "bow", "bow", "imp"],
      ["wolf", "wolf", "bow", "bow", "wolf"],
    ],
  },
  {
    name: "Тёмные руины",
    theme: "ruins",
    length: 119,
    width: 8.3,
    curve: 5.7,
    period: 14,
    camps: [9, 36, 68, 99],
    waves: [
      ["guard", "imp", "guard"],
      ["bow", "wolf", "guard", "bow"],
      ["guard", "guard", "bow", "guard"],
      ["guard", "bow", "elite", "guard"],
    ],
  },
  {
    name: "Подземелье",
    theme: "crypt",
    length: 129,
    width: 7.3,
    curve: 3.6,
    period: 11,
    camps: [10, 37, 67, 110, 110],
    waves: [
      ["wolf", "elite", "wolf"],
      ["elite", "guard", "bow", "guard"],
      ["guard", "elite", "elite", "bow"],
      ["elite", "wolf", "wolf", "bow", "elite"],
      ["elite", "guard", "bow", "elite", "elite"],
    ],
  },
  {
    name: "Трон пепла",
    theme: "abyss",
    length: 111,
    width: 8.6,
    curve: 3.3,
    period: 14,
    camps: [10, 37, 62, 96],
    boss: "Моргар, пожиратель рун",
    waves: [
      ["guard", "guard", "bow"],
      ["elite", "wolf", "wolf", "bow"],
      ["guard", "elite", "elite", "bow"],
      ["boss"],
    ],
  },
]
export const center = (level: Level, z: number) => Math.sin(-z / level.period) * level.curve
export function halfWidth(level: Level, z: number) {
  const road = level.width + 1.4 * Math.cos(z / 7) + 0.63 * Math.sin(z / 3.5)
  const hall = Math.min(1, Math.max(0, (-z - level.length + 38) / 12))
  return road + (level.boss ? 6 : 3) * hall
}
export function bound(level: Level, p: Pos) {
  p.z = Math.max(-level.length - 3, Math.min(5, p.z))
  const mid = center(level, p.z),
    width = halfWidth(level, p.z)
  p.x = Math.max(mid - width, Math.min(mid + width, p.x))
  return p
}
export function pointAt(level: Level, meters: number) {
  return { x: center(level, -meters), z: -meters }
}
export function exitOf(level: Level) {
  return pointAt(level, level.length)
}
