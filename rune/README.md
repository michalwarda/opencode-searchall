# The Rune half

`opencode-searchall` for [OpenCode (Rune)](https://github.com/anomalyco/opencode-rune), the native desktop app.

Rune does not run OpenCode Desktop's GUI plugins. Its plugins are a folder of plain JavaScript and a `plugin.toml`,
drawn with the app's native UI. So the palette is written twice: `src/gui.tsx` for OpenCode Desktop, and this
folder for Rune. Both ask the same server part (`src/`) over the plugin RPC, which is where the index lives.

![The palette in OpenCode (Rune)](../assets/rune.png)

## Install

1. Add the server part to `~/.config/opencode/opencode.json`, as for OpenCode Desktop:

   ```jsonc
   { "plugins": ["opencode-searchall"] }
   ```

2. Put this folder where Rune looks for plugins. From a checkout:

   ```sh
   bun run rune:install
   ```

   It copies `plugin.toml`, `*.js` and `locales/` to `<data>/plugins/searchall`. `<data>` is
   `~/Library/Application Support/rune-opencode` on macOS, `%APPDATA%\rune-opencode` on Windows, and
   `$XDG_DATA_HOME/rune-opencode` on Linux.

3. Restart Rune, or use Settings › Extensions › Plugins › Reload, and answer **Enable plugin "Search all
   conversations"?**. Rune asks once, and again whenever one of the plugin's files changes.

## Use

| | |
|---|---|
| `⌥⌘F` / `Ctrl+Alt+F` | Open search |
| Command palette | **Search conversations** |
| Composer | `/searchall lock timeout` |
| `↑` `↓` then `↵` | Open the conversation in a tab |

### Putting it on ⌘⇧F

Rune's own **Search sessions** holds `⌘⇧F`, and the app's commands get a key before a plugin's do. To hand the key
over: Settings › Shortcuts › **Search sessions**, and clear it or give it another key. `⌘⇧F` then opens this
palette; nothing else to set.

### How it differs from Rune's own search

Rune's `⌘⇧F` already searches some message text: the sessions you recently opened in Rune, their last 200
messages each, from a copy it keeps on your device. This plugin searches the server's whole history: every
conversation, however old, whether you ever opened it in Rune or not, subagents included.

## Limits

- **Not confirmed inside a live window yet.** Everything below ran in the real app, but headlessly: the palette,
  typing, arrow keys, Enter, sorting, both themes, the empty and error states, and real search results fed to it
  from a real index. What that leaves out is the one call a headless run can't make, `Server.RpcAsync` to a live
  OpenCode server. It is the documented call for this and its request shape is checked against the server, but
  the first real ⌥⌘F is the test.
- It searches the server the window is working with. If that server doesn't have the server part installed, the
  palette says so.
- It opens the conversation, not the exact message.
- Written against plugin contract 1.15 (`Server.RpcAsync`, `ui.rich`). Rune is an early build and its plugin API
  moves; the manifest's `contract` says which version this targets.

## Development

```sh
bun test                    # format.js, and the folder's consistency with the server part
bun run typecheck:rune      # checks init.js against Rune's own API types (downloads them on first run)
rune/shoot.sh               # renders the palette in the real app, headlessly, against the demo database
```

`shoot.sh` is how the screenshot above is made, and the quickest way to see a change: it starts no window, talks
to no OpenCode server, and writes PNGs to `rune/.shots`. It relies on one development switch in the plugin,
`--searchall-endpoint <url>`, which sends searches to a plain HTTP server instead of the OpenCode server.

To try a change in the real app without installing it:

```sh
"/Applications/OpenCode (Rune).app/Contents/MacOS/opencode-desktop" --plugin-dir rune --plugin-hot
```

| File | What it is |
|---|---|
| `plugin.toml` | The manifest |
| `init.js` | The window half: commands, the dialog, the search requests |
| `format.js` | Pure helpers, tested with `bun test` |
| `format.d.ts`, `tsconfig.json` | For the editor and `tsc`. Rune reads neither |
| `locales/en.json` | The palette's words |
| `shoot.sh` | Headless screenshots |