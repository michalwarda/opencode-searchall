// Pure helpers for the Rune palette: no host API in here, so `bun test` can run them.

const format = {};

/** `/Users/me/Projects/app` as `~/Projects/app`. A window can't read the home directory, so this reads the shape. */
format.shorten = function shorten(directory) {
    return String(directory || "").replace(/^(\/Users|\/home)\/[^/]+(?=\/|$)/, "~");
};

/**
 * Why a `Server.RpcAsync` (or dev endpoint) answer is a failure, or null when it is not.
 * `missing` means the server answered but has no `searchall` RPC: the server plugin isn't installed there.
 */
format.failure = function failure(response) {
    const res = response || {};
    if (res.ok) return null;
    const body = res.json && typeof res.json === "object" ? res.json : null;
    const type = body ? body.type : undefined;
    const status = typeof res.status === "number" ? res.status : 0;
    return {
        error: (body && body.message) || res.error || (status ? `HTTP ${status}` : "The server did not answer"),
        missing: type === "rpc.unavailable" || type === "rpc.method_not_found" || status === 404,
        offline: status === 0,
    };
};

/** What a search answer holds: `{ output }`, or the failure. The server wraps its answer in `{ output }`. */
format.unwrap = function unwrap(response) {
    const failed = format.failure(response);
    if (failed) return failed;
    const body = response.json && typeof response.json === "object" ? response.json : null;
    const output = body && "output" in body ? body.output : body;
    if (!output || !Array.isArray(output.sessions) || !output.status) {
        return { error: "The server sent an answer this plugin can't read", missing: false, offline: false };
    }
    return { output };
};

/**
 * A moment for a result row: the time today, "Yesterday 4:10 PM", then a date, with the year only when it is
 * not this one. `clock` supplies the host's own formatting, so the row reads like the rest of the app:
 * `{ now, offset(ms) => seconds east of UTC, date(ms, style), relativeDay(days) }`.
 */
format.when = function when(time, clock) {
    const day = (ms) => Math.floor((ms / 1000 + clock.offset(ms)) / 86400);
    const days = day(clock.now) - day(time);
    if (days === 0) return clock.date(time, "time");
    if (days === 1) {
        const yesterday = clock.relativeDay(-1);
        if (yesterday) return `${yesterday.charAt(0).toUpperCase()}${yesterday.slice(1)} ${clock.date(time, "time")}`;
    }
    if (days > 0 && days < 7) return clock.date(time, "monthDayTime");
    const year = (ms) => new Date(ms + clock.offset(ms) * 1000).getUTCFullYear();
    return clock.date(time, year(time) === year(clock.now) ? "monthDay" : "monthDayYear");
};

/** Moves a selection by `step` in a list of `count`, wrapping at both ends. */
format.step = function step(selected, delta, count) {
    if (count <= 0) return 0;
    return (((selected + delta) % count) + count) % count;
};

module.exports = format;