# Launch posts

Drafts. Nothing here has been posted.

## Before you post

1. Push the repo and publish to npm. The posts say "one line in opencode.json", which needs the package to exist.
   The link below assumes `github.com/michalwarda/opencode-searchall`; change it if the repo lives elsewhere.
2. Render the videos: `bun run promo`. They land in `promo/out/`.
3. Watch them once.

## The videos

| File | Where |
|---|---|
| `out/launch-16x9.mp4` | X main post |
| `out/launch-4x5.mp4` | LinkedIn. Also X, if you'd rather fill a phone screen than a desktop one |
| `out/loop-16x9.mp4` | Replies: 8 seconds, straight to the point |

How the launch video is built, and why:

| Seconds | On screen | Why |
|---|---|---|
| 0 – 2.2 | "the agent already fixed this once. which chat was it?" next to a scrolling pile of conversations | The feed shows this frame before anyone presses play. It is the problem, in the reader's own words, with motion |
| 2.4 – 5.5 | `⌘⇧F`, then "lock timeout migration" typed, results arriving as it is typed | One shortcut, no setup. The search is the real one |
| 5.5 – 9 | The camera moves in on the first hit; its title, "Ship invoices v2 schema", gets outlined. "the title says nothing about locks. the answer does." | The whole pitch in one frame: you could never have found this by title |
| 9 – 11.5 | Arrow keys through the hits. "every conversation. every folder. subagents too." | It was not one lucky hit |
| 11.5 – 15 | A second search, "thundering herd". "as fast as you type." | Speed, shown rather than claimed |
| 15 – 18 | Name, the install line, "MIT · local index · nothing leaves your machine" | What to do next, and the three objections answered |

No voice, no music: X and LinkedIn autoplay muted, so everything is in the captions. The conversations are
fictional; the UI and the search are the plugin's. See [README.md](README.md) for exactly what is real.

Alt text:

> A dark screen: "the agent already fixed this once. which chat was it?" beside a scrolling list of conversations.
> A search window opens. "lock timeout migration" is typed and results appear. The camera moves in on the first
> one, titled "Ship invoices v2 schema", with the matching words highlighted in the agent's replies. Caption: "the
> title says nothing about locks. the answer does." A second search, "thundering herd", finds one conversation.
> End card: opencode-searchall.

---

## X

Upload the video itself, not a link to it. The link goes in the first reply, the way you did it for qev.

### Main post

The story. It is true, it is short, and the middle line is the joke.

```
yesterday I asked an agent about a benchmark score. today I couldn't find the chat. opencode search only looks at titles.

so I had an agent build search for my conversations with agents.

⌘⇧F · every chat · every folder · ~20 ms
```

229 characters. Attach `out/launch-16x9.mp4`.

### Reply 1: the link

```
Get it for urself. One line in opencode.json:

"plugins": ["opencode-searchall"]

https://github.com/michalwarda/opencode-searchall
```

### Reply 2: thanks, with the tags

```
Thanks @opencode for making the desktop app pluggable and @LukeParkerDev for the GUI plugin API.
```

### Reply 3: what it doesn't do

```
What it doesn't do: no tool output in the index, and it opens the conversation, not the exact message. It reads the OpenCode db directly, read-only. Nothing leaves your machine.
```

You posted that you unfollow people whose whole feed sells their product as snake oil. This reply is the opposite
of that, and it answers the first questions people ask.

### If you'd rather open like the qev launch

```
Say hi to opencode-searchall. Search everything you and your agents said in OpenCode.

⌘⇧F · every conversation · every folder

16k messages searched in ~20 ms. Local index, MIT.

The built-in search only matches titles. What I remember is never in the title.
```

259 characters.

### Day two: the fact, not the product

A second post the next day. It does not ask anyone to install anything. It is the one thing I learned building
this that someone who never uses OpenCode would still find interesting, and it is the kind of post that gets quoted.

