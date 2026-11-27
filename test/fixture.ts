// A fictional OpenCode database: the tables and JSON shapes the plugin reads, filled with made-up conversations.
// The tests index it, and the promo videos are recorded on it, so no real conversation ever ends up in either.
//
//   bun test/fixture.ts /tmp/opencode-demo.db

import { Database } from "bun:sqlite"
import { rmSync } from "node:fs"

export const HOME = "/Users/sam"

export interface Turn {
  readonly role: "you" | "agent"
  readonly text: string
}

export interface Conversation {
  readonly title: string
  /** Relative to the home directory. */
  readonly dir: string
  readonly daysAgo: number
  readonly at: readonly [hour: number, minute: number]
  /** Index of the parent conversation, for a subagent. */
  readonly parent?: number
  readonly archived?: boolean
  readonly turns: readonly Turn[]
}

const you = (text: string): Turn => ({ role: "you", text })
const agent = (text: string): Turn => ({ role: "agent", text })

/** The conversations with something to find in them. */
export const conversations: Conversation[] = [
  {
    title: "Ship invoices v2 schema",
    dir: "Projects/billing-api",
    daysAgo: 6,
    at: [16, 12],
    turns: [
      you("add a nullable due_date column to invoices and backfill it from the billing period. keep it one PR"),
      agent(
        "Added the column and a batched backfill job. The schema change is in `db/migrate/0142_invoices_due_date.sql`; the backfill runs in chunks of 5,000 rows so it never holds a long transaction.",
      ),
      you("the migration keeps dying on prod with a lock timeout. why? we only add a nullable column"),
      agent(
        "The ALTER TABLE itself is instant, but it needs an ACCESS EXCLUSIVE lock, and it was queued behind the nightly analytics query. While the migration waits, every new read on invoices queues behind it too, which is why the app stalled.\n\nFix: set `lock_timeout = '3s'` for the migration and retry it with backoff. It fails fast instead of blocking traffic, and succeeds as soon as there is a gap.",
      ),
      you("do that. and make the retry loop the default for every migration"),
      agent(
        "Done. Every migration now runs with a 3s lock timeout and up to 8 retries with jitter. I tested it against a copy of prod with a long-running query held open: the migration backed off four times and went through in 11 seconds.",
      ),
    ],
  },
  {
    title: "Explore how other teams run migrations",
    dir: "Projects/billing-api",
    daysAgo: 6,
    at: [15, 40],
    parent: 0,
    turns: [
      you("survey how strong_migrations, pgroll and Squawk handle lock timeout during a migration. short notes"),
      agent(
        "All three treat an unbounded lock wait as the main risk. strong_migrations sets a lock timeout and tells you to retry; pgroll avoids the long lock with expand/contract; Squawk only lints for it. None of them retries the migration for you.",
      ),
    ],
  },
  {
    title: "Why is checkout flaky on CI",
    dir: "Projects/storefront",
    daysAgo: 3,
    at: [11, 5],
    turns: [
      you("checkout.spec fails about one run in six. only on CI. find out why"),
      agent(
        "It is a race, not CI being slow. The test holds a row lock on the order while the payment webhook tries to update the same order, and the webhook gives up after its 5s timeout. Locally the webhook arrives later, so you never see it.",
      ),
      you("ok so how do we fix it without sleeping in the test"),
      agent(
        "Make the webhook handler wait for the order with `SELECT … FOR UPDATE SKIP LOCKED` and requeue itself when the row is busy. I ran the spec 200 times after the change: 200 passes.",
      ),
    ],
  },
  {
    title: "Plan zero-downtime deploys",
    dir: "Projects/infra",
    daysAgo: 9,
    at: [9, 48],
    turns: [
      you("write down what has to be true for us to deploy during the day without anyone noticing"),
      agent(
        "Four things: backwards-compatible schema changes, each migration in its own transaction with a lock timeout and a statement timeout, health-checked rolling restarts, and a kill switch per feature. The schema rule is the one we break most often.",
      ),
    ],
  },
  {
    title: "Rate limiter for the public API",
    dir: "Projects/gateway",
    daysAgo: 2,
    at: [14, 30],
    turns: [
      you("we need per-key rate limits on the public API. 100 req/s, bursts allowed. what do you suggest"),
      agent(
        "A token bucket in Redis, with the check-and-decrement in one Lua script so it stays atomic under concurrency. Sliding windows are more exact but cost a sorted set per key; you do not need that precision here.",
      ),
      you("what happens when redis is down"),
      agent(
        "Fail open with a local in-memory bucket per instance, at a tenth of the limit. You lose global accuracy for the length of the outage, but nobody gets locked out and nobody gets a free-for-all.",
      ),
    ],
  },
  {
    title: "Rename user_id to account_id",
    dir: "Projects/billing-api",
    daysAgo: 12,
    at: [10, 20],
    turns: [
      you("rename user_id to account_id across the billing tables. no downtime"),
      agent(
        "Planned as expand/contract over three deploys: add account_id and dual-write, backfill and switch reads, then drop user_id. Each migration is small enough to run inside the default timeout.",
      ),
    ],
  },
  {
    title: "Cut cold start of the image worker",
    dir: "Projects/media-pipeline",
    daysAgo: 4,
    at: [17, 2],
    turns: [
      you("the image worker takes 9 seconds to boot. profile it and cut it down"),
      agent(
        "7.1 of the 9 seconds is importing the full vision stack at module load. Lazy-loading the models and shipping a slimmer base image brings a cold start to 1.8s.",
      ),
    ],
  },
  {
    title: "Benchmark embedding models for search",
    dir: "Projects/docs-site",
    daysAgo: 14,
    at: [13, 15],
    turns: [
      you("compare three small embedding models on our docs. recall@10 and latency on a laptop"),
      agent(
        "On 1,200 real queries the smallest model reached 91.4% recall@10 at 6 ms a query; the largest got 93.0% at 31 ms. For docs search the small one is the better trade.",
      ),
    ],
  },
  {
    title: "Add dark mode to settings",
    dir: "Projects/storefront",
    daysAgo: 15,
    at: [12, 0],
    archived: true,
    turns: [
      you("add a dark mode toggle to settings. follow the system by default"),
      agent("Added a three-way toggle (system, light, dark) stored per user. Colors come from the existing tokens."),
    ],
  },
  {
    title: "Untangle the cron timeout alerts",
    dir: "Projects/infra",
    daysAgo: 20,
    at: [8, 30],
    turns: [
      you("we get paged every night for a cron timeout that fixes itself. figure out what it is"),
      agent(
        "It is the 02:00 export overlapping with the backup. Both want the same table and the export waits until its timeout. Moving the export to 03:30 removes the overlap.",
      ),
    ],
  },
]

