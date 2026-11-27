// Full-text index over OpenCode conversations.
//
// OpenCode keeps every session in one SQLite database but only indexes titles.
// This module reads that database (read-only, never written) and maintains a
// separate trigram FTS5 index of the text people and agents wrote: user
// prompts and assistant replies. Tool calls, tool output and reasoning are
// left out on purpose, they are ~99% of the bytes and almost never what you
// are trying to remember.
//
// The index is a cache. Deleting it just triggers a rebuild.

import { Database } from "bun:sqlite"
import { existsSync, mkdirSync, rmSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

const SCHEMA = "2"
/** How far behind the newest indexed message each sync re-reads, to pick up text that was still streaming. */
const LOOKBACK = 3 * 60 * 60 * 1000
/** Rows per write transaction. Small enough that one chunk never stalls the server's event loop. */
const CHUNK = 200
/** Minimum time between incremental syncs triggered by searches. */
const THROTTLE = 3000
/** Most matching messages considered per query before grouping by session. */
const CANDIDATES = 3000
/** Matching messages read per session, to pick the most telling previews from. */
const CANDIDATES_PER_SESSION = 6
const SNIPPETS_PER_SESSION = 3

export interface StoreOptions {
  /** OpenCode's database. Defaults to `$XDG_DATA_HOME/opencode/opencode.db`. */
  readonly source?: string
  /** Where the search index lives. Defaults to `$XDG_CACHE_HOME/opencode-searchall/index.db`. */
  readonly index?: string
}

export interface SearchInput {
  readonly query: string
  readonly sort?: "recent" | "relevance"
  readonly limit?: number
}

export interface SnippetPart {
  readonly text: string
  readonly hit: boolean
}

export interface Match {
  readonly messageID: string
  readonly role: "user" | "assistant"
  readonly time: number
  readonly snippet: SnippetPart[]
}

export interface SessionResult {
  readonly id: string
  readonly title: string
  readonly directory: string
  readonly parentID?: string
  readonly parentTitle?: string
  readonly archived: boolean
  /** Time of the newest matching message. */
  readonly time: number
  /** Matching messages in this session. */
  readonly hits: number
  /** True when no single message holds every search term. */
  readonly partial: boolean
  readonly matches: Match[]
}

export interface Status {
  /** False until the first full pass over the history has finished. */
  readonly ready: boolean
  readonly syncing: boolean
  readonly progress?: { readonly done: number; readonly total: number }
  readonly messages: number
  readonly sessions: number
  readonly error?: string
}

export interface SearchOutput {
  readonly sessions: SessionResult[]
  /** Sessions that matched, before `limit`. */
  readonly total: number
  readonly status: Status
}

interface Shared {
  syncing?: Promise<void>
  progress?: { done: number; total: number }
  synced: number
  error?: string
}

// Every location the server loads gets its own plugin instance, all in one process. They share one index, so they
// share the in-flight sync too.
const shared: Map<string, Shared> = ((globalThis as Record<symbol, unknown>)[Symbol.for("opencode-searchall")] ??=
  new Map()) as Map<string, Shared>

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export function resolvePaths(options: StoreOptions = {}) {
  const data = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
  const cache = process.env.XDG_CACHE_HOME || join(homedir(), ".cache")
  return {
    source: options.source || join(data, "opencode", "opencode.db"),
    index: options.index || join(cache, "opencode-searchall", "index.db"),
  }
}

/** Text of a user prompt, or the text parts an assistant message stores inline (older OpenCode versions). */
const TEXT = `case m.type
  when 'user' then json_extract(m.data, '$.text')
  else (
    select group_concat(json_extract(j.value, '$.text'), char(10) || char(10))
    from json_each(m.data, '$.content') j
    where json_extract(j.value, '$.type') = 'text'
  )
end`

interface MessageRow {
  id: string
  session_id: string
  type: string
  seq: number
  time_created: number
  text: string | null
}

interface PartRow {
  message_id: string
  session_id: string
  ordinal: number
  time_created: number
  role: string | null
  text: string | null
}

export function createStore(options: StoreOptions = {}) {
  const paths = resolvePaths(options)
  const state = shared.get(paths.index) ?? { synced: 0 }
  shared.set(paths.index, state)

  function openSource() {
    if (!existsSync(paths.source)) throw new Error(`OpenCode database not found at ${paths.source}`)
    const db = new Database(paths.source, { readonly: true })
    db.run("pragma busy_timeout = 5000")
    return db
  }

  function openIndex() {
    mkdirSync(dirname(paths.index), { recursive: true })
    const db = new Database(paths.index, { create: true })
    db.run("pragma busy_timeout = 10000")
    db.run("pragma journal_mode = wal")
    db.run("pragma synchronous = normal")
    db.run("create table if not exists meta (key text primary key, value text not null)")
    const version = db.query<{ value: string }, []>("select value from meta where key = 'schema'").get()?.value
    if (version !== SCHEMA) {
      db.run("drop table if exists fts")
      db.run("drop table if exists doc")
      db.run("drop table if exists sess")
      db.run("delete from meta")
      db.run(`create table doc (
        id integer primary key,
        session_id text not null,
        message_id text not null,
        ord integer not null,
        role text not null,
        time integer not null,
        text text not null,
        unique (message_id, ord)
      )`)
      db.run("create index doc_session on doc (session_id)")
      db.run("create table sess (session_id text primary key)")
      db.run("create virtual table fts using fts5 (text, content = 'doc', content_rowid = 'id', tokenize = 'trigram')")
      db.run("create trigger doc_ai after insert on doc begin insert into fts (rowid, text) values (new.id, new.text); end")
      db.run(
        "create trigger doc_ad after delete on doc begin insert into fts (fts, rowid, text) values ('delete', old.id, old.text); end",
      )
      db.run(`create trigger doc_au after update of text on doc begin
        insert into fts (fts, rowid, text) values ('delete', old.id, old.text);
        insert into fts (rowid, text) values (new.id, new.text);
      end`)
      db.run("insert into meta (key, value) values ('schema', ?)", [SCHEMA])
    }
    return db
  }

  function writer(index: Database) {
    const find = index.query<{ id: number; text: string }, [string, number]>(
      "select id, text from doc where message_id = ? and ord = ?",
    )
    const insert = index.query(
      "insert into doc (session_id, message_id, ord, role, time, text) values (?, ?, ?, ?, ?, ?)",
    )
    const update = index.query("update doc set text = ?, session_id = ? where id = ?")
    const remove = index.query("delete from doc where id = ?")

    const put = (sessionID: string, messageID: string, ord: number, role: string, time: number, text: string | null) => {
      const existing = find.get(messageID, ord)
      const next = text?.trim() ? text : undefined
      if (!next) {
        if (existing) remove.run(existing.id)
        return
      }
      if (!existing) {
        insert.run(sessionID, messageID, ord, role, time, next)
        return
      }
      if (existing.text !== next) update.run(next, sessionID, existing.id)
    }

    return {
      messages: index.transaction((rows: MessageRow[]) => {
        for (const row of rows)
          put(row.session_id, row.id, -1, row.type === "user" ? "user" : "assistant", row.time_created, row.text)
      }),
      parts: index.transaction((rows: PartRow[]) => {
        for (const row of rows)
          put(
            row.session_id,
            row.message_id,
            row.ordinal,
            row.role === "user" ? "user" : "assistant",
            row.time_created,
            row.text,
          )
      }),
    }
  }

  async function run() {
    const source = openSource()
    const index = openIndex()
    try {
      const write = writer(index)
      const hasParts = !!source
        .query("select 1 from sqlite_master where type = 'table' and name = 'session_part'")
        .get()
      const meta = (key: string) =>
        index.query<{ value: string }, [string]>("select value from meta where key = ?").get(key)?.value
      const setMeta = (key: string, value: string) =>
        index.run("insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value", [
          key,
          value,
        ])

      // Fixed before any session is read, so a message that arrives while the first pass runs is still picked up by
      // the "recent messages" step of this or the next sync.
      if (meta("watermark") === undefined) {
        const newest = source
          .query<{ t: number | null }, []>("select max(time_created) as t from session_message")
          .get()?.t
        setMeta("watermark", String(newest ?? 0))
      }

      // 1. Sessions the index has never seen, in full. Forks land here too: they copy old messages under new ids,
      //    with their original timestamps, so no watermark would ever find them.
      const live = source.query<{ id: string }, []>("select id from session_v2 order by time_created desc").all()
      const known = new Set(index.query<{ session_id: string }, []>("select session_id from sess").all().map((row) => row.session_id))
      const liveIDs = new Set(live.map((row) => row.id))

      for (const id of known) {
        if (liveIDs.has(id)) continue
        index.transaction(() => {
          index.run("delete from doc where session_id = ?", [id])
          index.run("delete from sess where session_id = ?", [id])
        })()
      }

      const fresh = live.filter((row) => !known.has(row.id))
      const messagesBySession = source.query<MessageRow, [string, number, number]>(
        `select m.id, m.session_id, m.type, m.seq, m.time_created, ${TEXT} as text
         from session_message m
         where m.session_id = ? and m.seq > ? and m.type in ('user', 'assistant')
         order by m.seq limit ?`,
      )
      const partsBySession = hasParts
        ? source.query<PartRow, [string, string, number, number]>(
            `select p.message_id, p.session_id, p.ordinal, p.time_created, m.type as role,
                    json_extract(p.data, '$.text') as text
             from session_part p left join session_message m on m.id = p.message_id
             where p.session_id = ? and p.type = 'text' and (p.message_id, p.ordinal) > (?, ?)
             order by p.message_id, p.ordinal limit ?`,
          )
        : undefined

      if (fresh.length > 0) state.progress = { done: 0, total: fresh.length }
      for (const session of fresh) {
        for (let seq = -1; ; ) {
          const rows = messagesBySession.all(session.id, seq, CHUNK)
          if (rows.length === 0) break
          write.messages(rows)
          seq = rows[rows.length - 1]!.seq
          await pause()
          if (rows.length < CHUNK) break
        }
        if (partsBySession) {
          for (let message = "", ordinal = -1; ; ) {
            const rows = partsBySession.all(session.id, message, ordinal, CHUNK)
            if (rows.length === 0) break
            write.parts(rows)
            const last = rows[rows.length - 1]!
            message = last.message_id
            ordinal = last.ordinal
            await pause()
            if (rows.length < CHUNK) break
          }
        }
        index.run("insert or ignore into sess (session_id) values (?)", [session.id])
        if (state.progress) state.progress.done++
        await pause()
      }
      state.progress = undefined

      // 2. Messages written since the last sync, plus a window before it for replies that were still streaming.
      const watermark = Number(meta("watermark") ?? 0)
      const recent = source.query<MessageRow, [number, number, string, number]>(
        `select m.id, m.session_id, m.type, m.seq, m.time_created, ${TEXT} as text
         from session_message m
         where m.time_created >= ? and (m.time_created, m.id) > (?, ?) and m.type in ('user', 'assistant')
         order by m.time_created, m.id limit ?`,
      )
      const partsByMessage = hasParts
        ? source.query<PartRow, [string]>(
            `select p.message_id, p.session_id, p.ordinal, p.time_created, m.type as role,
                    json_extract(p.data, '$.text') as text
             from session_part p left join session_message m on m.id = p.message_id
             where p.message_id = ? and p.type = 'text'`,
          )
        : undefined

      let newest = watermark
      const from = watermark - LOOKBACK
      for (let time = from, id = ""; ; ) {
        const rows = recent.all(from, time, id, CHUNK)
        if (rows.length === 0) break
        write.messages(rows)
        if (partsByMessage) write.parts(rows.flatMap((row) => partsByMessage.all(row.id)))
        const last = rows[rows.length - 1]!
        time = last.time_created
        id = last.id
        newest = Math.max(newest, time)
        await pause()
        if (rows.length < CHUNK) break
      }
      setMeta("watermark", String(newest))
      setMeta("ready", "1")
    } finally {
      source.close()
      index.close()
    }
  }

  /** Brings the index up to date. Concurrent calls share one run. */
  function sync(): Promise<void> {
    state.syncing ??= run()
      .then(() => {
        state.error = undefined
      })
      .catch((error: unknown) => {
        state.error = error instanceof Error ? error.message : String(error)
        throw error
      })
      .finally(() => {
        state.syncing = undefined
        state.progress = undefined
        state.synced = Date.now()
      })
    return state.syncing
  }

  function status(index?: Database): Status {
    const db = index ?? openIndex()
    try {
      const count = (sql: string) => db.query<{ n: number }, []>(sql).get()?.n ?? 0
      return {
        ready: !!db.query("select 1 from meta where key = 'ready'").get(),
        syncing: !!state.syncing,
        progress: state.progress ? { ...state.progress } : undefined,
        messages: count("select count(*) as n from doc"),
        sessions: count("select count(*) as n from sess"),
        error: state.error,
      }
    } finally {
      if (!index) db.close()
    }
  }

  async function search(input: SearchInput): Promise<SearchOutput> {
    const terms = parse(input.query)
    const limit = Math.min(Math.max(input.limit ?? 40, 1), 200)
    const sort = input.sort === "relevance" ? "relevance" : "recent"

    // Stay fresh without making every keystroke pay for a sync. The first full pass runs in the background instead:
    // the caller sees `status.ready === false` with progress, and asks again.
    const ready = status().ready
    if (!ready) void sync().catch(() => {})
    else if (!state.syncing && Date.now() - state.synced > THROTTLE) await sync().catch(() => {})

    const index = openIndex()
    try {
      if (terms.length === 0) return { sessions: [], total: 0, status: status(index) }

      const long = terms.filter((term) => [...term].length >= 3)
      // Two letters ("ci", "ui") narrow a search. One letter next to real words is somebody still typing: nearly
      // every message contains it, so it would only reshuffle the results on every keystroke.
      const short = terms.filter((term) => {
        const length = [...term].length
        return length < 3 && (length > 1 || long.length === 0)
      })
      const groups = new Map<string, Group>()

      const collect = (rows: HitRow[], partial: boolean) => {
        for (const row of rows) {
          const group = groups.get(row.session_id)
          if (group) {
            if (group.partial !== partial) continue
            group.hits++
            group.time = Math.max(group.time, row.time)
            group.score = Math.min(group.score, row.score)
            if (group.docs.length < CANDIDATES_PER_SESSION) group.docs.push(row)
            continue
          }
          groups.set(row.session_id, {
            partial,
            hits: 1,
            time: row.time,
            score: row.score,
            docs: [row],
          })
        }
      }

      const order = sort === "relevance" ? "score, d.time desc" : "d.time desc"
      const likes = short.map(() => " and d.text like ? escape '\\'").join("")
      const likeArgs = short.map((term) => `%${term.replace(/[\\%_]/g, "\\$&")}%`)

      if (long.length > 0) {
        const hits = index.query<HitRow, (string | number)[]>(
          `select d.id, d.session_id, d.message_id, d.role, d.time, bm25(fts) as score
           from fts join doc d on d.id = fts.rowid
           where fts match ?${likes}
           order by ${order} limit ?`,
        )
        // Every term in one message first.
        collect(hits.all(long.map(quote).join(" AND "), ...likeArgs, CANDIDATES), false)
        // Then messages with only some of them, for queries typed as a loose description.
        if (terms.length > 1 && groups.size < limit) {
          const any = index.query<HitRow, (string | number)[]>(
            `select d.id, d.session_id, d.message_id, d.role, d.time, bm25(fts) as score
             from fts join doc d on d.id = fts.rowid
             where fts match ?
             order by score limit ?`,
          )
          collect(any.all(long.map(quote).join(" OR "), CANDIDATES), true)
        }
      } else {
        // Nothing a trigram index can look up ("ui", "go"): scan the text.
        const scan = index.query<HitRow, (string | number)[]>(
          `select d.id, d.session_id, d.message_id, d.role, d.time, 0 as score
           from doc d where 1 = 1${likes}
           order by d.time desc limit ?`,
        )
        collect(scan.all(...likeArgs, CANDIDATES), false)
      }

      const ranked = [...groups.entries()].sort(([, a], [, b]) => {
        if (a.partial !== b.partial) return a.partial ? 1 : -1
        if (a.partial || sort === "relevance") return a.score - b.score || b.time - a.time
        return b.time - a.time
      })
      const page = ranked.slice(0, limit)

      const texts = new Map<number, string>()
      const ids = page.flatMap(([, group]) => group.docs.map((doc) => doc.id))
      for (let offset = 0; offset < ids.length; offset += 500) {
        const batch = ids.slice(offset, offset + 500)
        const rows = index
          .query<{ id: number; text: string }, number[]>(
            `select id, text from doc where id in (${batch.map(() => "?").join(",")})`,
          )
          .all(...batch)
        for (const row of rows) texts.set(row.id, row.text)
      }

      const info = sessionInfo(page.map(([id]) => id))
      const sessions = page.flatMap(([id, group]): SessionResult[] => {
        const session = info.get(id)
        // Deleted since the last sync.
        if (!session) return []
        return [
          {
            id,
            title: session.title || "Untitled",
            directory: session.directory,
            parentID: session.parent_id ?? undefined,
            parentTitle: session.parent_title ?? undefined,
            archived: session.time_archived !== null,
            time: group.time,
            hits: group.hits,
            partial: group.partial,
            matches: previews(
              group.docs.map((doc) => ({
                messageID: doc.message_id,
                role: doc.role === "user" ? "user" : "assistant",
                time: doc.time,
                snippet: snippet(texts.get(doc.id) ?? "", terms),
              })),
            ),
          },
        ]
      })

      return { sessions, total: ranked.length, status: status(index) }
    } finally {
      index.close()
    }
  }

  function sessionInfo(ids: string[]) {
    const result = new Map<string, SessionRow>()
    if (ids.length === 0) return result
    const source = openSource()
    try {
      const rows = source
        .query<SessionRow, string[]>(
          `select s.id, s.title, s.directory, s.parent_id, s.time_archived, p.title as parent_title
           from session_v2 s left join session_v2 p on p.id = s.parent_id
           where s.id in (${ids.map(() => "?").join(",")})`,
        )
        .all(...ids)
      for (const row of rows) result.set(row.id, row)
      return result
    } finally {
      source.close()
    }
  }

  /** Throws the index away and builds it again. */
  async function rebuild() {
    await state.syncing?.catch(() => {})
    for (const suffix of ["", "-wal", "-shm"]) rmSync(paths.index + suffix, { force: true })
    await sync()
  }

  return { paths, sync, search, status: () => status(), rebuild }
}

interface HitRow {
  id: number
  session_id: string
  message_id: string
  role: string
  time: number
  score: number
}

interface Group {
  partial: boolean
  hits: number
  time: number
  score: number
  docs: HitRow[]
}

interface SessionRow {
  id: string
  title: string | null
  directory: string
  parent_id: string | null
  time_archived: number | null
  parent_title: string | null
}

/** The previews worth showing: those with the most different terms first, without near-duplicates. */
function previews(matches: Match[]): Match[] {
  const seen = new Set<string>()
  return matches
    .map((match, index) => ({
      match,
      index,
      terms: new Set(match.snippet.filter((part) => part.hit).map((part) => part.text.toLowerCase())).size,
    }))
    .sort((a, b) => b.terms - a.terms || a.index - b.index)
    .filter(({ match }) => {
      // Agents often repeat a paragraph across replies; one copy is enough.
      const key = match.snippet
        .map((part) => part.text)
        .join("")
        .replace(/[\s…]+/g, " ")
        .trim()
        .slice(0, 90)
        .toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, SNIPPETS_PER_SESSION)
    .map(({ match }) => match)
}

/** Splits a query into terms. Whitespace separates them; double quotes keep a phrase together. */
export function parse(query: string): string[] {
  const terms = new Set<string>()
  for (const match of query.matchAll(/"([^"]+)"|(\S+)/g)) {
    const term = (match[1] ?? match[2] ?? "").replaceAll('"', "").trim().toLowerCase()
    if (term) terms.add(term)
  }
  return [...terms]
}

const quote = (term: string) => `"${term.replaceAll('"', '""')}"`

/** The stretch of `text` around its first match, split into plain and matching runs. */
export function snippet(text: string, terms: string[], before = 70, after = 190): SnippetPart[] {
  const wholeWords = terms.some((term) => [...term].length >= 3)
  const pattern = new RegExp(
    [...terms]
      .sort((a, b) => b.length - a.length)
      .map((term) => {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        // Next to longer terms, one or two letters are only marked as a whole word: "ci" lights up "CI", not
        // "specific". On their own they are all there is to show, so every occurrence is marked.
        return wholeWords && [...term].length < 3 ? `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])` : escaped
      })
      .join("|"),
    "giu",
  )
  // Anchor on the match whose surroundings hold the most different terms, not merely the first match: for a loose
  // query, the first one is usually a common word far from the interesting part.
  const found: { index: number; term: string }[] = []
  for (const match of text.matchAll(pattern)) {
    if (match[0].length === 0) continue
    found.push({ index: match.index, term: match[0].toLowerCase() })
    if (found.length >= 2000) break
  }
  let at = found[0]?.index ?? 0
  let best = 0
  for (let from = 0, to = 0; from < found.length; from++) {
    while (to < found.length && found[to]!.index - found[from]!.index <= after) to++
    // Longer terms count for more: they are the rarer, more telling ones.
    let weight = 0
    for (const term of new Set(found.slice(from, to).map((item) => item.term))) weight += term.length ** 2
    if (weight > best) {
      best = weight
      at = found[from]!.index
    }
  }
  let start = Math.max(0, at - before)
  let end = Math.min(text.length, at + after)
  // Break on whitespace rather than mid-word.
  if (start > 0) {
    const space = text.slice(start, at).search(/\s/)
    if (space >= 0) start += space + 1
  }
  if (end < text.length) {
    const space = text.slice(at, end).search(/\s\S*$/)
    if (space > 0) end = at + space
  }

  const parts: SnippetPart[] = []
  const push = (value: string, hit: boolean) => {
    // Markdown markers are noise in a two-line preview.
    const clean = value
      .replace(/\*\*|`{1,3}|^#{1,6}\s/gm, "")
      // Table rule rows: "|---|---:|".
      .replace(/\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?/g, " ")
      .replace(/\s+/g, " ")
    if (clean) parts.push({ text: clean, hit })
  }
  const window = text.slice(start, end)
  let cursor = 0
  pattern.lastIndex = 0
  for (const match of window.matchAll(pattern)) {
    if (match[0].length === 0) continue
    push(window.slice(cursor, match.index), false)
    push(match[0], true)
    cursor = match.index + match[0].length
  }
  push(window.slice(cursor), false)

  if (start > 0) parts.unshift({ text: "…", hit: false })
  if (end < text.length) parts.push({ text: "…", hit: false })
  return parts
}
