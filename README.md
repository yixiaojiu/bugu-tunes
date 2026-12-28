<div align="center">

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

<img src="apps/web/public/icons/icon-192.png" alt="Bugu Tunes" width="96" height="96" />

# Bugu Tunes

**A community score library for Petit Planet. Practice recorder and guitar, or turn a tune into a path of music tiles.**

[Browse the library](https://bugu-tunes.yixiaojiu.top) · [Play Twinkle, Twinkle, Little Star](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [Open the editor](https://bugu-tunes.yixiaojiu.top/create) · [Download apps](https://bugu-tunes.yixiaojiu.top/download) · [Developer docs](https://bugu-tunes.yixiaojiu.top/usage)

💗 Support Bugu Tunes on Afdian · <https://ifdian.net/a/yixiaojiu>

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

<img src="docs/screenshot.png" alt="The score and recorder keys light up together during playback" width="860" />

</div>

## 🎧 Play your first song

Open a score and choose **Listen** to hear the melody. The seven notes from do to ti match `A S D F J K L` on a keyboard and `1–7` on a touchscreen. Try `A A J J | K K J -`. Hold the last J for an extra beat and you’ve played the opening of *Twinkle, Twinkle, Little Star*.

| Mode | How to practice |
| --- | --- |
| Listen | Follow the highlighted notes. Try 0.5×, 0.75× or normal speed, and loop a tricky passage. |
| Play along | Press the highlighted key. The score waits until you get it right. |
| Rhythm | Count in for four beats, then follow the cursor. Each note earns Perfect, Good or Miss, with a final rating of one to three stars. |
| Score | Fit more bars on screen. A tablet in landscape makes a handy second display. |

Tap one bar to isolate it, or tap a second to select a range. Switch between **ASD** and **123** at any time. The browser remembers your choice. Touchscreens start with numbers. On supported devices the score view keeps the screen awake.

## 🎵 Find scores, play duets and try music tiles

- **Find a score.** Search by title, arranger or tag. Filter by instrument, difficulty or source. Tap the heart to save a score, then use the Favorites filter to find it again. On the web, favorites, recent practice and local scores stay in this browser.
- **Play a duet.** Choose **Duets only** to find paired scores, or pick two scores from the library. Listen to both together, adjust their volumes independently and share a duet link.
- **Try music tiles.** Open the layout and listen as Yuno follows the path, or choose **Try** to walk it yourself. Filter music tile scores by **Blueprints** to find layouts with share codes.
- **Languages.** Choose English, Simplified Chinese, Traditional Chinese or Japanese. The site remembers your choice. On your first visit, it uses the first Chinese preference in your browser to select Simplified or Traditional Chinese, if present.

## 📱 Android and Windows

[Download the Android ARM64 APK or Windows x64 ZIP](https://bugu-tunes.yixiaojiu.top/download). Once the library has loaded, you can read cached scores, compose and listen offline.

In-game auto-play supports recorder and guitar. Android uses an accessibility service and a floating control. Windows uses a hotkey. Music tiles are for layout planning and interactive previews.

**Auto-play may violate the game’s rules and lead to account restrictions or a ban.** You can listen, practice and compose without enabling it.

## ✍️ Write, import and share

- **[Compose](https://bugu-tunes.yixiaojiu.top/create)** by tapping the keys or typing notes. Preview the score as you write, loop selected bars and save on this device. Open **My music → On this device** to edit or delete a score.
- **[AI import](https://bugu-tunes.yixiaojiu.top/import)** gives you a prompt in your chosen language. Send it and the song title to an AI assistant. Include the melody if you have it. Paste just the JSON back into the form, then check the result by ear.
- **Submit to library** from the editor or a local score. A creator account is required for submissions. Email is optional. In **My music → Submissions**, check review status, submit a revision, withdraw a pending submission or unpublish a score. The published version remains available during revision review.
- Share published scores using `/song?id=xxxxxxxx`. The ID survives title changes. A link to a local score only works in the browser where it was saved.
- To report wrong notes, timing issues or an incomplete score, sign in and select the flag on the public score page. Include the affected bars to help the reviewer.

## 🔗 Use scores in your app

- **Read public scores without registering.** [Fetch one score by ID](https://bugu-tunes.yixiaojiu.top/usage#song) or [sync both catalogs](https://bugu-tunes.yixiaojiu.top/usage#catalogs). For noncommercial use, follow the [usage guidelines](https://bugu-tunes.yixiaojiu.top/usage#rules) and [credit the arranger, link to their profile and link to the original score](https://bugu-tunes.yixiaojiu.top/usage#credit).
- **Add your app to Open with.** Follow the [integration guide](https://bugu-tunes.yixiaojiu.top/usage#integrations) to submit a GitHub issue. One application can list web, Android and Windows URLs. After approval, players can open compatible public scores in your app. The [link](https://bugu-tunes.yixiaojiu.top/usage#protocol) carries only `from=bugu-tunes` and `song_id`.

## 📝 Notation and JSON

JSON imports require `title`, `bpm` and `sheet`. New scores use numbers. Recorder and guitar imports also accept letter keys. See [score fields](https://bugu-tunes.yixiaojiu.top/usage#fields) and [notation](https://bugu-tunes.yixiaojiu.top/usage#notation).

For music tiles, add blueprint codes one at a time. The `blueprint_codes` field stores them as an ordered array of strings. Changes to just the codes on a published score go live immediately.

## 🎹 Convert MIDI

The [MIDI tool](scripts/midi-to-sheet.ts) lists bars, then lets you select a passage. The second command converts bars 34–49 at eighth-note resolution.

```bash
node scripts/midi-to-sheet.ts song.mid --min-pitch 60
node scripts/midi-to-sheet.ts song.mid --min-pitch 60 --from 34 --to 49 --grid 2
```

It takes the highest simultaneous pitch, chooses a transposition that minimizes changes and reports adjusted notes. Listen to the result before submitting.

## 🛠 Local development

Use Node.js 24 and pnpm. From the repository root, run

```bash
pnpm install
pnpm dev:web
```

Open [localhost:3721](http://localhost:3721). To test community features, set `NEXT_PUBLIC_API_BASE_URL=http://localhost:8787` in `apps/web/.env.local` using the [example](apps/web/.env.example), restart the web process and run these commands in a second terminal.

```bash
pnpm --filter @bugu-tunes/api db:migrate:local
pnpm dev:api
```

Run the checks and production build from the root.

```bash
pnpm test
pnpm type-check
pnpm lint
pnpm build
```

| Path | Contents |
| --- | --- |
| [apps/web/src/app](apps/web/src/app) | Next.js pages and metadata |
| [apps/web/src/features](apps/web/src/features) | Library, player, guide, editor, imports, downloads, accounts and review |
| [apps/web/src/i18n](apps/web/src/i18n) | i18next resources and language selection |
| [apps/web/src/songs](apps/web/src/songs) | Bundled scores |
| [apps/client](apps/client) | Flutter app and native Android and Windows code |
| [apps/api](apps/api) | Hono API and [D1 schema](apps/api/migrations) |
| [packages/shared](packages/shared) | Score types, parser and validation |

The build exports to `apps/web/out/`. Cloudflare Pages runs the bundled Worker for `/api/*`. The remaining pages and assets are static.

## 📜 Credits

Bugu Tunes is an unofficial fan project, unaffiliated with Petit Planet or HoYoverse. These simplified arrangements are for practice and sharing. All rights to the original music belong to their respective owners.
