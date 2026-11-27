// The recording stage.
//
// It runs the plugin's real desktop UI (src/gui.tsx) against a stand-in for OpenCode's host API, styled by the
// app's own stylesheet, and searches through the real store on a fictional database. Around that it adds what a
// video needs and the app does not have: a camera, captions, an opening scene and an end card.
//
// Nothing here moves on its own. The recorder calls `__stage.set(time)` before every frame, and everything animated
// is a pure function of that time, so a render is repeatable frame for frame.

import { createSignal, For, onMount, type JSX } from "solid-js"
import { render } from "solid-js/web"
import plugin from "../../src/gui"
import { Command, Style } from "./stub-gui"

const params = new URLSearchParams(location.search)
const format = params.get("format") ?? "16x9"
document.documentElement.dataset.format = format
document.documentElement.dataset.colorScheme = params.get("scheme") ?? "dark"

// ---------------------------------------------------------------------------------------------------------------------
// Host stand-in: the same elements, attributes and classes as the app's components, so the app's stylesheet applies.

const messages = (plugin as any).i18n.en as Record<string, string>
const fill = (text: string, values: Record<string, unknown> = {}) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ""))

const [dialogs, setDialogs] = createSignal<{ render: (handle: { close(): void }) => JSX.Element }[]>([])
const commands: any[] = []
let pending = 0

const icons: Record<string, string> = {
  "magnifying-glass": "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10Zm3.5-1.5L14 14",
  folder: "M2 4.5h4l1.5 1.5H14v6.5H2z",
}

