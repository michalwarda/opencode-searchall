import { createMemo, createSignal, For, Match, onCleanup, onMount, Show, Switch } from "solid-js"
import { Command, createLatest, Plugin, Style, type SetupContext } from "@opencode/plugin/gui"
import { SearchAll } from "./rpc"
import type { SearchOutput, SessionResult } from "./store"

type Sort = "recent" | "relevance"

const definition = Plugin.define({
  i18n: {
    en: {
      title: "Search conversations",
      "command.open": "Search conversations",
      "command.open.description": "Find text in every past conversation, in any folder",
      "command.rebuild": "Rebuild conversation search index",
      "command.group": "History",
      placeholder: "Search everything you and your agents wrote…",
      "sort.label": "Sort results",
      "sort.recent": "Newest",
      "sort.relevance": "Best match",
      "hint.title": "Search every conversation",
      hint: 'Type a few words you remember. Wrap an exact phrase in "quotes".',
      searching: "Searching…",
      "none.title": "No matches",
      none: "No conversation mentions “{{query}}”.",
      partial: "Matching only some of the words",
      "indexing.title": "Indexing your history",
      indexing: "This only happens once and takes a few seconds.",
      "indexing.progress": "{{done}} of {{total}} conversations",
      "failed.title": "Search failed",
      you: "You",
      agent: "Agent",
      subagent: "Subagent of {{parent}}",
      "subagent.plain": "Subagent",
      archived: "Archived",
      "hits.one": "{{count}} match",
      "hits.other": "{{count}} matches",
      "shown.one": "{{count}} conversation",
      "shown.other": "{{count}} conversations",
      "shown.of": "{{shown}} of {{total}} conversations",
      indexed: "{{messages}} messages indexed",
      "key.navigate": "Navigate",
      "key.open": "Open",
      "key.close": "Close",
      "rebuild.running": "Rebuilding the conversation search index…",
      "rebuild.done": "Conversation search index rebuilt",
      "rebuild.failed": "Could not rebuild the search index",
    },
  },
})

type Ctx = SetupContext<typeof definition>

