<div align="center">

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

<img src="apps/web/public/icons/icon-192.png" alt="Bugu Tunes" width="96" height="96" />

# Bugu Tunes

**Play the recorder in Petit Planet, one key at a time.**

[Browse the library](https://bugu-tunes.yixiaojiu.top) · [Play Twinkle, Twinkle, Little Star](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [Open the editor](https://bugu-tunes.yixiaojiu.top/create)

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

## 🎵 Find and save music

The [library](https://bugu-tunes.yixiaojiu.top) combines bundled scores and approved submissions. It shows the three latest releases and nine daily picks. Search by title, artist, source or tag, and filter by difficulty or contributor. Use the heart to save favorites. Favorites, recent practice and local scores stay in this browser. Clearing site data removes them.

Choose **English**, **简体中文** or **日本語** in the home navigation or at the bottom of other pages. Your choice is saved locally and takes priority. Until you choose, the site uses Simplified Chinese if any form of Chinese appears in your browser preferences. Otherwise it uses the first match for English or Japanese, or Simplified Chinese if neither matches. The URL and original score data stay the same.

The in-game recorder has seven pitches in one octave. Arrangers transpose melodies, fold notes into that octave and replace accidentals with nearby notes. Some scores cover just a chorus.

## ✍️ Write, import and share

- **[Compose](https://bugu-tunes.yixiaojiu.top/create)** by tapping the keys or typing notes. Preview the score as you write, loop selected bars and save on this device. Open **My music → On this device** to edit or delete a score.
- **[AI import](https://bugu-tunes.yixiaojiu.top/import)** gives you a prompt in your chosen language. Send it and the song title to an AI assistant. Include the melody if you have it. Paste just the JSON back into the form, then check the result by ear.
- **Submit to library** from the editor or a local score. A creator account is required for submissions. Email is optional. In **My music → Submissions**, check review status, submit a revision, withdraw a pending submission or unpublish a score. The published version remains available during revision review.
- Share published scores using `/song?id=xxxxxxxx`. The ID survives title changes. A link to a local score only works in the browser where it was saved.
- Visit the [app download page](https://bugu-tunes.yixiaojiu.top/download) for Android release information and download links when available.
- When using public scores in a noncommercial project, keep the arranger’s name, profile link and original score link. See [Using scores](https://bugu-tunes.yixiaojiu.top/usage) for a credit example, both catalog endpoints and sync guidance.

## 📝 Notation and JSON

| Symbol | Meaning |
| --- | --- |
| `A S D F J K L` | Do, re, mi, fa, sol, la, ti. Spaces separate beats. Digits `1–7` work too. |
| `-` | Extend the previous note or rest for one beat. |
| `0` | Rest for one beat. |
| `[AS]` | Split a beat evenly. Here A and S each last half a beat. |
| `A [-S]` | Hold A for a beat and a half, then play S for half a beat. |
| `\|` | Mark a bar line without adding time. |

The importer requires `title`, `bpm` and `sheet`. It generates the ID. Optional fields are `instrument` (`recorder`, `guitar`, `music_tiles`), `subtitle`, `author`, `author_url`, `notes`, `tags` and `difficulty` (1–3). Use an HTTP or HTTPS profile link only with an author. Leave out fields you don’t need. Unknown fields and invalid notation are rejected.

New scores use digits. Letter scores still import. For `music_tiles`, `1'` is high do and `[71']` gives ti and high do half a beat each. Place `(15)` side by side to sound do and so together. In `[(15)(26)]`, each pair gets half a beat. Run along the seam and center single tiles on that line. Optional `blueprint_codes` stores an ordered array of strings. Enter one per line. Once a score is published, edits to blueprint codes alone go live immediately. All other revisions require review. Follow the arrows in the layout and leave gaps empty.

```json
{
  "title": "团子大家族",
  "subtitle": "だんご大家族 · 《CLANNAD》· 作曲 麻枝准",
  "author": "布谷小调",
  "tags": ["动漫", "治愈"],
  "difficulty": 2,
  "bpm": 120,
  "sheet": "[21] 4 4 5 | 5 6 4 1 |\n[21] 4 4 5 | 5 6 4 - |\n[21] 4 4 5 | 5 6 4 1 |\n[21] 4 4 5 | 4 - - - |"
}
```

The [import prompts](apps/web/src/features/import/import-prompt.ts) share a tested example. For bundled scores, see [Twinkle, Twinkle, Little Star](apps/web/src/songs/twinkle-star.ts) and the [index](apps/web/src/songs/song-list.ts). Bundled entries include a unique ID, `published_at` and `updated_at`. New player submissions go through the website.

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
| [apps/web/src/features](apps/web/src/features) | Library, player, guide, editor, imports, installation, accounts and review |
| [apps/web/src/i18n](apps/web/src/i18n) | i18next resources and language selection |
| [apps/web/src/songs](apps/web/src/songs) | Bundled scores |
| [apps/api](apps/api) | Hono API and [D1 schema](apps/api/migrations) |
| [packages/shared](packages/shared) | Score types, parser and validation |

The build exports to `apps/web/out/`. Cloudflare Pages runs the bundled Worker for `/api/*`. The remaining pages and assets are static.

## 📜 Credits

Bugu Tunes is an unofficial fan project, unaffiliated with Petit Planet or HoYoverse. These simplified arrangements are for practice and sharing. All rights to the original music belong to their respective owners.
