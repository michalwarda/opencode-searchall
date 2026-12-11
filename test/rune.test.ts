// The Rune palette's pure helpers, and a check that the plugin folder is consistent with itself.
// The palette itself is exercised in the real app: see rune/README.md.

import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import format from "../rune/format.js"

const rune = join(import.meta.dir, "..", "rune")
const read = (name: string) => readFileSync(join(rune, name), "utf8")

describe("format.unwrap", () => {
  const output = { sessions: [], total: 0, status: { ready: true, syncing: false, messages: 0, sessions: 0 } }

  test("reads the server's { output } envelope, and a bare answer", () => {
    expect(format.unwrap({ ok: true, status: 200, json: { output } })).toEqual({ output })
    expect(format.unwrap({ ok: true, status: 200, json: output })).toEqual({ output })
  })

  test("says the server plugin is missing when the RPC is unknown", () => {
    const answer = format.unwrap({
      ok: false,
      status: 400,
      json: { _tag: "RpcError", type: "rpc.unavailable", message: "RPC is unavailable: searchall" },
    })
    expect(answer).toEqual({ error: "RPC is unavailable: searchall", missing: true, offline: false })
  })

  test("says the server is offline when nothing answered", () => {
    expect(format.unwrap({ ok: false, status: 0, error: "connection refused" })).toEqual({
      error: "connection refused",
      missing: false,
      offline: true,
    })
    expect(format.unwrap(undefined)).toMatchObject({ offline: true })
  })

  test("passes a server error's message on", () => {
    const answer = format.unwrap({ ok: false, status: 500, json: { type: "rpc.internal", message: "RPC call failed" } })
    expect(answer).toEqual({ error: "RPC call failed", missing: false, offline: false })
    expect(format.unwrap({ ok: false, status: 502 }).error).toBe("HTTP 502")
  })

  test("refuses an answer of another shape", () => {
    expect(format.unwrap({ ok: true, status: 200, json: { output: { nope: true } } }).error).toMatch(/can't read/)
    expect(format.unwrap({ ok: true, status: 200, json: null }).error).toMatch(/can't read/)
  })
})

describe("format.when", () => {
  // Noon UTC on 2026-12-11, in a zone one hour east.
  const now = Date.UTC(2026, 11, 11, 12, 0, 0)
  const hour = 3_600_000
  const clock = {
    now,
    offset: () => 3600,
    date: (ms: number, style: string) => `${style}@${new Date(ms).toISOString().slice(0, 16)}`,
    relativeDay: (days: number) => (days === -1 ? "yesterday" : null),
  }

  test("today is the time alone", () => {
    expect(format.when(now - 2 * hour, clock)).toStartWith("time@")
  })
  test("local midnight decides the day, not UTC's", () => {
    // 23:30 UTC the day before is 00:30 local: still today.
    expect(format.when(Date.UTC(2026, 11, 10, 23, 30), clock)).toStartWith("time@")
    expect(format.when(Date.UTC(2026, 11, 10, 22, 30), clock)).toStartWith("Yesterday time@")
  })
  test("this week keeps the time, older days drop it", () => {
    expect(format.when(now - 3 * 24 * hour, clock)).toStartWith("monthDayTime@")
    expect(format.when(now - 30 * 24 * hour, clock)).toStartWith("monthDay@")
  })
  test("another year shows the year", () => {
    expect(format.when(Date.UTC(2025, 5, 1), clock)).toStartWith("monthDayYear@")
  })
  test("a moment ahead of the clock gets a date, not a bare time", () => {
    expect(format.when(now + 3 * 24 * hour, clock)).toStartWith("monthDay@")
  })
  test("without a word for yesterday, it falls back to the date and time", () => {
    expect(format.when(now - 24 * hour, { ...clock, relativeDay: () => null })).toStartWith("monthDayTime@")
  })
})

describe("format.step and format.shorten", () => {
  test("wraps at both ends", () => {
    expect(format.step(0, -1, 5)).toBe(4)
    expect(format.step(4, 1, 5)).toBe(0)
    expect(format.step(2, 1, 5)).toBe(3)
    expect(format.step(3, 1, 0)).toBe(0)
  })
  test("shortens a home directory, and only that", () => {
    expect(format.shorten("/Users/sam/Projects/app")).toBe("~/Projects/app")
    expect(format.shorten("/home/sam")).toBe("~")
    expect(format.shorten("/srv/app")).toBe("/srv/app")
    expect(format.shorten(undefined)).toBe("")
  })
})

describe("the plugin folder", () => {
  const source = read("init.js")
  const catalog = JSON.parse(read("locales/en.json")) as Record<string, string>

  test("every message the palette asks for is in the catalog", () => {
    const literal = [...source.matchAll(/\bt\("([\w.]+)"/g)].map((match) => match[1]!)
    expect(literal.length).toBeGreaterThan(20)
    for (const key of literal) {
      const present = key in catalog || (`${key}.one` in catalog && `${key}.other` in catalog)
      expect(present ? key : `missing: ${key}`).toBe(key)
    }
    // Keys built at run time.
    for (const key of ["you", "agent", "offline.title", "failed.title"]) expect(key in catalog).toBe(true)
  })

  test("is CommonJS, as Rune's script engine requires", () => {
    for (const file of ["init.js", "format.js"]) {
      expect(read(file)).not.toMatch(/^\s*(import|export)\s/m)
      expect(read(file)).toMatch(/module\.exports\s*=/)
    }
  })

  test("its manifest names the window half and a contract", () => {
    const manifest = read("plugin.toml")
    expect(manifest).toMatch(/^id = "searchall"$/m)
    expect(manifest).toMatch(/^contract = "1\.\d+"$/m)
    // The same version as the package.
    const version = JSON.parse(readFileSync(join(rune, "..", "package.json"), "utf8")).version
    expect(manifest).toContain(`version = "${version}"`)
  })

  test("calls the RPC the server part registers", () => {
    const rpc = readFileSync(join(rune, "..", "src", "rpc.ts"), "utf8")
    const id = /id: "([\w-]+)"/.exec(rpc)![1]
    expect(source).toContain(`const RPC = "${id}";`)
    for (const method of ["search", "rebuild"]) {
      expect(rpc).toMatch(new RegExp(`\\b${method}: \\{`))
      expect(source).toContain(`call("${method}"`)
    }
  })
})