// Styled with the app's own design tokens, so it follows the theme. The first two rules reshape the app's dialog
// frame into a palette (no title bar, content edge to edge); they match the app's dialog markup, and if a future
// version changes it the window simply keeps the standard dialog header and padding.
const css = `
[data-component="dialog-v2"]:has(.osa-root) [data-slot="dialog-container"] [data-slot="dialog-header"] { display: none !important; }
[data-component="dialog-v2"] [data-slot="dialog-container"] [data-scrollable]:has(> .osa-root) {
  display: flex !important; flex-direction: column; padding: 0 !important; overflow: hidden !important;
}

.osa-root {
  display: flex; flex-direction: column; flex: 1 1 auto; height: 100%; min-height: 0; min-width: 0;
  font-family: var(--font-family-sans, inherit); font-size: 13px; line-height: 16px; letter-spacing: -0.04px;
  color: var(--v2-text-text-base, inherit);
}

.osa-search {
  flex: none; display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 12px 0 18px;
  border-bottom: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
}
.osa-search-icon { flex: none; display: flex; color: var(--v2-icon-icon-muted, currentColor); }
.osa-field {
  all: unset; box-sizing: border-box; flex: 1 1 auto; min-width: 0; height: 100%;
  font-size: 15px; font-weight: 440; letter-spacing: -0.13px; color: var(--v2-text-text-base, inherit);
}
.osa-field::placeholder { color: var(--v2-text-text-faint, rgba(127, 127, 127, 0.7)); }
.osa-field::-webkit-search-cancel-button { display: none; }

.osa-sort {
  flex: none; display: flex; gap: 2px; padding: 2px; border-radius: 7px;
  background: color-mix(in srgb, var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.2)) 70%, transparent);
}
.osa-sort button {
  all: unset; box-sizing: border-box; height: 22px; padding: 0 9px; border-radius: 5px; cursor: default;
  font-size: 12px; font-weight: 440; line-height: 22px; white-space: nowrap; color: var(--v2-text-text-muted, inherit);
}
.osa-sort button:hover { color: var(--v2-text-text-base, inherit); }
.osa-sort button[aria-pressed="true"] {
  color: var(--v2-text-text-base, inherit); background: var(--v2-background-bg-base, transparent);
  box-shadow: var(--v2-elevation-input, 0 0 0 0.5px rgba(127, 127, 127, 0.4));
}
.osa-sort button:focus-visible { outline: 1px solid var(--v2-border-border-focus, currentColor); outline-offset: -1px; }

.osa-results {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  display: flex; flex-direction: column; gap: 1px; padding: 6px 6px 8px; scroll-padding-block: 6px;
  scrollbar-width: thin; scrollbar-color: var(--v2-border-border-muted, rgba(127, 127, 127, 0.3)) transparent;
}
.osa-row {
  all: unset; box-sizing: border-box; display: block; flex: none; width: 100%;
  padding: 10px 12px 12px; border-radius: 8px; cursor: default;
}
.osa-row[data-selected] { background: var(--v2-overlay-simple-overlay-hover, rgba(127, 127, 127, 0.14)); }
[data-color-scheme="dark"] .osa-row[data-selected] { background: var(--v2-alpha-light-10, rgba(255, 255, 255, 0.1)); }
.osa-row:focus-visible { outline: 1px solid var(--v2-border-border-focus, currentColor); outline-offset: -1px; }

.osa-head { display: flex; align-items: baseline; gap: 12px; }
.osa-title {
  flex: 1 1 auto; min-width: 0; font-size: 13px; font-weight: 530; line-height: 20px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.osa-when {
  flex: none; font-size: 11px; letter-spacing: 0.05px; font-variant-numeric: tabular-nums; white-space: nowrap;
  color: var(--v2-text-text-muted, inherit);
}
.osa-meta {
  display: flex; align-items: center; gap: 6px; min-width: 0; margin-top: 1px;
  font-size: 12px; line-height: 16px; color: var(--v2-text-text-muted, inherit); white-space: nowrap;
}
.osa-dir { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.osa-dir > svg { flex: none; color: var(--v2-icon-icon-muted, currentColor); }
.osa-dir > span {
  min-width: 0; overflow: hidden; text-overflow: ellipsis;
  font-family: var(--font-family-mono, ui-monospace, monospace); font-size: 11px;
}
.osa-sep { flex: none; color: var(--v2-text-text-faint, inherit); }
.osa-count { flex: none; }
.osa-tag {
  flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; height: 16px; padding: 0 5px; border-radius: 4px;
  font-size: 11px; line-height: 16px; background: var(--v2-background-bg-layer-02, rgba(127, 127, 127, 0.18));
}

.osa-snippets {
  display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding-left: 10px;
  border-left: 2px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.25));
}
.osa-row[data-selected] .osa-snippets { border-left-color: var(--v2-border-border-strong, rgba(127, 127, 127, 0.5)); }
.osa-snippet {
  font-size: 13px; font-weight: 440; line-height: 19px; color: var(--v2-text-text-muted, inherit);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
}
.osa-role { margin-right: 7px; font-size: 11px; font-weight: 530; letter-spacing: 0.05px; color: var(--v2-text-text-faint, inherit); }
.osa-role[data-role="user"] { color: var(--v2-text-text-accent, inherit); }
.osa-snippet mark {
  padding: 1px 2px; margin: 0 -1px; border-radius: 3px; color: var(--v2-text-text-base, inherit);
  background: color-mix(in srgb, var(--v2-state-fg-warning, #e0a400) 26%, transparent);
}

.osa-group {
  flex: none; margin-top: 8px; padding: 12px 12px 6px; font-size: 12px; color: var(--v2-text-text-muted, inherit);
  border-top: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
}

.osa-empty {
  margin: auto; padding: 24px; max-width: 360px; display: flex; flex-direction: column; align-items: center; gap: 4px;
  text-align: center; color: var(--v2-text-text-muted, inherit);
}
.osa-empty > svg, .osa-empty > .osa-spin { margin-bottom: 8px; color: var(--v2-icon-icon-muted, currentColor); }
.osa-empty-title { font-weight: 530; color: var(--v2-text-text-base, inherit); }
.osa-empty[data-error] .osa-empty-title { color: var(--v2-state-fg-danger, #d33); }
.osa-empty-text { line-height: 18px; overflow-wrap: anywhere; }

.osa-foot {
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 36px; padding: 0 16px;
  border-top: 1px solid var(--v2-border-border-muted, rgba(127, 127, 127, 0.2));
  font-size: 12px; color: var(--v2-text-text-muted, inherit); white-space: nowrap;
}
.osa-foot-info { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.osa-keys { flex: none; display: flex; align-items: center; gap: 14px; }
.osa-key { display: inline-flex; align-items: center; gap: 6px; }
`

