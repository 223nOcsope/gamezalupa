export const enemies = {
  imp: { hp: 60, speed: 2.05, power: 10, range: 1.55, cd: 1.55, xp: 10 },
  wolf: { hp: 67, speed: 3.85, power: 11, range: 1.6, cd: 1.22, xp: 12 },
  bow: { hp: 74, speed: 2.2, power: 14, range: 9, cd: 2.4, xp: 15 },
  guard: { hp: 151, speed: 2.3, power: 19, range: 2, cd: 1.7, xp: 20 },
  elite: { hp: 243, speed: 2.8, power: 25, range: 2.5, cd: 2.15, xp: 27 },
  boss: { hp: 2350, speed: 2.1, power: 26, range: 3.3, cd: 2.3, xp: 0 },
}
export type Enemy = keyof typeof enemies