/** The rest of a working month: conversations you would scroll past while looking for the one above. */
const filler: [title: string, dir: string, ask: string, answer: string][] = [
  ["Refactor auth middleware", "Projects/gateway", "split the auth middleware into token parsing and policy checks", "Split into two modules with the same public interface. All 48 auth tests pass unchanged."],
  ["Fix avatar upload on Safari", "Projects/storefront", "avatar upload does nothing on safari 17. works everywhere else", "Safari sends HEIC by default from the photo picker. The server now converts it; the client no longer filters by extension."],
  ["Write onboarding email copy", "Projects/growth", "three short onboarding emails. plain, no exclamation marks", "Drafted three emails of under 90 words each: what to do first, what most people miss, and how to get help."],
  ["Upgrade to Node 24", "Projects/gateway", "bump the gateway to node 24 and see what breaks", "Two things broke: a deprecated url.parse call and a native module pinned to an old ABI. Both are fixed; CI is green."],
  ["Explain the pricing cache", "Projects/billing-api", "how does the pricing cache get invalidated? I can't follow it", "It is invalidated in three places: on plan edits, on currency refresh, and by a 15 minute TTL. The TTL is the only one that always fires."],
  ["Speed up the test suite", "Projects/storefront", "the suite takes 11 minutes. find the slow parts", "70% of the time is 14 tests that boot a real browser. Sharding them across four workers brings the suite to 4 minutes."],
  ["Draft the Q3 roadmap", "Projects/planning", "turn these notes into a one page roadmap", "One page with three bets, each with an owner and the metric that tells us it worked."],
  ["Investigate memory leak in worker", "Projects/media-pipeline", "worker memory grows until it gets killed every ~6 hours", "The thumbnail cache never evicts. Capping it at 500 entries holds memory flat over a 12 hour soak."],
  ["Add CSV export to reports", "Projects/dashboard", "users want to export the usage report as csv", "Added a streamed CSV export. A 2 million row report downloads without the server holding it in memory."],
  ["Clean up feature flags", "Projects/dashboard", "list flags that have been 100% on for more than 90 days", "31 flags qualify. I removed the 22 with no remaining references and listed the other 9 with their owners."],
  ["Compare queue libraries", "Projects/media-pipeline", "bullmq vs graphile worker vs our own table. which one", "Graphile Worker: you already run Postgres, jobs are transactional with your writes, and throughput is far above what you need."],
  ["Review the webhook retry policy", "Projects/gateway", "is our webhook retry policy reasonable", "Mostly. Five retries over an hour is fine, but there is no jitter, so a recovering customer endpoint gets a thundering herd."],
  ["Make the sidebar keyboard accessible", "Projects/dashboard", "sidebar can't be used with a keyboard", "Added roving tabindex and arrow key navigation. Tested with VoiceOver: every item is announced with its state."],
  ["Set up preview environments", "Projects/infra", "every PR should get its own preview url", "Each PR now gets a namespace with its own database branch. Environments are deleted when the PR closes."],
  ["Migrate icons to a sprite", "Projects/storefront", "we ship 140 separate svg requests on the home page", "Combined into one sprite. Home page requests drop from 187 to 49."],
  ["Write the incident review", "Projects/infra", "write up tuesday's outage from these slack messages", "A one page review: timeline, what we believed at each point, what was actually true, and three follow-ups with owners."],
  ["Tune Postgres autovacuum", "Projects/infra", "the events table bloats every week", "Autovacuum never keeps up at the default scale factor on a table this size. Per-table settings now trigger it every 2% of changes."],
  ["Prototype usage-based billing", "Projects/billing-api", "sketch how metered billing would work with our current invoices", "A usage ledger that closes once per billing period into invoice lines. The existing invoice code does not change."],
  ["Fix timezone bug in reports", "Projects/dashboard", "daily totals are off for users in sydney", "Days were bucketed in UTC. Reports now bucket in the account's timezone; totals match for every zone I tested."],
  ["Document the deploy runbook", "Projects/infra", "write the runbook for a normal deploy and for a rollback", "Two checklists, each under 12 steps, with the exact commands and what to look at after each one."],
  ["Reduce bundle size", "Projects/storefront", "the main bundle is 1.1 MB. cut it", "Removed a duplicated date library and lazy-loaded the editor. The main bundle is 420 KB."],
  ["Evaluate feature store options", "Projects/ml-platform", "do we need a feature store or is a view enough", "A materialized view refreshed every 10 minutes covers every feature you have today. Revisit when you need point-in-time joins."],
  ["Add search to the docs", "Projects/docs-site", "docs need search. keep it static", "A prebuilt index shipped with the site. Search works offline and adds 180 KB."],
  ["Harden the login endpoint", "Projects/gateway", "review login for abuse cases", "Added per-account and per-IP throttling and constant-time comparison. Credential stuffing from the test harness now gets blocked after 10 attempts."],
  ["Plan the mobile release", "Projects/planning", "what's left before we can ship the mobile app", "Seven items. Two block the release: push notification permissions copy and the offline queue."],
  ["Explain this flame graph", "Projects/media-pipeline", "what am I looking at in this flame graph", "Most of the width is JSON parsing of the same manifest on every request. Parse it once at startup."],
  ["Convert the scripts to TypeScript", "Projects/infra", "convert scripts/ to typescript", "All 23 scripts converted. Three had bugs the compiler caught: two undefined variables and one wrong argument order."],
  ["Design the audit log", "Projects/dashboard", "we need an audit log for admin actions", "An append-only table written in the same transaction as the action. Retention is 13 months."],
]