/** `/Users/me/Projects/app` as `~/Projects/app`. The window cannot read the home directory, so it reads the shape. */
const shorten = (directory: string) => directory.replace(/^(\/Users|\/home)\/[^/]+(?=\/|$)/, "~")

/** "14:05" today, "Yesterday 14:05", "Tue 14:05" this week, then a date; the year only when it is not this one. */
function when(time: number, locale: string) {
  const date = new Date(time)
  const now = new Date()
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86_400_000,
  )
  const clock = date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })
  if (days <= 0) return clock
  if (days === 1) {
    const yesterday = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-1, "day")
    return `${yesterday.charAt(0).toLocaleUpperCase(locale)}${yesterday.slice(1)} ${clock}`
  }
  if (days < 7) return `${date.toLocaleDateString(locale, { weekday: "short" })} ${clock}`
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  })
}

function SearchDialog(props: {
  readonly ctx: Ctx
  readonly close: () => void
  readonly initial?: string
  readonly onClosed?: () => void
}) {
  const ctx = props.ctx
  const ui = ctx.ui

  const [query, setQuery] = createSignal(props.initial ?? "")
  const [settled, setSettled] = createSignal(query().trim())
  const [sort, setSort] = createSignal<Sort>("recent")
  const [selected, setSelected] = createSignal(0)
  const [tick, setTick] = createSignal(0)

  let field: HTMLInputElement | undefined
  let list: HTMLDivElement | undefined
  let typing: ReturnType<typeof setTimeout> | undefined
  let polling: ReturnType<typeof setTimeout> | undefined
  onMount(() => field?.focus({ preventScroll: true }))
  onCleanup(() => {
    clearTimeout(typing)
    clearTimeout(polling)
    props.onClosed?.()
  })

  const settle = (value: string) => {
    clearTimeout(typing)
    setSettled(value.trim())
    setSelected(0)
    if (list) list.scrollTop = 0
  }

  const input = (value: string) => {
    setQuery(value)
    clearTimeout(typing)
    typing = setTimeout(() => settle(value), 140)
  }

  // One string, so the request restarts only when what it asks for changes.
  const request = createMemo(() => JSON.stringify([settled(), sort(), tick()]))
  const result = createLatest(request, async (value) => {
    const [text, order] = JSON.parse(value) as [string, Sort, number]
    const output = (await ctx.client.rpc(SearchAll).search({ query: text, sort: order, limit: 50 })) as SearchOutput
    // The first index build runs in the background; ask again until it is done.
    if (!output.status.ready && !output.status.error) {
      clearTimeout(polling)
      polling = setTimeout(() => setTick((count) => count + 1), 700)
    }
    return output
  })

  const sessions = () => (settled() ? (result.latest?.sessions ?? []) : [])
  const status = () => result.latest?.status
  const failure = () => {
    const error = result.error ?? status()?.error
    if (!error) return undefined
    return error instanceof Error ? error.message : String(error)
  }

  const server = () =>
    ctx.servers
      .list()
      .map((id) => ctx.servers.get(id))
      .find((item) => item?.builtin)?.id ?? "sidecar"

  const open = (session: SessionResult | undefined) => {
    if (!session) return
    ctx.tabs.open({ server: server(), id: session.id }, { focus: true })
    props.close()
  }

  const submit = (value: string) => {
    // Enter before the debounce fired: search for what is typed instead of opening a stale result.
    if (value.trim() !== settled()) return settle(value)
    open(sessions()[selected()])
  }

  const move = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    const count = sessions().length
    if (count === 0) return
    event.preventDefault()
    const next = (selected() + (event.key === "ArrowDown" ? 1 : -1) + count) % count
    setSelected(next)
    list?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" })
  }

  const order = (value: Sort) => {
    setSort(value)
    setSelected(0)
    if (list) list.scrollTop = 0
    field?.focus({ preventScroll: true })
  }

  const number = (value: number) => value.toLocaleString(ctx.locale.locale())

  const info = () => {
    const current = status()
    const indexed = current ? ctx.t("indexed", { messages: number(current.messages) }) : ""
    const total = result.latest?.total ?? 0
    if (!settled() || total === 0) return indexed
    const shown = sessions().length
    const count =
      shown < total ? ctx.t("shown.of", { shown: number(shown), total: number(total) }) : ctx.plural("shown", total)
    return indexed ? `${count} · ${indexed}` : count
  }

  const Empty = () => (
    <Switch
      fallback={
        <div class="osa-empty">
          <ui.Icon name="magnifying-glass" size="large" />
          <div class="osa-empty-title">{ctx.t("none.title")}</div>
          <div class="osa-empty-text">{ctx.t("none", { query: settled() })}</div>
        </div>
      }
    >
      <Match when={failure()}>
        {(error) => (
          <div class="osa-empty" data-error>
            <div class="osa-empty-title">{ctx.t("failed.title")}</div>
            <div class="osa-empty-text">{error()}</div>
          </div>
        )}
      </Match>
      <Match when={status() && !status()!.ready}>
        <div class="osa-empty">
          <span class="osa-spin">
            <ui.Loader size="large" />
          </span>
          <div class="osa-empty-title">{ctx.t("indexing.title")}</div>
          <div class="osa-empty-text">
            <Show when={status()?.progress} fallback={ctx.t("indexing")}>
              {(progress) =>
                ctx.t("indexing.progress", { done: number(progress().done), total: number(progress().total) })
              }
            </Show>
          </div>
        </div>
      </Match>
      <Match when={!settled()}>
        <div class="osa-empty">
          <ui.Icon name="magnifying-glass" size="large" />
          <div class="osa-empty-title">{ctx.t("hint.title")}</div>
          <div class="osa-empty-text">{ctx.t("hint")}</div>
        </div>
      </Match>
      <Match when={result.loading || !result.latest}>
        <div class="osa-empty">
          <span class="osa-spin">
            <ui.Loader size="large" />
          </span>
          <div class="osa-empty-text">{ctx.t("searching")}</div>
        </div>
      </Match>
    </Switch>
  )

  return (
    <ui.Dialog title={ctx.t("title")} size="x-large">
      <div class="osa-root" onKeyDown={move}>
        <div class="osa-search">
          <span class="osa-search-icon">
            <ui.Icon name="magnifying-glass" />
          </span>
          <input
            ref={field}
            class="osa-field"
            type="text"
            autofocus
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            aria-label={ctx.t("title")}
            placeholder={ctx.t("placeholder")}
            value={query()}
            onInput={(event) => input(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.isComposing) return
              event.preventDefault()
              submit(event.currentTarget.value)
            }}
          />
          <div class="osa-sort" role="group" aria-label={ctx.t("sort.label")}>
            <For each={["recent", "relevance"] as const}>
              {(value) => (
                <button type="button" aria-pressed={sort() === value} onClick={() => order(value)}>
                  {ctx.t(`sort.${value}`)}
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="osa-results" ref={list}>
          <Show when={sessions().length > 0 && !failure()} fallback={<Empty />}>
            <For each={sessions()}>
              {(session, index) => (
                <>
                  <Show when={session.partial && !sessions()[index() - 1]?.partial}>
                    <div class="osa-group">{ctx.t("partial")}</div>
                  </Show>
                  <button
                    type="button"
                    class="osa-row"
                    tabIndex={-1}
                    data-index={index()}
                    data-selected={selected() === index() ? "" : undefined}
                    onMouseMove={() => setSelected(index())}
                    onClick={() => open(session)}
                  >
                    <div class="osa-head">
                      <span class="osa-title">{session.title}</span>
                      <span class="osa-when" title={new Date(session.time).toLocaleString(ctx.locale.locale())}>
                        {when(session.time, ctx.locale.locale())}
                      </span>
                    </div>
                    <div class="osa-meta">
                      <span class="osa-dir">
                        <ui.Icon name="folder" size="small" />
                        <span>{shorten(session.directory)}</span>
                      </span>
                      <span class="osa-sep">·</span>
                      <span class="osa-count">{ctx.plural("hits", session.hits)}</span>
                      <Show when={session.parentID}>
                        <span class="osa-tag">
                          {session.parentTitle
                            ? ctx.t("subagent", { parent: session.parentTitle })
                            : ctx.t("subagent.plain")}
                        </span>
                      </Show>
                      <Show when={session.archived}>
                        <span class="osa-tag">{ctx.t("archived")}</span>
                      </Show>
                    </div>
                    <div class="osa-snippets">
                      <For each={session.matches.slice(0, 2)}>
                        {(match) => (
                          <div class="osa-snippet">
                            <span class="osa-role" data-role={match.role}>
                              {ctx.t(match.role === "user" ? "you" : "agent")}
                            </span>
                            <For each={match.snippet}>
                              {(part) => (part.hit ? <mark>{part.text}</mark> : <>{part.text}</>)}
                            </For>
                          </div>
                        )}
                      </For>
                    </div>
                  </button>
                </>
              )}
            </For>
          </Show>
        </div>

        <div class="osa-foot">
          <span class="osa-foot-info">{info()}</span>
          <span class="osa-keys">
            <span class="osa-key">
              <ui.Keybind keys={["↑", "↓"]} />
              {ctx.t("key.navigate")}
            </span>
            <span class="osa-key">
              <ui.Keybind keys={["↵"]} />
              {ctx.t("key.open")}
            </span>
            <span class="osa-key">
              <ui.Keybind keys={["Esc"]} />
              {ctx.t("key.close")}
            </span>
          </span>
        </div>
      </div>
    </ui.Dialog>
  )
}

