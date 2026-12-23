<div align="center">

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語**

<img src="apps/web/public/icons/icon-192.png" alt="ブグメロディ" width="96" height="96" />

# ブグメロディ

**『プチプラネット』のリコーダーを、キーを見ながら一音ずつ。**

[曲を探す](https://bugu-tunes.yixiaojiu.top) · [きらきら星を弾く](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [楽譜を作る](https://bugu-tunes.yixiaojiu.top/create)

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)

<img src="docs/screenshot.png" alt="試聴中の音符と対応するキーが同時に光る楽譜画面" width="860" />

</div>

## 🎧 最初の一曲

楽譜を開いて「試聴」を押すと、メロディーに合わせてキーが光ります。ドからシまでの7音は、PCでは `A S D F J K L`、スマホでは `1〜7` に対応します。まずは `A A J J | K K J -` を弾いてみましょう。最後のJをもう1拍伸ばすと「きらきら星」の出だしになります。

| モード | 練習方法 |
| --- | --- |
| 試聴 | 楽譜とキーの光を追って聴きます。0.5倍速、0.75倍速、原速を選べます。苦手な小節はループ再生できます。 |
| 演奏 | 光るキーを押しましょう。正しい音を押すまで先に進まないので、自分のペースで練習できます。 |
| リズム | 4拍のカウント後、カーソルに合わせて演奏します。「ぴったり」「惜しい」「ミス」を記録し、最後に星1〜3個で評価します。 |
| 楽譜 | 楽譜をコンパクトに表示します。横向きのタブレットを譜面台代わりに使えます。 |

小節を1つタップするとその小節を、別の小節もタップするとその範囲を練習できます。英字（ASD）と数字（123）の表示はいつでも切り替えられ、選択はブラウザに保存されます。タッチ端末の初期表示は数字です。対応端末では楽譜の表示中に画面が消えないようにします。

## 🎵 曲を探す・保存する

