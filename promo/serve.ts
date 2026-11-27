// Serves the recording stage, and answers its searches with the real store on the demo database.
//
//   SOURCE=/tmp/demo.db INDEX=/tmp/demo.index.db bun promo/serve.ts

import { Database } from "bun:sqlite"
import { join } from "node:path"
import { createStore } from "../src/store"

const source = process.env.SOURCE
if (!source) throw new Error("SOURCE must point at the demo database (bun test/fixture.ts <path>)")
const store = createStore({ source, index: process.env.INDEX })
await store.sync()

const dist = join(import.meta.dir, "stage/dist")
const port = Number(process.env.PORT ?? 4517)

Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(request) {
    const url = new URL(request.url)

    if (url.pathname === "/rpc/search") {
      const output = await store.search(await request.json())
      return Response.json(JSON.parse(JSON.stringify(output)))
    }

    // The opening scene lists conversations the way a session list would: title, folder, when.
    if (url.pathname === "/demo/sessions") {
      const db = new Database(source, { readonly: true })
      const rows = db
        .query<{ title: string; directory: string; time_created: number }, []>(
          "select title, directory, time_created from session_v2 where parent_id is null order by time_created desc",
        )
        .all()
      db.close()
      const day = (time: number) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" })
      return Response.json(
        rows.map((row) => ({
          title: row.title,
          directory: row.directory.replace(/^\/Users\/[^/]+/, "~"),
          when: day(row.time_created),
        })),
      )
    }

    const file = Bun.file(join(dist, url.pathname === "/" ? "index.html" : url.pathname))
    return (await file.exists()) ? new Response(file) : new Response("not found", { status: 404 })
  },
})
console.log(`stage on http://127.0.0.1:${port}`)