export default Plugin.define({
  ...definition,
  setup(ctx) {
    ctx.add(Style, css)

    let current: { close(): void } | undefined
    const show = (initial?: string) => {
      if (current) return
      const handle = ctx.dialogs.open((dialog) => (
        <SearchDialog
          ctx={ctx}
          close={dialog.close}
          initial={initial}
          onClosed={() => {
            if (current === handle) current = undefined
          }}
        />
      ))
      current = handle
    }

    // The app binds the same default key to its own session search, which only looks at titles, and its command wins
    // the tie. So take the key before the app's keymap sees it. This follows the command's effective keybind: rebind
    // or unbind "Search conversations" in Settings > Shortcuts and the app's own search gets its key back.
    const command = `${ctx.id}.open`
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing) return
      if (!ctx.keybinds.matches(command, event)) return
      // Another dialog is up: leave the key to the app.
      if (!current && ctx.dialogs.active()) return
      event.preventDefault()
      event.stopImmediatePropagation()
      show()
    }
    window.addEventListener("keydown", onKeyDown, true)

    ctx.add(
      Command,
      (): Command => ({
        id: "open",
        title: ctx.t("command.open"),
        description: ctx.t("command.open.description"),
        keywords: "history find full text messages sessions past chats",
        group: ctx.t("command.group"),
        section: "navigation",
        bind: "mod+shift+f",
        slash: { name: "searchall", arguments: true },
        featured: true,
        run: (input) => show(input),
      }),
    )

    ctx.add(
      Command,
      (): Command => ({
        id: "rebuild",
        title: ctx.t("command.rebuild"),
        keywords: "history search reindex",
        group: ctx.t("command.group"),
        run: async () => {
          const toast = ctx.toast.show({ variant: "loading", title: ctx.t("rebuild.running"), persistent: true })
          try {
            await ctx.client.rpc(SearchAll).rebuild({})
            ctx.toast.show({ variant: "success", title: ctx.t("rebuild.done") })
          } catch (error) {
            ctx.toast.show({
              variant: "error",
              title: ctx.t("rebuild.failed"),
              description: error instanceof Error ? error.message : String(error),
            })
          } finally {
            toast.dismiss()
          }
        },
      }),
    )

    return () => window.removeEventListener("keydown", onKeyDown, true)
  },
})