interface Options {
  /** Also create the `session_part` table newer OpenCode versions store assistant text in. */
  readonly parts?: boolean
  /** Leave out the filler conversations. */
  readonly small?: boolean
  readonly now?: number
}

/** Writes the demo database to `path`, replacing what is there. Returns how much it holds. */
export function buildDemoDatabase(path: string, options: Options = {}) {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(path + suffix, { force: true })
  const db = new Database(path, { create: true })
  db.run(`create table session_v2 (id text primary key, project_id text, parent_id text, title text, directory text,
    time_created integer, time_updated integer, time_archived integer)`)
  db.run(`create table session_message (id text primary key, session_id text, type text, seq integer,
    time_created integer, time_updated integer, data text)`)
  db.run("create index session_message_time_created_idx on session_message (time_created)")
  db.run("create unique index session_message_session_seq_idx on session_message (session_id, seq)")
  if (options.parts)
    db.run(`create table session_part (message_id text, session_id text, ordinal integer, type text,
      time_created integer, time_updated integer, data text, primary key (message_id, ordinal))`)

  const now = options.now ?? Date.now()
  const time = (daysAgo: number, hour: number, minute: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() - daysAgo)
    date.setHours(hour, minute, 0, 0)
    return date.getTime()
  }

  const all: Conversation[] = [
    ...conversations,
    ...(options.small
      ? []
      : filler.map(
          ([title, dir, ask, answer], index): Conversation => ({
            title,
            dir,
            daysAgo: 1 + ((index * 7) % 27),
            at: [9 + ((index * 5) % 9), (index * 13) % 60],
            turns: [you(ask), agent(answer)],
          }),
        )),
  ]

  let messages = 0
  all.forEach((conversation, index) => {
    const when = time(conversation.daysAgo, ...conversation.at)
    addSession(db, {
      id: sessionID(index),
      title: conversation.title,
      directory: `${HOME}/${conversation.dir}`,
      parent: conversation.parent === undefined ? undefined : sessionID(conversation.parent),
      time: when,
      archived: conversation.archived,
    })
    conversation.turns.forEach((turn, seq) => {
      messages++
      addMessage(db, {
        id: `msg_demo${index}_${seq}`,
        session: sessionID(index),
        seq,
        role: turn.role,
        text: turn.text,
        time: when - (conversation.turns.length - seq) * 90_000,
      })
    })
  })

  db.close()
  return { sessions: all.length, messages }
}

