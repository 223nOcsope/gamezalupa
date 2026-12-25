import { chromium } from "playwright-core"
import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import path from "node:path"
const url = process.env.GAME_URL || "http://127.0.0.1:3000/"
const shots = process.env.SHOTS
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
})
const errors = []
async function snap(p, name) {
  if (!shots) return
  await p.screenshot({ path: path.resolve(shots, name + ".jpg"), quality: 91 })
}
const make = async (i, link) => {
  const p = await browser.newPage({ viewport: { width: 832, height: 520 } })
  p.on("pageerror", (err) => errors.push(err.message))
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text())
  })
  await p.goto(link)
  await p.locator("[data-hero=" + ["knight", "mage", "archer", "necro"][i] + "]").click()
  await p.locator("#nick").fill(["Искра", "Лёд", "Тень", "Кость"][i])
  await p.locator("form .primary").click()
  await p.locator("[data-act=ready]").waitFor()
  return p
}
try {
  const host = await make(0, url)
  assert.ok(host.url().includes("room="))
  const team = [host, ...(await Promise.all([1, 2, 3].map((i) => make(i, host.url()))))]
  await Promise.all(team.map((p) => p.locator("[data-act=ready]").click()))
  await host.waitForFunction(() => document.querySelectorAll(".person .yes").length === 4)
  await snap(host, "party")
  await host.locator("[data-act=start]").click()
  await Promise.all(team.map((p) => p.locator("#stage").waitFor()))
  for (const p of team) assert.equal(await p.locator("#team .art").count(), 3)
  console.log("Четыре изолированных профиля Chromium в одном бою")
  await host.keyboard.down("KeyD")
  await host.waitForTimeout(420)
  await host.keyboard.up("KeyD")
  await host.mouse.move(350, 320)
  await host.mouse.down()
  await host.keyboard.down("KeyQ")
  await host.waitForFunction(() => document.querySelector("#sec1").textContent !== "")
  await host.keyboard.up("KeyQ")
  await host.mouse.up()
  await snap(team[1], "combat")
  await host.waitForSelector(".results", { timeout: 85000 })
  await snap(host, "results")
  assert.equal(await host.locator(".results h1").textContent(), "Поражение")
  await host.locator("[data-act=again]").click()
  await Promise.all(team.map((p) => p.locator("[data-act=ready]").waitFor()))
  assert.equal(await host.locator(".person .yes").count(), 0)
  console.log("Движение, атака, умение, поражение и возврат в лобби проверены")
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
