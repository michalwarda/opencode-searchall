// Installs the Rune half of the plugin into OpenCode (Rune)'s plugin folder.
//
//   bun run rune:install     # copy rune/ to <data>/plugins/searchall
//   bun run rune:uninstall
//
// Rune reads `plugin.toml`, `*.js` and `locales/*.json` from the folder, and nothing else. It asks once whether to
// enable the plugin, and again whenever one of those files changes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

function dataDir() {
  if (process.env.RUNE_OPENCODE_DATA) return process.env.RUNE_OPENCODE_DATA
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "rune-opencode")
  if (process.platform === "win32") return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "rune-opencode")
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "rune-opencode")
}

const source = join(import.meta.dir, "..", "rune")
const target = join(dataDir(), "plugins", "searchall")

if (process.argv.includes("--uninstall")) {
  rmSync(target, { recursive: true, force: true })
  console.log(`removed ${target}`)
  process.exit(0)
}

if (!existsSync(dataDir())) {
  console.error(`OpenCode (Rune) has no data folder at ${dataDir()}. Start the app once, or set RUNE_OPENCODE_DATA.`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(join(target, "locales"), { recursive: true })
const files = [
  "plugin.toml",
  ...readdirSync(source).filter((name) => name.endsWith(".js")),
  ...readdirSync(join(source, "locales")).map((name) => join("locales", name)),
]
for (const file of files) cpSync(join(source, file), join(target, file))

console.log(`installed ${files.length} files to ${target}`)
console.log('Restart OpenCode (Rune), or use Settings > Extensions > Plugins > Reload, and answer "Enable plugin?".')