export const sessionID = (index: number) => `ses_demo${String(index).padStart(2, "0")}`

export function addSession(
  db: Database,
  session: { id: string; title: string; directory: string; parent?: string; time: number; archived?: boolean },
) {
  db.run(
    "insert into session_v2 (id, project_id, parent_id, title, directory, time_created, time_updated, time_archived) values (?, 'demo', ?, ?, ?, ?, ?, ?)",
    [session.id, session.parent ?? null, session.title, session.directory, session.time, session.time, session.archived ? session.time : null],
  )
}

/** Adds a message the way OpenCode stores it: a user prompt as `text`, an agent reply as `content` parts. */
export function addMessage(
  db: Database,
  message: { id: string; session: string; seq: number; role: "you" | "agent"; text: string; time: number; extra?: unknown[] },
) {
  const data =
    message.role === "you"
      ? { time: { created: message.time }, text: message.text }
      : {
          time: { created: message.time },
          agent: "build",
          content: [...(message.extra ?? []), ...(message.text ? [{ type: "text", text: message.text }] : [])],
        }
  db.run(
    "insert into session_message (id, session_id, type, seq, time_created, time_updated, data) values (?, ?, ?, ?, ?, ?, ?)",
    [message.id, message.session, message.role === "you" ? "user" : "assistant", message.seq, message.time, message.time, JSON.stringify(data)],
  )
}

if (import.meta.main) {
  const path = process.argv[2]
  if (!path) throw new Error("usage: bun test/fixture.ts <path>")
  const built = buildDemoDatabase(path)
  console.log(`${built.sessions} conversations, ${built.messages} messages -> ${path}`)
}
