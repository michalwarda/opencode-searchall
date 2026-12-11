// opencode-searchall for OpenCode (Rune): the palette.
//
// The index and the search live in the server part of this plugin (`src/`), which OpenCode loads from
// `opencode.json`. This is only the window: a dialog with a field and a list, which asks the server over the plugin
// RPC (`POST /api/rpc/searchall/search`) and opens the conversation you pick.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const format = require("./format");

const RPC = "searchall";
const DIALOG = "search";
/** Most conversations asked for. */
const LIMIT = 50;
/** Seconds after the last keystroke before a search goes out. */
const DEBOUNCE = 0.14;
/** Seconds between asks while the server builds its first index. */
const POLL = 0.7;
/** Previews under each conversation. */
const PREVIEWS = 2;

// Styles shared by many nodes are frozen once: the host decodes a frozen props object a single time.
const TITLE = Object.freeze({ size: 13, weight: "medium", lineHeight: 20, color: "text-strong", noWrap: true, truncate: true, grow: 1, shrink: true });
const WHEN = Object.freeze({ size: 11, lineHeight: 20, color: "text-muted", tabular: true, noWrap: true });
const META = Object.freeze({ size: 12, lineHeight: 16, color: "text-muted", noWrap: true });
const PATH = Object.freeze({ size: 11, lineHeight: 16, color: "text-muted", mono: true, noWrap: true, truncate: true, shrink: true });
const SNIPPET = Object.freeze({ size: 13, lineHeight: 19, color: "text-weak", wrap: true, maxLines: 2, w: "full" });
const EMPTY_TITLE = Object.freeze({ size: 13, weight: "medium", lineHeight: 18, color: "text-strong", textAlign: "center" });
const EMPTY_TEXT = Object.freeze({ size: 13, lineHeight: 18, color: "text-muted", textAlign: "center", wrap: true });
const FOOT = Object.freeze({ size: 12, lineHeight: 16, color: "text-muted", noWrap: true });

