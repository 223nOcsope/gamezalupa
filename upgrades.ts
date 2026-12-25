import type { Hero } from "./classes"
export const rarities = ["Обычное", "Редкое", "Эпическое"]
const perk = (name: string, info: string, rarity: number, hero?: Hero, max = 6) => ({
  name,
  info,
  rarity,
  hero,
  max,
})
export const upgrades = {
  heart: perk("Живая сталь", "+35 к запасу здоровья и лечению сейчас", 0),
  swift: perk("Попутный ветер", "+12% к скорости движения", 0),
  crit: perk("Глаз ворона", "+12% к шансу двойного урона", 1),
  haste: perk("Пески времени", "−15% ко времени перезарядки умений", 1),
  fury: perk("Ярость", "+20% к урону всех атак", 0),
  echo: perk("Эхо клинка", "Ещё один удар на 55% урона", 2, "knight", 2),
  leech: perk("Кровопийца", "Возвращает 6% урона в виде здоровья", 1, "knight", 3),
  reach: perk("Длинное лезвие", "+30% к радиусу атак мечом", 0, "knight"),
  twins: perk("Двойное пламя", "Дополнительный огненный шар", 2, "mage", 2),
  chain: perk("Цепная молния", "Молния бьёт ещё до трёх врагов", 1, "mage", 3),
  frost: perk("Вечная зима", "+25% к шансу заморозить шаром", 0, "mage", 4),
  multi: perk("Близнецы", "Ещё одна стрела при выстреле", 1, "archer", 3),
  pierce: perk("Острый наконечник", "Стрела пробивает ещё две цели", 0, "archer", 3),
  boom: perk("Гремучие стрелы", "Взрыв наносит 60% урона по площади", 2, "archer", 2),
  army: perk("Костяной рой", "Ещё один скелет при призыве", 1, "necro"),
  bone: perk("Гвардия мёртвых", "+50% к урону скелетов", 0, "necro"),
  plague: perk("Мор", "Проклятые враги излучают урон каждую секунду", 2, "necro", 3),
}
export type Perk = keyof typeof upgrades
export type Build = Partial<Record<Perk, number>>
export function roll(hero: Hero, build: Build) {
  const pool = (Object.keys(upgrades) as Perk[]).filter(
    (k) => (!upgrades[k].hero || upgrades[k].hero === hero) && (build[k] || 0) < upgrades[k].max,
  )
  const pick = (list: Perk[]) => {
    const weights = list.map((k) => [6, 4, 2][upgrades[k].rarity])
    let n = Math.random() * weights.reduce((a, b) => a + b, 0)
    const k = list.find((_, i) => (n -= weights[i]) <= 0) ?? list[0]
    pool.splice(pool.indexOf(k), 1)
    return k
  }
  const special = pool.filter((k) => upgrades[k].hero)
  return [pick(special.length ? special : pool), pick(pool), pick(pool)]
}
