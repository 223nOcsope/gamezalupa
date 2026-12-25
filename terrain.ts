import * as T from "three"
import { levels, center, halfWidth, exitOf } from "../shared/config/levels"
import { glow, bake, shape as part } from "./mesh"

const palettes = {
  wood: ["#386f55", "#77a94c", "#997957", "#e3b17a", "#3e7092", "#176358", "#44acc3", "#f69e35"],
  town: ["#554f4a", "#a7844c", "#846358", "#c29a68", "#a57989", "#ae4934", "#ff9045", "#ea813d"],
  ruins: ["#292f59", "#4b6276", "#485171", "#77738d", "#3b638b", "#55518d", "#48ffd7", "#9dfefa"],
  crypt: ["#242137", "#464056", "#464457", "#766481", "#5f4868", "#333344", "#ad73ff", "#fb9a39"],
  abyss: ["#421d38", "#8e4046", "#52323e", "#8b5355", "#643246", "#4c182f", "#ff4626", "#ff9935"],
}
// Static geometry uses baked vertex lighting, with no dynamic shadow passes.
const groundMat = new T.MeshBasicMaterial({ vertexColors: true })
const propsMat = new T.MeshBasicMaterial({ vertexColors: true })
const cameraRange = { value: 16 }
propsMat.onBeforeCompile = (shader) => {
  shader.uniforms.uRange = cameraRange
  shader.vertexShader =
    "uniform float uRange;\n" +
    shader.vertexShader.replace(
      "#include <project_vertex>",
      `
  float depth=-(modelViewMatrix * vec4(transformed.x,0.,transformed.z,1.)).z;
  float foreground = 1.0-smoothstep(uRange-2.6,uRange+1.6,depth);
  float horizontal=abs((modelViewMatrix * vec4(transformed.x,0.,transformed.z,1.)).x);
  foreground=max(foreground, (1.-smoothstep(1.3,3.8,horizontal))*(1.-smoothstep(uRange+1.2,uRange+3.1,depth)));
  // Sink occluding props below ground instead of flattening them across the road.
  transformed.y -= max(0.,transformed.y+.48)*foreground;
  #include <project_vertex>
 `,
    )
}
export function terrain(stage: number) {
  const theme = levels[stage].theme,
    forest = theme === "wood",
    town = theme === "town"
  let seed = 7764 + stage
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (list: string[]) => list[Math.floor(rnd() * list.length)]
  const [base, grass, trail, dirt, fog, pine, glint, fire] = palettes[theme]
  const group = new T.Group(),
    level = levels[stage]
  let objects = new T.Group()
  const mesh = (
    type: string,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    lit = true,
    rz = 0,
    ry = 0,
  ) => part(objects, type, c, x, y, z, w, h, d, lit, rz, ry)
  const box = (c: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) =>
    mesh("box", c, x, y, z, w, h, d, true, 0, ry)
  // Adjacent strips share their boundary vertices to avoid cracks in the ground.
  function ground(z0: number, z1: number) {
    const f = new T.BufferGeometry(),
      verts: number[] = [],
      colors: number[] = []
    const size = 1.54
    const rows = Math.ceil((z1 - z0) / size)
    let prev: number[][] = []
    for (let j = 0; j <= rows; j++) {
      const pts: number[][] = []
      for (let k = -26; k <= 26; k++) {
        const x = k * size + (j === 0 || j === rows ? 0 : (rnd() - 0.5) * size * 0.75)
        const z = z0 + ((z1 - z0) * j) / rows + (j === 0 || j === rows ? 0 : (rnd() - 0.5) * size * 0.75)
        const off = Math.abs(x - center(level, z)) - halfWidth(level, z)
        pts.push([x, off > 2 ? (rnd() - 0.21) * Math.min(3, off * 0.49) : -0.11, z])
      }
      if (j)
        for (let k = 1; k < pts.length; k++) {
          const a = prev[k - 1],
            b = prev[k],
            c = pts[k],
            d = pts[k - 1]
          for (const tri of [
            [a, d, c],
            [a, c, b],
          ]) {
            const x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
              z = (tri[0][2] + tri[1][2] + tri[2][2]) / 3
            const lateral = Math.abs(x - center(level, z)),
              off = lateral - halfWidth(level, z)
            const path = forest
              ? lateral < 2.86 + Math.sin(z * 0.39) * 0.58 + rnd() * 0.62
              : town
                ? lateral < 4.2 || Math.sin(z * 0.28) > 0.85
                : off < -0.35
            const col = new T.Color(path ? trail : base).lerp(new T.Color(path ? dirt : grass), rnd() * 0.46)
            col.multiplyScalar((0.76 + rnd() * 0.33) * Math.max(0.24, 1.08 - Math.max(0, off + 2) * 0.108))
            for (const pt of tri) {
              verts.push(...pt)
              colors.push(col.r, col.g, col.b)
            }
          }
        }
      prev = pts
    }
    f.setAttribute("position", new T.Float32BufferAttribute(verts, 3))
    f.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
    f.userData.baked = true
    const tile = new T.Mesh(f, groundMat)
    tile.userData.section = (z0 + z1) * 0.5
    group.add(tile)
  }
  function tree(x: number, z: number, h: number) {
    const autumn = town || (forest && rnd() < 0.19)
    mesh("8", "#4d3434", x, h * 0.26, z, h * 0.114, h * 0.58, h * 0.114)
    const tone = autumn ? ["#a33f29", "#da612e", "#ff9e38"] : ["#133d41", pine, "#378455"]
    for (let j = 0; j < 3; j++) {
      const w = h * (0.59 - j * 0.114)
      mesh(
        "cone",
        tone[j],
        x,
        h * (0.453 + j * 0.182),
        z,
        w,
        h * (0.53 - j * 0.052),
        w,
        true,
        (rnd() - 0.5) * 0.12,
      )
    }
  }
  function column(x: number, z: number, h: number) {
    const c = theme === "crypt" || theme === "abyss" ? "#484258" : "#717485"
    box("#464357", x, 0.26, z, 1.7, 0.58, 1.7)
    mesh("8", c, x, h * 0.52, z, 1.22, h, 1.22)
    for (const j of [0.65, h - 0.2]) mesh("8", "#b49161", x, j, z, 1.39, 0.18, 1.39)
    box(c, x, h, z, 1.58, 0.32, 1.58, 0.17)
    if (h > 3) mesh("gem", glint, x, h + 1, z, 0.72, 1.47, 0.72, false)
  }
  function cottage(x: number, z: number, a: number) {
    const house = new T.Group()
    part(house, "box", "#945643", 0, 1.55, 0, 4.2, 3.2, 3.5)
    for (const s of [-1, 1]) {
      part(house, "box", "#692e32", s * 1.18, 3.59, 0, 2.88, 0.37, 4.14, true, 0.0 - s * 0.56)
      for (const k of [-1, 1]) {
        part(house, "box", "#452437", s * 2, k > 0 ? 1.5 : 2, 1.75 * k, 0.31, 3.42, 0.34)
        part(house, "box", "#ffc559", s * 1.34, 1.54, k * 1.766, 0.7, 0.87, 0.14, false)
        part(house, "box", "#502a28", s * 1.34, 1.54, k * 1.84, 0.12, 0.87, 0.16)
      }
    }
    for (let j = 0; j < 4; j++) part(house, "box", "#97614a", 0, 3 + j * 0.36, 0, 4 - j * 0.96, 0.38, 3.42)
    part(house, "box", "#372937", 0, 1, 1.82, 1.01, 2.21, 0.2)
    part(house, "box", "#543746", 1, 3.46, -0.95, 0.58, 2.87, 0.63)
    house.position.set(x, 0, z)
    house.rotation.y = a
    objects.add(house)
  }
  function flame(x: number, z: number) {
    mesh("8", "#3d3347", x, 0.57, z, 0.52, 1.28, 0.52)
    mesh("8", "#b7783f", x, 1.23, z, 0.78, 0.26, 0.78)
    for (let k = 0; k < 4; k++)
      mesh(
        "gem",
        k ? "#ff8b21" : "#ffeba0",
        x + (rnd() - 0.5) * 0.32,
        1.53,
        z + (rnd() - 0.5) * 0.31,
        0.33,
        rnd() * 0.64 + 0.56,
        0.38,
        false,
        rnd() - 0.5,
      )
    glow(group, fire, x, 1.68, z, 2.92)
  }
  // 20 m render batches keep distant and behind-camera scenery inexpensive.
  for (let start = -40; start < level.length + 40; start += 20) {
    ground(-start - 20, -start)
    objects = new T.Group()
    objects.userData.section = -start - 10
    const onRoute = start >= -20 && start < level.length + 10
    for (let j = 0; j < 20; j++) {
      const z = -start - j,
        m = center(level, z),
        w = halfWidth(level, z)
      const playable = z <= 5 && z >= -level.length - 3
      if (playable && !forest && !town) {
        for (let k = -2; k <= 2; k++)
          if (rnd() > 0.085)
            box(pick([trail, trail, base]), m + k * 1.35, -0.091, z, 1.28, 0.093, 0.953, rnd() * 0.06)
        for (const side of [-1, 1]) {
          box("#96734d", m + side * 3.47, -0.056, z, 0.12, 0.068, 1.04)
          if (j % 4 === 0) mesh("box", glint, m + side * 3.46, -0.011, z, 0.33, 0.041, 0.33, false, 0, 0.785)
        }
      }
      for (const side of [-1, 1]) {
        const edge = m + side * w
        if (playable) {
          if (forest || town) {
            const h = 0.55 + rnd() * 0.78
            mesh(
              "rock",
              pick(["#344753", "#637266", "#687771"]),
              edge + side * (0.4 + rnd() * 0.31),
              h * 0.17,
              z,
              h * 1.52,
              h,
              h * 1.31,
              true,
              rnd() * 0.33,
            )
            if (town && j % 10 < 7) {
              box("#67332a", edge + side * 0.21, 0.48, z, 0.18, 1.18, 0.18)
              box("#9c5c37", edge + side * 0.17, 0.76, z, 0.15, 0.13, 1.32)
            }
          } else {
            const h = theme === "ruins" ? 0.38 + rnd() * 0.63 : 0.54
            box(base, edge + side * 0.54, h * 0.43, z, 1.5, h, 1.1)
            if (j % 5 === 0) column(edge + side * 1.17, z, 2.15 + rnd() * 3.8)
            else if (j % 2)
              for (let l = 0; l < 3; l++)
                mesh(
                  "gem",
                  glint,
                  edge + side * (l * 0.21 + 0.21),
                  0.777,
                  z,
                  0.38,
                  1.6 + rnd() * 1.14,
                  0.46,
                  false,
                  0.48 - l * 0.41,
                )
          }
          if (j === 4 || j === 15) flame(edge + side * 0.1, z)
          if (town && (j === 2 || j === 13))
            cottage(edge + side * 3.45, z, (-side * Math.PI) / 2 + rnd() * 0.18)
          if (forest && j === 10 && side === 1 && start % 40 === 0) column(edge + 1, z, 3.54)
        }
        if (j % 2 === 0) {
          const bands = playable ? 3 : 1
          for (let layer = 0; layer < bands; layer++) {
            const x = playable ? edge + side * (3.6 + layer * 5.36 + rnd() * 2.75) : side * (rnd() * 20)
            const h = 3.35 + rnd() * 5.6 + layer * 0.87
            if (forest || (town && layer !== 0) || (theme === "ruins" && rnd() < 0.37))
              tree(x, z + rnd() * 2, h)
            else if (!town || !playable)
              mesh("stone", base, x, h * 0.26, z, h * 0.67, h, h * 0.64, true, rnd() * 0.62)
          }
        }
      }
      if (playable) {
        for (let n = 0; n < 11; n++) {
          const delta = (rnd() * 2 - 1) * w,
            x = m + delta,
            zz = z - rnd()
          if (forest && Math.abs(delta) > 3.1 && rnd() < 0.58) {
            for (let j = 0; j < 3; j++)
              mesh(
                "cone",
                pick(["#86be49", "#589236", "#4f963c", "#99b74c"]),
                x + rnd() * 0.34,
                0.066,
                zz + rnd() * 0.22,
                0.12,
                0.27 + rnd() * 0.35,
                0.129,
                true,
                rnd() - 0.5,
              )
            if (rnd() < 0.13)
              mesh("gem", pick(["#fd9541", "#fff495", "#ef6dab"]), x, 0.31, zz, 0.175, 0.18, 0.18, false)
          } else {
            const scale = 0.07 + rnd() ** 3 * 0.49
            mesh(
              "gem",
              pick([base, dirt, trail]),
              x,
              -0.095,
              zz,
              scale,
              0.122,
              scale * 0.82,
              true,
              0,
              rnd() * 6,
            )
          }
        }
      }
    }
    if (onRoute)
      for (const meters of new Set([...level.camps, level.length])) {
        if (meters < start || meters >= start + 20) continue
        const z = -meters,
          m = center(level, z),
          w = halfWidth(level, z)
        for (const side of [-1, 1]) {
          const x = m + side * (w + 0.36)
          const banner =
            theme === "wood"
              ? "#ad2428"
              : theme === "town"
                ? "#ca6531"
                : theme === "abyss"
                  ? "#8f102d"
                  : "#423285"
          box("#553535", x, 2.38, z, 0.18, 4.84, 0.18)
          box("#bd8431", x, 4.17, z, 1.92, 0.17, 0.184)
          mesh("gem", "#e89d45", x, 4.92, z, 0.27, 0.68, 0.27)
          box(banner, x, 2.92, z, 1.45, 2.38, 0.13)
          mesh("gem", "#ffc458", x, 3.1, z + 0.11, 0.7, 1.09, 0.12, false)
          mesh("gem", banner, x, 3.1, z + 0.15, 0.36, 0.594, 0.13)
        }
      }
    if (start <= level.length && start + 20 > level.length) {
      const { x, z } = exitOf(level)
      for (const sign of [-1, 1]) {
        column(x + sign * 3.92, z - 1.6, 5.15)
        flame(x + 3.12 * sign, z)
      }
      box("#34314a", x, 5.27, z - 1.6, 9.7, 0.76, 1.62)
      box("#c6954c", x, 5.61, z - 1.6, 9.94, 0.118, 1.75)
      mesh("gem", glint, x, 5.44, z - 0.6, 1.15, 2.15, 0.85, false)
      if (level.boss) {
        box("#3a203b", x, 1.25, z, 4.7, 2.65, 2.85)
        box("#711733", x, 3.35, z - 1, 4, 6.85, 1.1)
        for (let i = -3; i <= 3; i++)
          mesh("cone", "#d78d36", x + i * 0.53, 6.73, z - 0.9, 0.53, 5 - Math.abs(i), 0.68)
      }
    }
    bake(objects)
    const key = new T.Vector3(-5, 9, 3).normalize(),
      n = new T.Vector3()
    for (const o of objects.children) {
      if (!(o instanceof T.Mesh)) continue
      if (!o.material.isMeshBasicMaterial) {
        const g = o.geometry,
          c = g.attributes.color
        for (let i = 0; i < c.count; i++) {
          n.fromBufferAttribute(g.attributes.normal, i)
          const l = 0.46 + 0.72 * Math.max(0, n.dot(key)) + 0.13 * Math.max(0, n.y)
          c.setXYZ(i, c.getX(i) * l, c.getY(i) * l, c.getZ(i) * (l + 0.09))
        }
      }
      o.material = propsMat
    }
    group.add(objects)
  }
  group.userData.cutaway = cameraRange
  return { group, fog }
}