module.exports = plugin.defineWindow((ctx) => {
    const { Server, Http, Dialog, Tabs, Toast, I18n, System, App, Theme } = ctx.services;
    const t = (key, args) => I18n.T(key, args);

    const changed = ctx.CreateSignal();
    const editor = ctx.CreateEditor("");

    /** What the list shows. Replaced, never mutated, so a render always sees one consistent answer. */
    let shown = { query: "", sessions: [], total: 0, status: null, failure: null };
    let sort = "recent";
    let selected = 0;
    let loading = false;
    /** The query the last request went out for; the field may be ahead of it by one debounce. */
    let settled = "";
    /** Bumped for every request: a late answer to an old question is dropped. */
    let asked = 0;
    /** Bumped when the rows themselves change, so the list rebuilds them. */
    let rows = 0;
    let typing = null;
    let polling = null;

    function cancel(handle) {
        if (handle) task.cancel(handle);
        return null;
    }

    // A development switch: `--searchall-endpoint http://127.0.0.1:4517/rpc` sends searches to a plain HTTP server
    // instead of the OpenCode server, so the window can be rendered headlessly against a demo database.
    const endpoint = App.Arg("searchall-endpoint");
    function call(method, input) {
        if (endpoint) return Http.FetchAsync({ url: `${endpoint}/${method}`, method: "POST", json: input, timeout: 15 });
        return Server.RpcAsync(RPC, method, input);
    }

    function ask() {
        typing = cancel(typing);
        polling = cancel(polling);
        const mine = ++asked;
        const query = settled;
        loading = true;
        changed.Fire();
        task.spawn(async () => {
            let answer;
            try {
                answer = format.unwrap(await call("search", { query, sort, limit: LIMIT }));
            } catch (error) {
                answer = { error: String(error), missing: false, offline: false };
            }
            if (mine !== asked) return;
            loading = false;
            rows++;
            selected = 0;
            if (answer.output) {
                const output = answer.output;
                shown = { query, sessions: query ? output.sessions : [], total: output.total || 0, status: output.status, failure: null };
                // The first index builds in the background on the server: ask again until it is ready.
                if (!output.status.ready && !output.status.error && Dialog.IsOpen(DIALOG)) polling = task.delay(POLL, ask);
            } else {
                shown = { query, sessions: [], total: 0, status: shown.status, failure: answer };
            }
            changed.Fire();
        });
    }

    function settle(text) {
        settled = String(text || "").trim();
        ask();
    }

    function open(session) {
        if (!session) return;
        Dialog.Close();
        closed();
        Tabs.Open({ sessionId: session.id, focus: true });
    }

    function closed() {
        typing = cancel(typing);
        polling = cancel(polling);
        asked++;
        loading = false;
    }

    function show(input) {
        const initial = typeof input === "string" ? input.trim() : "";
        if (Dialog.IsOpen(DIALOG)) {
            if (initial) editor.SetText(initial);
            editor.Focus();
            editor.SelectAll();
            return;
        }
        shown = { query: "", sessions: [], total: 0, status: shown.status, failure: null };
        selected = 0;
        rows++;
        editor.SetText(initial);
        Dialog.Open(DIALOG);
        editor.Focus();
        settle(initial);
    }

    editor.Changed.Connect((text) => {
        if (!Dialog.IsOpen(DIALOG)) return;
        typing = cancel(typing);
        typing = task.delay(DEBOUNCE, settle, text);
    });

    editor.Submitted.Connect((text) => {
        if (!Dialog.IsOpen(DIALOG)) return;
        // Enter before the debounce fired: search for what is typed rather than open a stale result.
        if (String(text || "").trim() !== settled) return settle(text);
        open(shown.sessions[selected]);
    });

    editor.KeyPressed.Connect((key) => {
        if (!Dialog.IsOpen(DIALOG) || shown.sessions.length === 0) return;
        if (key !== "ArrowDown" && key !== "ArrowUp") return;
        selected = format.step(selected, key === "ArrowDown" ? 1 : -1, shown.sessions.length);
        changed.Fire();
    });

    // ---- Drawing ----------------------------------------------------------------------------------------------------

    function clock() {
        return {
            now: System.Now(),
            offset: (ms) => System.UtcOffset(ms),
            date: (ms, style) => I18n.Date(ms, style),
            relativeDay: (days) => I18n.RelativeDay(days),
        };
    }

    function preview(match, index) {
        /** @type {UiRichItem[]} */
        const items = [{ text: `${t(match.role === "user" ? "you" : "agent")}  `, size: 11, weight: "semibold", color: match.role === "user" ? "text-interactive" : "text-weaker" }];
        for (const part of match.snippet) {
            items.push(part.hit ? { text: part.text, color: "text-strong", weight: "semibold", underline: "status-warning" } : part.text);
        }
        return ui.rich(items, SNIPPET, { key: `preview-${index}` });
    }

    function row(index, now) {
        const session = shown.sessions[index];
        const picked = index === selected;
        const meta = [
            ui.icon("folder", { size: 12, color: "icon-weak" }),
            ui.text(format.shorten(session.directory), PATH),
            ui.text("·", META, { color: "text-faint" }),
            ui.text(t("hits", { count: session.hits }), META),
        ];
        if (session.parentID) meta.push(ui.badge({ text: session.parentTitle ? t("subagent", { parent: session.parentTitle }) : t("subagent.plain"), shrink: true }));
        if (session.archived) meta.push(ui.badge({ text: t("archived") }));

        const body = ui.col(
            {
                key: `conversation-${session.id}`,
                role: "button",
                label: session.title,
                w: "full",
                px: 12,
                pt: 10,
                pb: 12,
                radius: 8,
                fill: picked ? "surface-hover" : undefined,
                hover: "surface-hover",
                press: "surface-press",
                onPress: () => open(session),
            },
            [
                ui.row({ w: "full", gap: 12, align: "center" }, [
                    ui.text(session.title, TITLE),
                    ui.text(format.when(session.time, now), WHEN),
                ]),
                ui.row({ w: "full", gap: 6, align: "center", mt: 1 }, meta),
                ui.row({ w: "full", gap: 10, mt: 8 }, [
                    ui.box({ w: 2, radius: 1, fill: picked ? "border-strong" : "border-weak" }),
                    ui.col({ gap: 6, grow: 1, shrink: true, minW: 0 }, session.matches.slice(0, PREVIEWS).map(preview)),
                ]),
            ]
        );

        // The first conversation that only matches some of the words gets a heading over it.
        const previous = shown.sessions[index - 1];
        if (!session.partial || (previous && previous.partial)) return body;
        return ui.col({ key: `group-${session.id}`, w: "full" }, [
            ui.col({ w: "full", px: 12, pt: 7 }, [ui.divider()]),
            ui.text(t("partial"), META, { px: 12, pt: 11, pb: 6 }),
            body,
        ]);
    }

    function empty(icon, title, text, tone) {
        const children = [];
        if (icon === "loader") children.push(ui.loader({ size: 20, mb: 8 }));
        else if (icon) children.push(ui.icon(icon, { size: 20, color: "icon-weak", mb: 8 }));
        if (title) children.push(ui.text(title, EMPTY_TITLE, tone ? { color: tone } : undefined));
        if (text) children.push(ui.text(text, EMPTY_TEXT));
        return ui.col({ key: "empty", w: "full", grow: 1, center: true, pad: 24 }, [
            ui.col({ maxW: 380, gap: 4, align: "center", role: "status" }, children),
        ]);
    }

    function results() {
        const failure = shown.failure;
        if (failure) {
            if (failure.missing) return empty("magnifying-glass", t("missing.title"), t("missing"));
            return empty(null, t(failure.offline ? "offline.title" : "failed.title"), failure.error, "status-danger");
        }
        const status = shown.status;
        if (status && status.error) return empty(null, t("failed.title"), status.error, "status-danger");
        if (status && !status.ready) {
            const progress = status.progress;
            return empty("loader", t("indexing.title"), progress ? t("indexing.progress", { done: I18n.Number(progress.done), total: I18n.Number(progress.total) }) : t("indexing"));
        }
        if (!shown.query) return empty("magnifying-glass", t("hint.title"), t("hint"));
        if (shown.sessions.length === 0) {
            if (loading) return empty("loader", null, t("searching"));
            return empty("magnifying-glass", t("none.title"), t("none", { query: shown.query }));
        }

        const now = clock();
        return ui.virtualList({
            // A new answer is a new list: it starts at the top instead of keeping the last one's scroll position.
            key: `results-${rows}`,
            role: "list",
            label: t("title"),
            w: "full",
            grow: 1,
            minH: 0,
            shrink: true,
            px: 6,
            pt: 6,
            pb: 8,
            gap: 1,
            count: shown.sessions.length,
            estimatedRowHeight: 112,
            version: `${rows}:${Theme.Current().id}:${Theme.IsDark()}:${I18n.Locale().id}`,
            rowVersions: shown.sessions.map((_, index) => index === selected),
            rowKey: (index) => shown.sessions[index].id,
            renderRow: (index) => row(index, now),
            scrollToIndex: selected,
        });
    }

    function info() {
        const status = shown.status;
        const indexed = status ? t("indexed", { messages: I18n.Number(status.messages) }) : "";
        if (!shown.query || shown.total === 0) return indexed;
        const count = shown.sessions.length < shown.total
            ? t("shown.of", { shown: I18n.Number(shown.sessions.length), total: I18n.Number(shown.total) })
            : t("shown", { count: shown.total });
        return indexed ? `${count} · ${indexed}` : count;
    }

    function hint(keys, label) {
        return ui.row({ gap: 6, align: "center" }, [...keys.map((key) => ui.keybind({ keys: key })), ui.text(label, FOOT)]);
    }

    function order(value, label) {
        const active = sort === value;
        return ui.button({
            key: `sort-${value}`,
            text: label,
            size: "small",
            variant: active ? "neutral" : "ghost-muted",
            pressed: active,
            onPress: () => {
                if (!active) {
                    sort = value;
                    ask();
                }
                editor.Focus();
            },
        });
    }

    ctx.AddDialog({
        id: DIALOG,
        title: t("title"),
        size: "x-large",
        layer: "standard",
        onDismiss: closed,
        render: (view) => {
            const version = `${changed.Version()}:${Theme.Current().id}:${Theme.IsDark()}:${I18n.Locale().id}`;
            return ui.col({ key: "searchall", w: "full", h: "full" }, [
                ui.row({ key: "search", w: "full", h: 52, pl: 18, pr: 12, gap: 10, align: "center" }, [
                    ui.icon("magnifying-glass", { size: 16, color: "icon-weak" }),
                    ui.field({
                        key: "searchall-field",
                        editor,
                        variant: "bare",
                        dir: "auto",
                        placeholder: t("placeholder"),
                        label: t("title"),
                        keys: ["ArrowUp", "ArrowDown"],
                        grow: 1,
                    }),
                    view.Memo("sort", `${sort}:${I18n.Locale().id}`, () =>
                        ui.row({ key: "sort", role: "group", label: t("sort.label"), gap: 2, pad: 2, radius: 7, fill: "surface-1" }, [
                            order("recent", t("sort.recent")),
                            order("relevance", t("sort.relevance")),
                        ])
                    ),
                ]),
                ui.divider(),
                view.Memo("body", version, () => ui.col({ key: "body", w: "full", grow: 1, minH: 0, shrink: true }, [results()])),
                ui.divider(),
                view.Memo("foot", version, () =>
                    ui.row({ key: "foot", w: "full", h: 36, px: 16, gap: 14, align: "center" }, [
                        ui.text(info(), FOOT, { truncate: true, shrink: true, grow: 1 }),
                        hint(["up", "down"], t("key.navigate")),
                        hint(["enter"], t("key.open")),
                        hint(["escape"], t("key.close")),
                    ])
                ),
            ]);
        },
    });

    ctx.AddCommand({
        id: "open",
        title: t("command.open"),
        description: t("command.open.description"),
        keywords: "history find full text messages sessions past chats searchall",
        group: t("command.group"),
        section: "navigation",
        // The app's own Search sessions holds mod+shift+f and wins it. The second chord takes over the moment that
        // one is unbound or moved in Settings > Shortcuts.
        bind: "mod+alt+f, mod+shift+f",
        slash: { name: "searchall", arguments: true },
        featured: true,
        editable: true,
        run: (input) => {
            show(input);
        },
    });

    ctx.AddCommand({
        id: "rebuild",
        title: t("command.rebuild"),
        keywords: "history search reindex searchall",
        group: t("command.group"),
        run: async () => {
            const toast = Toast.Show({ title: t("rebuild.running"), persistent: true });
            let failed;
            try {
                failed = format.failure(await call("rebuild", {}));
            } catch (error) {
                failed = { error: String(error) };
            }
            toast.Dismiss();
            if (failed) Toast.Error(t("rebuild.failed"), failed.error);
            else Toast.Success(t("rebuild.done"));
        },
    });

    ctx.Disposing.Connect(closed);
});