[曲一覧](https://bugu-tunes.yixiaojiu.top) には収録曲と審査に通った投稿が並びます。トップには新着3曲と日替わり9曲を表示します。曲名、作者、出典、タグで検索し、難易度や提供元で絞り込めます。ハートを押すとお気に入りに追加できます。お気に入り、最近の練習、端末の楽譜はブラウザ内に保存され、サイトデータを消去すると削除されます。

ホーム上部、または各ページの下部で **English・简体中文・日本語** を切り替えられます。手動で選んだ言語はこのブラウザに保存され、次回から優先されます。未選択の場合、ブラウザの優先言語に中国語が含まれていれば簡体字中国語で表示します。含まれていなければ英語と日本語のうち優先順位が高い方を使い、どちらもなければ簡体字中国語で表示します。URLや曲名、投稿者の記載内容は変わりません。

ゲーム内のリコーダーは1オクターブの7音で、半音がありません。移調して範囲外の音を同じ音名に折り返し、半音は近くの音に置き換えています。サビのみのアレンジもあります。

## ✍️ 作成・取り込み・投稿

- **[楽譜を作る](https://bugu-tunes.yixiaojiu.top/create)** でキーを押すか、記号を直接入力します。楽譜を確認しながら指定した小節を繰り返し試聴できます。保存した楽譜は「マイ楽譜 → 端末の楽譜」で編集・削除できます。
- **[AIで取り込む](https://bugu-tunes.yixiaojiu.top/import)** で表示言語に合ったプロンプトをコピーし、AIに曲名と一緒に送ります。数字譜があれば添えてください。回答のJSONだけを貼り付け、試聴して確認します。
- **曲一覧に投稿** するには投稿者アカウントでログインします。メールは任意です。作成画面または端末の楽譜から投稿し、「マイ楽譜 → 投稿履歴」で審査状況を確認できます。改訂版の提出、審査中の投稿の取り消し、公開の取り下げも可能です。改訂版の審査中は元の楽譜が公開されます。
- 公開中の楽譜は `/song?id=xxxxxxxx` で共有できます。曲名を変更してもIDは変わりません。端末にのみ保存した楽譜は、保存したブラウザでしか開けません。
- [アプリのダウンロードページ](https://bugu-tunes.yixiaojiu.top/download)で Android 版の公開状況を確認できます。公開後はここからダウンロードできます。
- 非営利のプロジェクトで公開楽譜を利用する場合は、編曲者名、プロフィールと元の楽譜へのリンクを残してください。[楽譜の利用ガイド](https://bugu-tunes.yixiaojiu.top/usage)に表記例、曲一覧の取得先と同期方法を掲載しています。

## 📝 記号とJSON

| 記号 | 意味 |
| --- | --- |
| `A S D F J K L` | ドレミファソラシ。スペースで拍を区切ります。数字の `1〜7` も使えます。 |
| `-` | 前の音や休符を1拍延ばします。 |
| `0` | 1拍休みます。 |
| `[AS]` | 1拍を均等に分けます。ここではAとSが半拍ずつです。 |
| `A [-S]` | Aを1拍半伸ばし、続けてSを半拍弾きます。 |
| `\|` | 小節線。拍数には含みません。 |

取り込みには `title`、`bpm`、`sheet` が必要です。IDは自動生成されます。`instrument`（`recorder`、`guitar`、`music_tiles`）、`subtitle`、`author`、`author_url`、`notes`、`tags`、`difficulty`（1〜3）は任意です。プロフィールURLを指定するときは `author` を入力し、HTTPまたはHTTPSのリンクを使います。不要な項目は省略してください。未対応の項目や不正な記号があればエラーを表示します。

`sheet` は数字で保存します。従来の英字譜も読み込めます。`music_tiles` では `1'` が高いド、`[71']` はシと高いドを半拍ずつ表します。 `(15)` はドとソを並べて同時に鳴らし、`[(15)(26)]` は各組を半拍ずつ鳴らします。2枚の境目を走り、単音は中央に置きます。任意の `blueprint_codes` は設計図コードを順に並べた文字列配列です。1行に1件入力します。公開後、設計図コードだけの変更はすぐに反映されます。それ以外の修正には審査が必要です。配置図の空きマスは空けたまま矢印に沿って走ってください。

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

[各言語のプロンプト](apps/web/src/features/import/import-prompt.ts) はテスト済みの共通サンプルを使用します。収録曲の形式は [きらきら星](apps/web/src/songs/twinkle-star.ts) と [曲一覧の登録ファイル](apps/web/src/songs/song-list.ts) を参照してください。収録曲には固有のIDと `published_at`、`updated_at` が必要です。プレイヤーの投稿はサイト上で受け付けます。

## 🎹 MIDIから変換する

[MIDI変換ツール](scripts/midi-to-sheet.ts) で小節を確認し、必要な範囲を選びます。2番目の例は第34〜49小節を8分音符単位で変換します。

```bash
node scripts/midi-to-sheet.ts song.mid --min-pitch 60
node scripts/midi-to-sheet.ts song.mid --min-pitch 60 --from 34 --to 49 --grid 2
```

同時に鳴る音から最高音を取り出し、変更が少なくなるように移調して、調整した音の数を表示します。変換後に試聴してから投稿してください。

## 🛠 ローカル開発

Node.js 24とpnpmを使用します。リポジトリのルートで実行してください。

```bash
pnpm install
pnpm dev:web
```

[localhost:3721](http://localhost:3721) を開きます。投稿機能も試す場合は、[設定例](apps/web/.env.example) を参考に `apps/web/.env.local` に `NEXT_PUBLIC_API_BASE_URL=http://localhost:8787` を設定し、Web側を再起動します。別のターミナルで次のコマンドを実行してください。

```bash
pnpm --filter @bugu-tunes/api db:migrate:local
pnpm dev:api
```

テストと本番ビルドもルートで実行します。

```bash
pnpm test
pnpm type-check
pnpm lint
pnpm build
```

| パス | 内容 |
| --- | --- |
| [apps/web/src/app](apps/web/src/app) | Next.jsのページとメタデータ |
| [apps/web/src/features](apps/web/src/features) | 曲一覧、演奏、ガイド、編集、取り込み、インストール、アカウント、審査 |
| [apps/web/src/i18n](apps/web/src/i18n) | i18nextの辞書と言語設定 |
| [apps/web/src/songs](apps/web/src/songs) | 収録されている楽譜 |
| [apps/api](apps/api) | Hono APIと[D1テーブル定義](apps/api/migrations) |
| [packages/shared](packages/shared) | 楽譜の型、解析、バリデーション |

出力先は `apps/web/out/` です。Cloudflare Pagesでは `/api/*` がWorkerで処理され、その他のページやアセットは静的ファイルとして配信されます。

## 📜 免責事項

本サイトは有志による非公式サイトです。『プチプラネット』およびHoYoverseとは関係ありません。楽譜は練習や交流のために簡略化した編曲で、原曲の著作権は各権利者に帰属します。
