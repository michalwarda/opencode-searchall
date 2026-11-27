// Copies OpenCode Desktop's stylesheet and fonts out of the installed app, so the recording stage renders the
// plugin with exactly the styles it has inside the app. They are not committed: they belong to OpenCode.
//
//   bun promo/extract-app-assets.ts            # reads /Applications/OpenCode.app
//   OPENCODE_APP=/path/OpenCode.app bun promo/extract-app-assets.ts

import { closeSync, mkdirSync, openSync, readSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"

const app = process.env.OPENCODE_APP ?? "/Applications/OpenCode.app"
const archive = join(app, "Contents/Resources/app.asar")
const out = join(import.meta.dir, "stage/public/app/assets")

interface Entry {
  files?: Record<string, Entry>
  offset?: string
  size?: number
}

// An asar file is a small pickle header holding a JSON index, then every file back to back.
const fd = openSync(archive, "r")
const read = (length: number, position: number) => {
  const buffer = Buffer.alloc(length)
  readSync(fd, buffer, 0, length, position)
  return buffer
}
const headerSize = read(8, 0).readUInt32LE(4)
const header = read(headerSize, 8)
const index = JSON.parse(header.subarray(8, 8 + header.readUInt32LE(4)).toString("utf8")) as Entry
const base = 8 + headerSize

function* walk(node: Entry, prefix = ""): Generator<[string, Entry]> {
  for (const [name, child] of Object.entries(node.files ?? {})) {
    if (child.files) yield* walk(child, `${prefix}/${name}`)
    else yield [`${prefix}/${name}`, child]
  }
}

const assets = [...walk(index)].filter(([path]) => path.startsWith("/out/renderer/assets/"))
const pick = (pattern: RegExp) => assets.filter(([path]) => pattern.test(basename(path)))
// The main stylesheet is the largest main-*.css; fonts keep their names because the stylesheet refers to them.
const stylesheet = pick(/^main-.*\.css$/).sort((a, b) => (b[1].size ?? 0) - (a[1].size ?? 0))[0]
if (!stylesheet) throw new Error(`no stylesheet found in ${archive}`)

mkdirSync(out, { recursive: true })
const copy = ([path, entry]: [string, Entry], name = basename(path)) => {
  writeFileSync(join(out, name), read(entry.size ?? 0, base + Number(entry.offset)))
  console.log(`${name}  ${((entry.size ?? 0) / 1024).toFixed(0)} KB`)
}
copy(stylesheet, "main.css")
for (const font of [...pick(/^Inter\.ttf$/), ...pick(/^IBMPlexMono-(Text|Bold)-.*\.woff2$/)]) copy(font)
closeSync(fd)
