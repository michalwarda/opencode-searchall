import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdtempSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createStore, parse, snippet } from "../src/store"
import { addMessage, addSession, buildDemoDatabase, sessionID } from "./fixture"

const dir = mkdtempSync(join(tmpdir(), "searchall-test-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A fresh demo database and a store on it, already indexed. */
async function setup(name: string, options: Parameters<typeof buildDemoDatabase>[1] = {}) {
  const source = join(dir, `${name}.db`)
  const built = buildDemoDatabase(source, options)
  const store = createStore({ source, index: join(dir, `${name}.index.db`) })
  await store.sync()
  return { source, store, built }
}

const titles = (output: Awaited<ReturnType<ReturnType<typeof createStore>["search"]>>) =>
  output.sessions.map((session) => session.title)
const text = (parts: { text: string }[]) => parts.map((part) => part.text).join("")

describe("search", () => {
  let store: ReturnType<typeof createStore>
  let built: { sessions: number; messages: number }
  beforeAll(async () => {
    ;({ store, built } = await setup("search"))
  })

  test("indexes every conversation and message", () => {
    const status = store.status()
    expect(status.ready).toBe(true)
    expect(status.sessions).toBe(built.sessions)
    expect(status.messages).toBe(built.messages)
  })

  test("finds a conversation by what was said, when the title has none of the words", async () => {
    const output = await store.search({ query: "lock timeout migration" })
    expect(output.sessions[0]!.title).toBe("Ship invoices v2 schema")
    expect(output.sessions[0]!.title.toLowerCase()).not.toMatch(/lock|timeout|migration/)
    expect(output.sessions[0]!.directory).toBe("/Users/sam/Projects/billing-api")
  })

  test("puts conversations with every word in one message before partial ones", async () => {
    const output = await store.search({ query: "lock timeout migration" })
    const flags = output.sessions.map((session) => session.partial)
    expect(flags.slice().sort()).toEqual(flags)
    expect(flags).toContain(false)
    expect(flags).toContain(true)
    expect(titles(output).filter((_, index) => !flags[index])).toEqual([
      "Ship invoices v2 schema",
      "Explore how other teams run migrations",
      "Plan zero-downtime deploys",
    ])
  })

  test("matches substrings, in any case", async () => {
    expect(titles(await store.search({ query: "migrat" }))).toContain("Ship invoices v2 schema")
    expect(titles(await store.search({ query: "ACCESS exclusive" }))).toEqual(["Ship invoices v2 schema"])
  })

  test("keeps a quoted phrase together", async () => {
    expect(titles(await store.search({ query: '"token bucket in Redis"' }))).toEqual(["Rate limiter for the public API"])
    expect((await store.search({ query: '"Redis in bucket token"' })).sessions).toEqual([])
  })

  test("handles terms too short for the trigram index", async () => {
    const output = await store.search({ query: "CI" })
    expect(titles(output)).toContain("Why is checkout flaky on CI")
    const both = await store.search({ query: "CI webhook" })
    expect(both.sessions[0]!.title).toBe("Why is checkout flaky on CI")
  })

  test("previews show the matching text, best preview first", async () => {
    const [session] = (await store.search({ query: "lock timeout migration" })).sessions
    const first = session!.matches[0]!
    const hits = new Set(first.snippet.filter((part) => part.hit).map((part) => part.text.toLowerCase()))
    expect(hits).toEqual(new Set(["lock", "timeout", "migration"]))
    expect(session!.hits).toBe(3)
  })

  test("sorts by newest by default and by relevance on request", async () => {
    const recent = await store.search({ query: "timeout" })
    const times = recent.sessions.map((session) => session.time)
    expect(times).toEqual(times.slice().sort((a, b) => b - a))
    const relevance = await store.search({ query: "timeout", sort: "relevance" })
    expect(new Set(titles(relevance))).toEqual(new Set(titles(recent)))
  })

  test("marks subagents and archived conversations", async () => {
    const sub = (await store.search({ query: "pgroll" })).sessions[0]!
    expect(sub.parentID).toBe(sessionID(0))
    expect(sub.parentTitle).toBe("Ship invoices v2 schema")
    expect((await store.search({ query: "three-way toggle" })).sessions[0]!.archived).toBe(true)
  })

  test("ignores a single letter typed after real words", async () => {
    const typing = await store.search({ query: "lock timeout m" })
    const done = await store.search({ query: "lock timeout" })
    expect(titles(typing)).toEqual(titles(done))
  })

  test("returns nothing for nothing, and survives odd input", async () => {
    expect((await store.search({ query: "   " })).sessions).toEqual([])
    expect((await store.search({ query: "zzqqxxnotthere" })).sessions).toEqual([])
    for (const query of ['"', 'a"b', "100% _done_", "AND OR NOT *", "(lock)", "\\", "' or 1=1 --"])
      await expect(store.search({ query })).resolves.toBeDefined()
  })

  test("respects the limit and still reports the total", async () => {
    const output = await store.search({ query: "the", limit: 3 })
    expect(output.sessions.length).toBe(3)
    expect(output.total).toBeGreaterThan(3)
  })
})

describe("indexing", () => {
  test("leaves out tool output and reasoning", async () => {
    const { source, store } = await setup("tools", { small: true })
    const db = new Database(source)
    addMessage(db, {
      id: "msg_tool",
      session: sessionID(0),
      seq: 50,
      role: "agent",
      text: "The build is green.",
      time: Date.now(),
      extra: [
        { type: "reasoning", text: "PRIVATEREASONINGTOKEN" },
        { type: "tool", name: "shell", state: { status: "completed", output: "TOOLOUTPUTTOKEN" } },
      ],
    })
    db.close()
    await store.sync()
    expect(titles(await store.search({ query: "build is green" }))).toEqual(["Ship invoices v2 schema"])
    expect((await store.search({ query: "TOOLOUTPUTTOKEN" })).sessions).toEqual([])
    expect((await store.search({ query: "PRIVATEREASONINGTOKEN" })).sessions).toEqual([])
  })

  test("picks up new messages, new conversations and deleted ones", async () => {
    const { source, store } = await setup("sync", { small: true })
    const db = new Database(source)
    addMessage(db, { id: "msg_new", session: sessionID(2), seq: 50, role: "you", text: "add a kumquat test", time: Date.now() })
    addSession(db, { id: "ses_new", title: "Brand new", directory: "/Users/sam/Projects/new", time: Date.now() })
    addMessage(db, { id: "msg_new2", session: "ses_new", seq: 0, role: "agent", text: "Persimmon is ready.", time: Date.now() })
    db.run("delete from session_message where session_id = ?", [sessionID(4)])
    db.run("delete from session_v2 where id = ?", [sessionID(4)])
    db.close()

    await store.sync()
    expect(titles(await store.search({ query: "kumquat" }))).toEqual(["Why is checkout flaky on CI"])
    expect(titles(await store.search({ query: "persimmon" }))).toEqual(["Brand new"])
    expect((await store.search({ query: '"token bucket"' })).sessions).toEqual([])
  })

  test("re-reads a reply that was still streaming", async () => {
    const { source, store } = await setup("stream", { small: true })
    const db = new Database(source)
    const now = Date.now()
    addMessage(db, { id: "msg_stream", session: sessionID(0), seq: 60, role: "agent", text: "The answer is", time: now })
    db.close()
    await store.sync()
    expect((await store.search({ query: "quokka" })).sessions).toEqual([])

    const again = new Database(source)
    again.run("update session_message set data = ? where id = 'msg_stream'", [
      JSON.stringify({ content: [{ type: "text", text: "The answer is a quokka." }] }),
    ])
    again.close()
    await store.sync()
    expect(titles(await store.search({ query: "quokka" }))).toEqual(["Ship invoices v2 schema"])
  })

  test("reads assistant text from session_part, where newer OpenCode versions keep it", async () => {
    const { source, store } = await setup("parts", { small: true, parts: true })
    const db = new Database(source)
    const now = Date.now()
    addMessage(db, { id: "msg_parts", session: sessionID(3), seq: 70, role: "agent", text: "", time: now })
    db.run("insert into session_part values ('msg_parts', ?, 0, 'reasoning', ?, ?, ?)", [sessionID(3), now, now, JSON.stringify({ type: "reasoning", text: "HIDDENPART" })])
    db.run("insert into session_part values ('msg_parts', ?, 1, 'text', ?, ?, ?)", [sessionID(3), now, now, JSON.stringify({ type: "text", text: "Ship it behind the narwhal flag." })])
    db.close()
    await store.sync()
    expect(titles(await store.search({ query: "narwhal flag" }))).toEqual(["Plan zero-downtime deploys"])
    expect((await store.search({ query: "HIDDENPART" })).sessions).toEqual([])
  })

  test("never writes to OpenCode's database", async () => {
    const source = join(dir, "readonly.db")
    buildDemoDatabase(source, { small: true })
    const before = statSync(source)
    const store = createStore({ source, index: join(dir, "readonly.index.db") })
    await store.sync()
    await store.search({ query: "lock timeout" })
    const after = statSync(source)
    expect(after.mtimeMs).toBe(before.mtimeMs)
    expect(after.size).toBe(before.size)
  })

  test("rebuilds from scratch", async () => {
    const { store, built } = await setup("rebuild", { small: true })
    await store.rebuild()
    expect(store.status().messages).toBe(built.messages)
    expect(titles(await store.search({ query: "lock timeout migration" }))[0]).toBe("Ship invoices v2 schema")
  })

  test("says so when the database is missing", async () => {
    const store = createStore({ source: join(dir, "nope.db"), index: join(dir, "nope.index.db") })
    await expect(store.sync()).rejects.toThrow(/not found/)
    expect(store.status().error).toMatch(/not found/)
  })
})

describe("parse", () => {
  test("splits on whitespace, lowercases, and drops repeats", () => {
    expect(parse("  Lock   timeout LOCK ")).toEqual(["lock", "timeout"])
  })
  test("keeps quoted phrases whole", () => {
    expect(parse('retry "lock timeout" now')).toEqual(["retry", "lock timeout", "now"])
  })
  test("ignores empty input and stray quotes", () => {
    expect(parse("")).toEqual([])
    expect(parse('"')).toEqual([])
  })
})

describe("snippet", () => {
  const long = `${"filler words ".repeat(40)}the lock timeout hit during the migration ${"more filler ".repeat(40)}`

  test("cuts around the match and marks every hit", () => {
    const parts = snippet(long, ["lock", "timeout", "migration"])
    expect(parts[0]).toEqual({ text: "…", hit: false })
    expect(parts.at(-1)).toEqual({ text: "…", hit: false })
    expect(parts.filter((part) => part.hit).map((part) => part.text)).toEqual(["lock", "timeout", "migration"])
    expect(text(parts).length).toBeLessThan(320)
  })

  test("anchors where the most telling terms are, not on the first common word", () => {
    const body = `a timeout here. ${"padding ".repeat(60)} then the lock timeout migration cluster.`
    expect(text(snippet(body, ["lock", "timeout", "migration"]))).toContain("lock timeout migration cluster")
  })

  test("strips markdown noise", () => {
    const parts = snippet("## Fix\n\n**Set** `lock_timeout` now.\n\n| a | b |\n|---|---:|\n| 1 | 2 |", ["lock"])
    expect(text(parts)).not.toMatch(/\*\*|`|##|---/)
  })

  test("next to longer terms, marks a one or two letter term only as a whole word", () => {
    const hits = (terms: string[]) =>
      snippet("the CI run is specific to this circuit", terms)
        .filter((part) => part.hit)
        .map((part) => part.text)
    expect(hits(["ci", "run"])).toEqual(["CI", "run"])
    expect(hits(["ci"])).toEqual(["CI", "ci", "ci"])
  })

  test("returns the start of the text when nothing matches", () => {
    expect(text(snippet("plain text without it", ["zebra"]))).toBe("plain text without it")
  })
})
