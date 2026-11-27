// Search from a terminal, without OpenCode running:
//
//   bun src/cli.ts lock timeout migration
//   bun src/cli.ts --relevance "\"lock timeout\""
//   bun src/cli.ts --rebuild
//
// Uses the same index as the plugin.

import { createStore } from "./store"

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(name)
  if (at < 0) return false
  args.splice(at, 1)
  return true
}
const value = (name: string) => {
  const at = args.indexOf(name)
  if (at < 0) return undefined
  return args.splice(at, 2)[1]
}

const store = createStore({ index: value("--index"), source: value("--source") })
const relevance = flag("--relevance")
const limit = Number(value("--limit") ?? 15)

if (flag("--rebuild")) {
  const started = performance.now()
  await store.rebuild()
  console.log(`rebuilt in ${((performance.now() - started) / 1000).toFixed(1)}s`, store.status())
}

if (!store.status().ready) {
  const started = performance.now()
  process.stderr.write("indexing history…\n")
  await store.sync()
  process.stderr.write(`indexed in ${((performance.now() - started) / 1000).toFixed(1)}s\n`)
}

const query = args.join(" ")
if (!query) {
  console.log(store.status())
  process.exit(0)
}

const started = performance.now()
const result = await store.search({ query, sort: relevance ? "relevance" : "recent", limit })
const took = performance.now() - started

const dim = (text: string) => `\x1b[2m${text}\x1b[0m`
const bold = (text: string) => `\x1b[1m${text}\x1b[0m`
const mark = (text: string) => `\x1b[1;33m${text}\x1b[0m`
const home = process.env.HOME ?? ""

for (const session of result.sessions) {
  const when = new Date(session.time).toLocaleString()
  const where = home && session.directory.startsWith(home) ? `~${session.directory.slice(home.length)}` : session.directory
  const tags = [session.parentID ? "subagent" : "", session.archived ? "archived" : "", session.partial ? "partial" : ""]
    .filter(Boolean)
    .join(", ")
  console.log(`${bold(session.title)}  ${dim(`${where} · ${when} · ${session.hits} hit${session.hits === 1 ? "" : "s"}${tags ? ` · ${tags}` : ""}`)}`)
  console.log(dim(`  ${session.id}`))
  for (const match of session.matches) {
    const text = match.snippet.map((part) => (part.hit ? mark(part.text) : part.text)).join("")
    console.log(`  ${dim(match.role === "user" ? "you  " : "agent")} ${text}`)
  }
  console.log()
}
console.log(dim(`${result.sessions.length} of ${result.total} sessions · ${took.toFixed(0)}ms · ${result.status.messages} messages indexed`))
