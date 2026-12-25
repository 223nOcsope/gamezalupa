import * as T from "three"
import { shape as m, bake, glow } from "./mesh"
import type { Enemy } from "../shared/config/enemies"
const templates = new Map<string, T.Group>()
export function enemy(kind: Enemy | "pet") {
  const key = kind,
    prev = templates.get(key)
  if (prev) return prev.clone()
  const g = new T.Group(),
    boss = kind === "boss",
    heavy = boss || kind === "elite" || kind === "guard",
    pet = kind === "pet",
    wolf = kind === "wolf"
  const cloth = pet ? "#403482" : heavy ? "#422541" : kind === "bow" ? "#9b2643" : "#96412d"
  const face = wolf ? "#41416a" : pet || kind === "bow" ? "#f4dbaf" : heavy ? "#384151" : "#83bf3a"
  const metal = boss ? "#f2a13f" : kind === "elite" ? "#c673ec" : heavy ? "#8f9ab6" : "#b69459"
  const eye = pet ? "#26ffed" : heavy ? "#ff3e1f" : "#ffb833"
  const black = "#17152a"
  if (wolf) {
    m(g, "rock", face, 0, 0.62, 0, 0.89, 0.84, 1.76)
    m(g, "rock", black, 0, 0.81, 0.38, 0.99, 1, 0.99)
    m(g, "rock", face, 0, 0.96, 0.78, 0.85, 0.77, 0.884)
    m(g, "rock", black, 0, 0.8, 1.14, 0.55, 0.41, 0.49)
    m(g, "cone", face, 0, 1.03, -0.74, 0.34, 1.16, 0.45).rotation.x = -0.69
    for (const s of [-1, 1]) {
      m(g, "cone", black, s * 0.22, 1.29, 0.75, 0.32, 0.61, 0.27, true, -s * 0.2)
      m(g, "box", eye, s * 0.16, 1.01, 1.13, 0.14, 0.075, 0.09, false, s * 0.33)
      for (const t of [-1, 1]) m(g, "rock", face, s * 0.24, 0.3, t * 0.45, 0.28, 0.7, 0.35)
    }
  } else {
    m(g, "rock", cloth, 0, 0.77, 0, 0.84, 0.97, 0.65)
    m(g, "8", black, 0, 0.63, 0, 0.81, 0.144, 0.61)
    m(g, "gem", metal, 0, 0.64, 0.31, 0.21, 0.23, 0.1)
    m(g, "rock", face, 0, 1.37, 0, 0.973, 0.89, 0.92)
    if (kind === "bow" || heavy) {
      m(g, "rock", cloth, 0, 1.491, -0.11, 1.15, 1.01, 1.11)
      m(g, "cone", cloth, 0, 1.88, -0.25, 1.01, 0.71, 1.02).rotation.x = -0.25
      m(g, "rock", face, 0, 1.323, 0.239, 0.79, 0.73, 0.604)
    }
    const front = kind === "bow" || heavy ? 0.54 : 0.423
    if (heavy) {
      m(g, "8", face, 0, 1.48, 0, 1.11, 0.77, 1.12)
      m(g, "8", metal, 0, 1.73, 0, 1.17, 0.102, 1.17)
      m(g, "box", black, 0, 1.48, 0.5, 0.75, 0.24, 0.14)
      m(g, "gem", metal, 0, 1.67, 0.54, 0.24, 0.74, 0.2)
      m(g, "gem", eye, 0, 1.71, 0.626, 0.123, 0.23, 0.1, false)
      for (let j = 0; j < 5; j++)
        m(g, "cone", metal, (j - 2) * 0.154, 1.984, 0, 0.24, 0.53 + 0.26 * (j % 2), 0.34)
    } else if (pet || kind === "bow") m(g, "box", black, 0, 1.27, front, 0.086, 0.084, 0.093)
    else m(g, "rock", "#6a9928", 0, 1.31, 0.445, 0.277, 0.29, 0.26)
    for (const s of [-1, 1]) {
      m(g, "rock", black, s * 0.22, 0.28, 0.023, 0.34, 0.573, 0.414)
      m(g, "rock", pet ? "#fff5dc" : face, s * 0.488, 0.855, 0.14, 0.264, 0.722, 0.315, true, s * 0.324)
      m(g, "rock", heavy ? metal : cloth, s * 0.416, 1.047, 0, heavy ? 0.571 : 0.38, 0.39, 0.61)
      if (heavy) {
        m(g, "cone", metal, s * 0.56, 1.923, 0, 0.358, 0.857, 0.354, true, -s * 0.51)
        m(g, "cone", metal, s * 0.713, 1.306, 0, 0.324, 0.752, 0.291, true, -s * 0.84)
        m(g, "gem", eye, s * 0.54, 1.14, 0.213, 0.21, 0.31, 0.23, false)
      } else if (kind === "imp") {
        m(g, "cone", face, s * 0.51, 1.44, 0.05, 0.355, 0.658, 0.36, true, -s * 1.22)
        m(g, "cone", "#ffeeae", s * 0.241, 1.79, -0.08, 0.24, 0.553, 0.26, true, s * -0.35)
      }
      m(g, "rock", black, s * 0.19, 1.47, front, 0.269, 0.192, 0.131, true, s * 0.26)
      m(g, "box", eye, s * 0.19, 1.461, front + 0.066, 0.173, 0.068, 0.071, false, s * 0.32)
    }
    if (kind === "bow") {
      for (const s of [-1, 1])
        m(g, "box", "#e6bf78", -0.62, 0.939 + s * 0.34, 0.427, 0.068, 0.744, 0.077, true, s * 0.376)
      m(g, "box", "#efe2c8", -0.484, 0.939, 0.427, 0.018, 1.434, 0.023)
    } else {
      m(g, "8", "#66383a", -0.586, 0.852, 0.435, 0.115, 1.19, 0.114)
      if (heavy) {
        m(g, "gem", boss ? "#ff5434" : "#c6ccee", -0.646, 1.36, 0.446, 0.866, 0.823, 0.21)
        m(g, "gem", metal, -0.631, 1.434, 0.46, 0.54, 0.633, 0.31)
      } else m(g, "gem", "#dad7cb", -0.588, 1.47, 0.431, 0.242, 0.82, 0.162)
    }
    if (boss) {
      m(g, "gem", "#ff5514", 0, 0.959, 0.338, 0.365, 0.516, 0.12, false)
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          m(
            g,
            "gem",
            i === 0 ? metal : "#bb2733",
            s * (0.87 + i * 0.18),
            1.48 - i * 0.112,
            -0.395,
            0.334,
            1.48 - i * 0.053,
            0.29,
            true,
            -s * (0.64 + i * 0.133),
          )
        }
    }
  }
  bake(g)
  if (boss) glow(g, "#ff4400", 0, 1, 0.45, 1.23)
  const scale = boss ? 1.87 : kind === "elite" ? 1.16 : kind === "guard" ? 1 : wolf ? 0.906 : 0.815
  g.scale.setScalar(scale)
  templates.set(key, g)
  return g.clone()
}