const ui = {
  Icon: (props: any) => {
    const size = props.size === "small" ? 14 : props.size === "large" ? 20 : 16
    return (
      <svg data-slot="icon-svg" class={props.class} width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path d={icons[props.name] ?? ""} stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
    )
  },
  Keybind: (props: any) => (
    <div data-component="keybind-v2" data-variant="neutral" class={props.class}>
      <For each={props.keys}>
        {(key: string) => (
          <div data-slot="keybind-v2-key">
            <span data-slot="keybind-v2-label">{key}</span>
          </div>
        )}
      </For>
    </div>
  ),
  Dialog: (props: any) => (
    <>
      <div data-component="dialog-overlay" />
      <div data-component="dialog-v2" data-size={props.size}>
        <div data-slot="dialog-container">
          <div data-slot="dialog-content">
            <div data-slot="dialog-header">
              <div data-slot="dialog-title-group">
                <h2 data-slot="dialog-title">{props.title}</h2>
              </div>
            </div>
            <div data-slot="dialog-body" class="min-h-0">
              <div data-scrollable class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {props.children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  ),
  Loader: () => <span />,
}

const ctx = {
  id: "searchall",
  ui,
  t: (key: string, values?: Record<string, unknown>) => fill(messages[key] ?? key, values),
  plural: (key: string, count: number, values?: Record<string, unknown>) =>
    fill(messages[`${key}.${count === 1 ? "one" : "other"}`] ?? key, { ...values, count }),
  add: (registry: unknown, item: any) => {
    if (registry === Style) document.head.appendChild(Object.assign(document.createElement("style"), { textContent: item }))
    if (registry === Command) commands.push(typeof item === "function" ? item() : item)
  },
  dialogs: {
    active: () => dialogs().length > 0,
    open: (renderDialog: (handle: { close(): void }) => JSX.Element) => {
      const entry = { render: renderDialog }
      const close = () => setDialogs((list) => list.filter((item) => item !== entry))
      setDialogs((list) => [...list, entry])
      return { close }
    },
  },
  tabs: { open: () => {} },
  servers: { list: () => ["sidecar"], get: (id: string) => ({ id, builtin: true }) },
  keybinds: {
    matches: (command: string, event: KeyboardEvent) =>
      command === "searchall.open" && event.metaKey && event.shiftKey && event.key.toLowerCase() === "f",
  },
  locale: { locale: () => "en-US" },
  toast: { show: () => ({ dismiss() {} }) },
  client: {
    rpc: () =>
      new Proxy(
        {},
        {
          get: (_, method: string) => async (input: unknown) => {
            pending++
            try {
              const response = await fetch(`/rpc/${method}`, { method: "POST", body: JSON.stringify(input) })
              if (!response.ok) throw new Error(await response.text())
              return await response.json()
            } finally {
              pending--
            }
          },
        },
      ),
  },
}

function App() {
  ;(plugin as any).setup(ctx)
  return (
    <For each={dialogs()}>
      {(entry) => (
        <div onKeyDown={(event) => event.key === "Escape" && setDialogs((list) => list.filter((item) => item !== entry))}>
          {entry.render({ close: () => setDialogs((list) => list.filter((item) => item !== entry)) })}
        </div>
      )}
    </For>
  )
}

const world = document.getElementById("world")!
render(() => <App />, document.getElementById("root")!)

// ---------------------------------------------------------------------------------------------------------------------
// The stage: properties that change over time, as keyframes.

type Ease = "linear" | "in" | "out" | "inOut" | "spring"
const eases: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  // Settles a little past the target and comes back, like a window that was pushed into place.
  spring: (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2,
}

interface Key {
  at: number
  duration: number
  to: number
  ease: Ease
}

const initial: Record<string, number> = {
  "camera.x": 0,
  "camera.y": 0,
  "camera.scale": 1,
  "window.opacity": 0,
  "window.scale": 0.96,
  "window.y": 14,
  "intro.opacity": 0,
  "intro.scroll": 0,
  "end.opacity": 0,
  "ring.opacity": 0,
  dim: 0,
}
const tracks = new Map<string, Key[]>()

function tween(name: string, to: number, at: number, duration = 0, ease: Ease = "inOut") {
  const keys = tracks.get(name) ?? []
  keys.push({ at, duration, to, ease })
  keys.sort((a, b) => a.at - b.at)
  tracks.set(name, keys)
}

function value(name: string, time: number) {
  let current = initial[name] ?? 0
  for (const key of tracks.get(name) ?? []) {
    if (time < key.at) break
    const progress = key.duration <= 0 ? 1 : Math.min(1, (time - key.at) / key.duration)
    current = current + (key.to - current) * eases[key.ease](progress)
    if (progress < 1) break
  }
  return current
}

const captions: { at: number; element: HTMLElement }[] = []
const captionLayer = document.getElementById("caption")!
const intro = document.getElementById("intro")!
const introList = document.getElementById("intro-list")!
const end = document.getElementById("end")!
const ring = document.getElementById("ring")!
const caret = document.getElementById("caret")!
let typedAt = 0
let ringTarget: string | undefined

/** Where an element sits in the world, with the camera taken out. With `text`, the box of its text alone. */
function rect(selector: string, text = false) {
  const element = document.querySelector(selector)
  if (!element) return undefined
  const range = document.createRange()
  range.selectNodeContents(element)
  const box = text ? range.getBoundingClientRect() : element.getBoundingClientRect()
  const matrix = new DOMMatrix(getComputedStyle(world).transform)
  const scale = matrix.a || 1
  return {
    x: (box.left - matrix.e) / scale,
    y: (box.top - matrix.f) / scale,
    width: box.width / scale,
    height: box.height / scale,
  }
}

const stage = {
  /** Renders every animated property for one moment. */
  set(time: number) {
    const scale = value("camera.scale", time)
    world.style.transform = `translate(${value("camera.x", time)}px, ${value("camera.y", time)}px) scale(${scale})`

    const root = document.documentElement.style
    root.setProperty("--window-opacity", String(value("window.opacity", time)))
    root.setProperty("--window-scale", String(value("window.scale", time)))
    root.setProperty("--window-y", `${value("window.y", time)}px`)
    root.setProperty("--dim", String(value("dim", time)))

    intro.style.opacity = String(value("intro.opacity", time))
    intro.style.visibility = value("intro.opacity", time) <= 0.001 ? "hidden" : "visible"
    introList.style.transform = `translateY(${-value("intro.scroll", time)}px)`
    end.style.opacity = String(value("end.opacity", time))
    end.style.transform = `translateY(${(1 - value("end.opacity", time)) * 10}px)`
    end.style.visibility = value("end.opacity", time) <= 0.001 ? "hidden" : "visible"

    // Captions cross-fade: each one rises in, and leaves as the next arrives.
    captions.forEach((caption, index) => {
      const next = captions[index + 1]
      const fadeIn = eases.out(Math.max(0, Math.min(1, (time - caption.at) / 0.32)))
      const fadeOut = next ? eases.in(Math.max(0, Math.min(1, (time - (next.at - 0.14)) / 0.16))) : 0
      caption.element.style.opacity = String(time < caption.at ? 0 : fadeIn * (1 - fadeOut))
      caption.element.style.transform = `translateY(${(1 - fadeIn) * 10 - fadeOut * 6}px)`
    })

    // The text caret. Screenshots leave the native one out, so draw it: solid while typing, blinking when idle.
    const field = document.querySelector<HTMLInputElement>(".osa-field")
    const shown = !!field && value("window.opacity", time) > 0.9 && (time - typedAt < 0.5 || (time - typedAt) % 1.06 < 0.53)
    caret.style.visibility = shown ? "visible" : "hidden"
    if (field && shown) {
      const style = getComputedStyle(field)
      const context = document.createElement("canvas").getContext("2d")!
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      ;(context as any).letterSpacing = style.letterSpacing
      const box = rect(".osa-field")!
      caret.style.left = `${box.x + context.measureText(field.value).width + 1}px`
      caret.style.top = `${box.y + box.height / 2 - 10}px`
    }

    const target = ringTarget ? rect(ringTarget, true) : undefined
    ring.style.opacity = String(target ? value("ring.opacity", time) : 0)
    if (target) {
      const grow = (1 - value("ring.opacity", time)) * 6
      Object.assign(ring.style, {
        left: `${target.x - 8 - grow}px`,
        top: `${target.y - 4 - grow}px`,
        width: `${target.width + 16 + grow * 2}px`,
        height: `${target.height + 8 + grow * 2}px`,
      })
    }
  },

  tween,

  caption(html: string, at: number) {
    const element = Object.assign(document.createElement("div"), { className: "caption", innerHTML: html })
    element.style.opacity = "0"
    captionLayer.append(element)
    captions.push({ at, element })
  },

  /** Moves the camera so `selector` fills the frame at `scale`, its centre at the given point of the viewport. */
  focus(
    selector: string,
    scale: number,
    at: number,
    duration: number,
    anchor: [number, number] = [0.5, 0.5],
    ease: Ease = "inOut",
  ) {
    const box = rect(selector)
    if (!box) throw new Error(`nothing matches ${selector}`)
    tween("camera.scale", scale, at, duration, ease)
    tween("camera.x", innerWidth * anchor[0] - (box.x + box.width / 2) * scale, at, duration, ease)
    tween("camera.y", innerHeight * anchor[1] - (box.y + box.height / 2) * scale, at, duration, ease)
  },

  /** Back to the whole window. */
  reset(at: number, duration: number) {
    tween("camera.scale", 1, at, duration)
    tween("camera.x", 0, at, duration)
    tween("camera.y", 0, at, duration)
  },

  /** A drawn outline around something in the UI, to say "this". */
  ring(selector: string | undefined) {
    ringTarget = selector
  },

  typed(time: number) {
    typedAt = time
  },

  async intro(headline: string, sub: string) {
    const sessions = (await (await fetch("/demo/sessions")).json()) as { title: string; directory: string; when: string }[]
    document.getElementById("intro-text")!.innerHTML = `<h1>${headline}</h1><p>${sub}</p>`
    // Twice over, so the list can scroll for as long as the scene lasts.
    introList.innerHTML = [...sessions, ...sessions]
      .map(
        (session) =>
          `<div class="intro-row"><div class="intro-title">${session.title}</div><div class="intro-meta"><span>${session.directory}</span><span>${session.when}</span></div></div>`,
      )
      .join("")
  },

  end(html: string) {
    end.innerHTML = html
  },

  /** True once no search is in flight, so a frame never shows a half-arrived result. */
  idle: () => pending === 0,
}

;(window as any).__stage = stage
stage.set(0)
