// Fetches Rune's plugin API types, so `tsc` and the editor can check rune/*.js against the real contract.
// They are generated from Rune's contract and belong to that project, so they are not committed here.
//
//   bun scripts/rune-types.ts            # the dev branch
//   bun scripts/rune-types.ts <git ref>

import { mkdirSync } from "node:fs"
import { join } from "node:path"

const ref = process.argv[2] ?? "dev"
const base = `https://raw.githubusercontent.com/anomalyco/opencode-rune/${ref}/plugins`
const out = join(import.meta.dir, "..", "rune", ".types")
mkdirSync(join(out, "types"), { recursive: true })

for (const file of ["opencode.d.ts", "types/plugin.d.ts", "types/ui.d.ts"]) {
  const response = await fetch(`${base}/${file}`)
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`)
  await Bun.write(join(out, file), await response.text())
  console.log(`${file}`)
}