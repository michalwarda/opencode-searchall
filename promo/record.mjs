// Records a promo cut, one frame at a time.
//
//   node promo/record.mjs <launch|loop> <16x9|4x5> <framesDir>
//
// Chrome's clock is frozen and stepped by exactly one frame per screenshot, so the plugin's own timers (its search
// debounce) run in video time, and the stage's animations are set for that same moment. Typing is real keyboard
// input into the real UI; every result on screen came back from the real search. The only thing the frozen clock
// cannot slow down is the search request itself, which takes a few milliseconds and lands within one frame.

import { chromium } from "playwright-core"
import { mkdirSync, rmSync } from "node:fs"
import { join } from "node:path"

const [cut = "launch", format = "16x9", out = "frames"] = process.argv.slice(2)
const FPS = 30
const NAME = "opencode-searchall"
const sizes = {
  // 1152 x 648 at 5/3 is exactly 1920 x 1080, with the window filling three quarters of the frame.
  "16x9": { width: 1152, height: 648, scale: 5 / 3 },
  "4x5": { width: 600, height: 750, scale: 1.8 },
}
const size = sizes[format]
const wide = format === "16x9"

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: "chrome", headless: true })
const page = await browser.newPage({
  viewport: { width: size.width, height: size.height },
  deviceScaleFactor: size.scale,
  colorScheme: "dark",
})
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 4517}/?format=${format}`)
await page.evaluate(async () => {
  await Promise.all([440, 480, 530, 560, 600, 650].map((weight) => document.fonts.load(`${weight} 20px Inter`)))
  await document.fonts.load('400 12px "IBM Plex Mono"')
  await document.fonts.ready
})
await page.clock.install()

let frame = 0
const now = () => frame / FPS
const stage = (method, ...args) => page.evaluate(([name, values]) => window.__stage[name](...values), [method, args])
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function shoot() {
  await page.clock.runFor(1000 / FPS)
  // Let a search that this tick started come back before the frame is taken.
  for (let tries = 0; tries < 400 && !(await page.evaluate(() => window.__stage.idle())); tries++) await sleep(5)
  await page.evaluate((time) => window.__stage.set(time), now())
  await page.screenshot({ path: join(out, `f${String(frame).padStart(5, "0")}.jpg`), type: "jpeg", quality: 97 })
  frame++
}
/** Renders frames up to `time`. */
async function until(time) {
  while (now() < time - 1e-6) await shoot()
}

// A fixed seed, so two renders type with the same rhythm.
let seed = 7
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

/** Types like a person: uneven, a beat longer after a word. Returns when the last key has been pressed. */
async function type(text, start) {
  let time = start
  for (const char of text) {
    await until(time)
    await page.keyboard.type(char)
    await stage("typed", now())
    time += 0.062 + random() * 0.05 + (char === " " ? 0.07 : 0)
  }
  return time
}

const keys = '<span class="keys"><kbd>⌘</kbd><kbd>⇧</kbd><kbd>F</kbd></span>'
const first = '.osa-row[data-index="0"]'

/** Brings the window in. `instant` for a cut that starts with it already open. */
async function open(at, instant = false) {
  await until(at)
  await page.keyboard.press("Meta+Shift+F")
  await page.waitForSelector(".osa-field")
  await stage("tween", "window.opacity", 1, at, instant ? 0 : 0.22, "out")
  await stage("tween", "window.scale", 1, at, instant ? 0 : 0.5, "spring")
  await stage("tween", "window.y", 0, at, instant ? 0 : 0.5, "spring")
}

/** The point of the whole thing: the title has none of the words, the conversation has all of them. */
async function reveal(at) {
  await until(at)
  await stage("caption", "the title says nothing about locks. <em>the answer does.</em>", at + 0.05)
  await stage("ring", `${first} .osa-title`)
  await stage("tween", "ring.opacity", 1, at + 0.45, 0.35, "out")
  await stage("tween", "dim", 1, at, 0.55)
  if (wide) {
    await stage("focus", first, 1.26, at, 0.85, [0.5, 0.55])
    // A slow push while it is being read, so the frame is never dead still.
    await stage("focus", first, 1.3, at + 0.85, 2.6, [0.5, 0.55], "linear")
  }
  const end = at + 3.3
  await until(end)
  await stage("tween", "ring.opacity", 0, end, 0.25)
  await stage("tween", "dim", 0, end + 0.1, 0.5)
  if (wide) await stage("reset", end, 0.75)
  return end
}

async function endCard(at) {
  await stage("caption", "", at)
  await stage("tween", "window.opacity", 0, at, 0.28, "in")
  await stage("tween", "window.scale", 0.97, at, 0.28, "in")
  await stage(
    "end",
    `<h1>opencode<span>-</span>searchall</h1>
     <p>search everything you and your agents said</p>
     <code>"plugins": [<b>"${NAME}"</b>]</code>
     <small>MIT · local index · nothing leaves your machine</small>`,
  )
  await stage("tween", "end.opacity", 1, at + 0.3, 0.45, "out")
  await until(at + 2.9)
}

if (cut === "launch") {
  // 1. The problem. On screen from the very first frame: this is what the feed shows before anyone presses play.
  await stage("intro", "the agent already fixed this once.", "which chat was it?")
  await stage("tween", "intro.opacity", 1, 0, 0)
  await stage("tween", "intro.scroll", 560, 0, 3.0, "linear")
  await stage("tween", "intro.opacity", 0, 2.2, 0.3, "in")

  // 2. One shortcut.
  await stage("caption", `${keys} <em>searches what was said, not the title</em>`, 2.4)
  await open(2.5)

  // 3. The words you remember.
  const typed = await type("lock timeout migration", 3.2)
  const found = await reveal(typed + 0.75)

  // 4. It is not one lucky hit.
  await stage("caption", "every conversation. every folder. <em>subagents too.</em>", found + 0.2)
  for (const at of [found + 0.95, found + 1.35, found + 1.75]) {
    await until(at)
    await page.keyboard.press("ArrowDown")
  }

  // 5. And it keeps up with you.
  const again = found + 2.6
  await until(again)
  await page.keyboard.press("Meta+A")
  await page.keyboard.press("Backspace")
  await stage("typed", now())
  await stage("caption", "as fast as you type.", again + 0.05)
  const second = await type("thundering herd", again + 0.4)

  await endCard(second + 1.7)
}

if (cut === "loop") {
  // The short version, for replies and the README: no setup, just the search and the point.
  await stage("caption", `${keys} <em>searches what was said, not the title</em>`, -1)
  await open(0, true)
  const typed = await type("lock timeout migration", 0.7)
  const found = await reveal(typed + 0.75)
  await until(found + 1.3)
}

await browser.close()
console.log(`${cut} ${format}: ${frame} frames, ${(frame / FPS).toFixed(1)}s -> ${out}`)
