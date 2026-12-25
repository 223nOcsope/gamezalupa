import { ru } from "./ru"
import { classes, heroes, type Hero } from "../shared/config/classes"
import { upgrades, rarities, type Perk } from "../shared/config/upgrades"
import { levels } from "../shared/config/levels"

// Only presentation fields are localized. Keys in the network protocol stay stable.
export interface Locale {
  ui: Partial<typeof ru>
  heroes?: Partial<Record<Hero, { name: string; role: string; skills: string[][] }>>
  perks?: Partial<Record<Perk, { name: string; info: string }>>
  stages?: Array<{ name: string; boss?: string }>
  rarities?: string[]
  messages?: Record<string, string>
}
const packs: Record<string, Locale> = { ru: { ui: ru } }
const selected = new URLSearchParams(location.search).get("lang") || localStorage.language || "ru"
const code = Object.hasOwn(packs, selected) ? selected : "ru"
document.documentElement.lang = code
localStorage.language = code
const pack = packs[code]
export const strings = { ...ru, ...pack.ui }
export function translate(message: string) {
  return pack.messages?.[message] ?? message
}
for (const key of heroes) {
  const t = pack.heroes?.[key]
  if (t) {
    classes[key].name = t.name
    classes[key].role = t.role
    classes[key].skills = t.skills
  }
}
for (const key of Object.keys(upgrades) as Perk[]) {
  const t = pack.perks?.[key]
  if (t) {
    upgrades[key].name = t.name
    upgrades[key].info = t.info
  }
}
pack.stages?.forEach((t, i) => {
  if (levels[i]) {
    levels[i].name = t.name
    levels[i].boss = t.boss
  }
})
if (pack.rarities) rarities.splice(0, rarities.length, ...pack.rarities)
