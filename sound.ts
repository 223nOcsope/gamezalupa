let ctx: AudioContext | undefined
export let sound = localStorage.sound !== "off"
export function unlock() {
  if (sound && window.AudioContext) {
    ctx ??= new AudioContext()
    if (ctx.state === "suspended") void ctx.resume()
  }
}
export function toggle() {
  sound = !sound
  localStorage.sound = sound ? "on" : "off"
  unlock()
  play("level")
}
let last = 0
export function play(event: string) {
  if (!ctx || !sound) return
  const now = ctx.currentTime
  const tone = (
    freq: number,
    end: number,
    len: number,
    amp: number,
    type: OscillatorType = "sine",
    delay = 0,
  ) => {
    const a = ctx!,
      o = a.createOscillator(),
      g = a.createGain(),
      t = now + delay
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(end, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(a.destination)
    o.start(t)
    o.stop(t + len)
  }
  if (event === "level" || event === "win" || event === "loss") {
    const notes = event === "loss" ? [294, 220, 147] : [392, 587, 784, 988, 1175]
    notes.forEach((v, i) => tone(v, v * 0.99, 0.69, 0.059, "sine", i * 0.123))
    return
  }
  if (event === "select") {
    tone(390, 441, 0.15, 0.07)
    tone(660, 661, 0.21, 0.03, "sine", 0.04)
    return
  }
  if (event === "hurt") {
    tone(138, 38, 0.22, 0.11, "triangle")
    return
  }
  if (now - last < 0.065) return
  last = now
  if (event === "hit" || event === "crit") {
    tone(770, 72, 0.084, 0.043, "triangle")
    tone(160, 50, 0.13, 0.076)
  } else if (["ice", "bolt", "soul", "wind"].includes(event)) tone(870, 128, 0.36, 0.038)
  else if (["fire", "smash", "spin", "rain", "meteor", "slash", "cast"].includes(event))
    tone(226, 36, 0.25, 0.056, "triangle")
}
