import { heroes, type Hero } from "../shared/config/classes"
const paths = {
  sound: "M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14",
  mute: "M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6",
  full: "M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6",
  book: "M12 6C9 4 7 4 2 4v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15 M6 9l3 1m6 0 3-1",
  keys: "M2 5h20v14H2zM6 9h.4m3.3 0h.4m3.3 0h.4m3.3 0h.4M6 12h.4m3.3 0h.4m3.3 0h.4m3.3 0h.4M8 15h8",
  dice: "M12 1 23 12 12 23 1 12z M12 7h.01M7 12h.01M12 12h.01M17 12h.01M12 17h.01",
  people: "M11 12a4 4 0 1 0-.01 0M3 21v-1a7 6 0 0 1 14 0v1M17 5a3 3 0 0 1 0 6m2 3q4 1 3 6",
  user: "M12 12a4 4 0 1 0-.01 0M4 21a8 6 0 0 1 16 0",
  copy: "M9 8h11v13H9z M5 16H3V3h12v2",
  x: "M5 5l14 14M5 19 19 5",
  check: "m4 12 5 5L20 6",
  right: "m8 4 8 8-8 8",
  left: "m16 4-8 8 8 8",
  heart: "M12 21 3 12C-3 5 6 0 12 7 18 0 27 5 21 12Z",
  sword: "M3 21l5-5m-4-4 8 8m-6-6L17 3l5-1-1 5-11 11z",
  speed: "m14 1-11 13h8l-1 9L21 9h-8z",
  exit: "M11 3H4v18h7 M9 12h13m-5-5 5 5-5 5",
  link: "M8 10l-3 3a5 5 0 0 0 7 7l3-3m1-3 3-3a5 5 0 0 0-7-7L9 7m0 8 6-6",
  crown: "M3 7l5 4 4-8 4 8 5-4-2 11H5zM6 21h12",
  clock: "M12 22a10 10 0 1 0-.01 0M12 6v6l4 2",
  rune: "m12 2 8 10-8 10-8-10zM12 8l3 4-3 4-3-4z",
  play: "M6 3l14 9-14 9z",
}
export function icon(name: keyof typeof paths) {
  return (
    '<svg aria-hidden="true" class="i ' +
    name +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (name === "dice" ? 2.4 : 1.75) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
export function art(h: Hero, i = -1) {
  const j = heroes.indexOf(h)
  return (
    '<span class="art" style="background-position:' +
    ((i < 0 ? j : i) * 100) / 3 +
    "% " +
    (i < 0 ? 0 : (j + 1) * 25) +
    '%"></span>'
  )
}
export function escape(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}
