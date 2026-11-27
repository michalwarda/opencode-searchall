# Promo

The demo GIF in the README and the launch videos are rendered from here, with one command:

```sh
bun run promo            # everything
promo/render.sh launch   # only the cuts with "launch" in their name
```

It needs macOS with OpenCode Desktop installed, plus `bun`, `node`, `ffmpeg` and Google Chrome.

| Output | What it is |
|---|---|
| `promo/out/launch-16x9.mp4` | The launch video. 1920×1080, 18 s, silent |
| `promo/out/launch-4x5.mp4` | The same, laid out for a phone feed. 1080×1350 |
| `promo/out/loop-16x9.mp4` | 8 s: the search and the point, nothing else. For replies |
| `assets/demo.gif` | The loop as a GIF, for the README |
| `assets/search.png` | One frame of it, for the README |

`promo/out` is not committed. The videos are build output; render them when you need them.

## What is real in them

- **The UI is the plugin.** The stage runs `src/gui.tsx` unchanged, styled by OpenCode's own stylesheet and fonts,
  which `extract-app-assets.ts` copies out of the installed app.
- **The search is the plugin.** Every result on screen comes back from `src/store.ts`.
- **The typing is keyboard input**, and the plugin's own debounce decides when a search runs.
- **The conversations are made up.** They come from `test/fixture.ts`, so no real history is in a video.

What is added for the video: the dark stage, the captions, the camera move, the outline around the title, the
opening scene and the end card. They live in `stage/`, not in the plugin.

It is not a screen recording of the app. The window is the plugin's; the app around it is not shown.

## How it works

| File | What it does |
|---|---|
| `render.sh` | Builds the stage, builds the demo database, serves both, records each cut, encodes |
| `record.mjs` | The scripts of the cuts: what is typed and said, and when |
| `stage/main.tsx` | A stand-in for OpenCode's host API, and the stage: camera, captions, intro, end card |
| `stage/index.html` | How the stage looks |
| `serve.ts` | Serves the stage and answers its searches from the real store |
| `extract-app-assets.ts` | Reads OpenCode's stylesheet and fonts out of the app bundle. They are not committed |

Rendering is frame by frame. Chrome's clock is frozen and stepped one frame per screenshot, and everything the
stage animates is a function of that time. Two renders of the same script give the same video.

To change what the videos say, edit the captions in `record.mjs`. To change the conversations, edit
`test/fixture.ts` (the tests assert on some of them).

Drafts for the launch posts are in [posts.md](posts.md).