```
an opencode database is 99% tool output and reasoning.

mine is over 2 GB. the part me and the agents actually said is 12 MB.

that's why full-text search over 16k messages takes 20 ms. index only what a person would remember.
```

Attach `out/loop-16x9.mp4`, and reply to it with the repo link.

### Who to tag, and where

| Who | Why | Where |
|---|---|---|
| `@opencode` | Official account. It reposts community work | Reply 2, and tagged on the video (X lets you tag accounts on media without spending characters) |
| `@LukeParkerDev` | Announced plugins for OpenCode Desktop and keeps a public list of community GUI plugins. The person most likely to repost a new one | Reply 2, and tagged on the video |
| `@thdxr` | Dax, builds OpenCode. Large reach in exactly this audience | Tagged on the video only. A cold @ in the text reads as asking for a repost |

No tags in the main post. A post that opens with three mentions reads like an ad, and the replies reach the same
people.

### Two things worth more than any tag

1. **Reply to Luke's community plugins post**, <https://x.com/LukeParkerDev/status/2115983633022644727>, with
   `out/loop-16x9.mp4`. That thread is where people look for desktop plugins.

   ```
   one more for the list: search over everything said in every conversation, not just titles. ⌘⇧F.
   ```

2. **Comment on the feature request.** <https://github.com/anomalyco/opencode/issues/41354> is people asking for
   exactly this. Everyone subscribed gets the notification.

   ```
   Until this lands in core, I published a plugin that does it for OpenCode Desktop:
   https://github.com/michalwarda/opencode-searchall
   Separate FTS5 index, user and assistant text only, reads the database read-only.
   ```

---

## LinkedIn

Upload `out/launch-4x5.mp4`. Link in the first comment.

```
I lost a conversation with an AI agent yesterday.

I knew I had asked about a benchmark score. I didn't remember which chat it was in, or which project folder. OpenCode's search only matches conversation titles, and what you remember is never in the title.

So I had an agent build the missing piece: search across everything said in every OpenCode conversation.

⌘⇧F, type a few words you remember, and it searches what you wrote and what the agents answered, in every folder.

Some numbers from my own history:
· 16,000 messages in 675 conversations
· first index: 8 seconds
· one search: about 20 ms
· index on disk: 52 MB

It runs locally. Nothing leaves your machine, and it never writes to OpenCode's database.

What it doesn't do: it doesn't index tool output, and it opens the conversation rather than the exact message.

It's a plugin for OpenCode Desktop, MIT licensed. Link in the comments.
```

First comment:

```
https://github.com/michalwarda/opencode-searchall

Install: add "opencode-searchall" to "plugins" in opencode.json.
```

Tag the OpenCode company page if the mention picker finds it. Tag people only if you know them. No hashtags, or
`#opencode` at most; you don't use them on X and they would look pasted on.

---

## Hacker News

```
Show HN: Search everything you and your agents said in OpenCode (the built-in search only matches titles)
```

Link to the repo. First comment: the two-sentence story, the numbers, and the Limits section of the README.

---

## Timing

Your followers are split between Poland and the Bay Area. Around 17:00–18:00 Warsaw on a weekday is morning in
San Francisco and still working hours in Europe. X first; the "99%" post and LinkedIn the day after.

## Every claim, and where it comes from

| Claim | Source |
|---|---|
| 16k messages, 675 conversations | Your index: 16,098 messages, 677 conversations at the time of writing |
| ~20 ms per search | Measured on your index: 8 to 39 ms across the queries I ran |
| First index in 8 seconds | Measured twice: 8.3 s and 8.4 s |
| 52 MB index | Size of `~/.cache/opencode-searchall` |
| 99% is tool output and reasoning; 12 MB of 2+ GB is what was said | The index holds 12.0 MB of text; your OpenCode database file is 2.13 GiB |
| The built-in search only matches titles | OpenCode's session search calls `session.list({ search })`, which filters on the title |
| Nothing leaves your machine | The plugin has no network code |
| "I had an agent build it" | True |
