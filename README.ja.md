<div align="center">

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語**

<img src="apps/web/public/icons/icon-192.png" alt="ブグメロディ" width="96" height="96" />

# ブグメロディ

**『プチプラネット』のプレイヤーが作る楽譜集。リコーダーやギターを練習したり、音楽タイルでメロディーの道を作ったりできます。**

[曲を探す](https://bugu-tunes.yixiaojiu.top) · [きらきら星を弾く](https://bugu-tunes.yixiaojiu.top/song?id=plgvcyls) · [楽譜を作る](https://bugu-tunes.yixiaojiu.top/create) · [アプリをダウンロード](https://bugu-tunes.yixiaojiu.top/download) · [開発者ドキュメント](https://bugu-tunes.yixiaojiu.top/usage)

💗 愛発電でブグメロディを応援する · <https://ifdian.net/a/yixiaojiu>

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

## 🎵 曲探し・合奏・音楽タイル

- **曲探し**　曲名、編曲者、タグで検索し、楽器、難易度、提供元で絞り込めます。ハートを押しておくと、お気に入りだけを表示できます。Web 版のお気に入り、練習履歴、端末の楽譜はブラウザに保存されます。
- **合奏**　「合奏のみ」で組み合わせ済みの楽譜を探すか、曲一覧から自分で2曲を選びます。同時に試聴しながら音量を個別に調整でき、合奏用のリンクも共有できます。
- **音楽タイル**　配置図を開くと、ユノが道に沿って歩く様子を見ながら試聴できます。自分で操作して音を鳴らすことも、設計図コード付きの楽譜だけを探すこともできます。
- **言語**　日本語、中国語（簡体字・繁体字）、英語に対応し、選んだ言語を記憶します。初回はブラウザの優先言語に中国語が含まれていれば、最初の中国語設定に応じて簡体字または繁体字で表示します。

## 📱 Android 版と Windows 版

[ダウンロードページ](https://bugu-tunes.yixiaojiu.top/download)から Android ARM64 版の APK または Windows x64 版の ZIP を入手できます。初回の読み込み後は、オフラインでもキャッシュした楽譜の閲覧、作譜、試聴ができます。

リコーダーとギターはゲーム内の自動演奏に対応しています。Android 版ではユーザー補助サービスとフローティングボタン、Windows 版ではショートカットキーを使います。音楽タイルは配置の確認や試遊ができます。

**自動演奏はゲームの規約に違反し、アカウントの利用制限や停止につながるおそれがあります。** 試聴、練習、作譜には自動演奏の有効化は不要です。

## ✍️ 作成・取り込み・投稿

- **[楽譜を作る](https://bugu-tunes.yixiaojiu.top/create)** でキーを押すか、記号を直接入力します。楽譜を確認しながら指定した小節を繰り返し試聴できます。保存した楽譜は「マイ楽譜 → 端末の楽譜」で編集・削除できます。
- **[AIで取り込む](https://bugu-tunes.yixiaojiu.top/import)** で表示言語に合ったプロンプトをコピーし、AIに曲名と一緒に送ります。数字譜があれば添えてください。回答のJSONだけを貼り付け、試聴して確認します。
- **曲一覧に投稿** するには投稿者アカウントでログインします。メールは任意です。作成画面または端末の楽譜から投稿し、「マイ楽譜 → 投稿履歴」で審査状況を確認できます。改訂版の提出、審査中の投稿の取り消し、公開の取り下げも可能です。改訂版の審査中は元の楽譜が公開されます。
- 公開中の楽譜は `/song?id=xxxxxxxx` で共有できます。曲名を変更してもIDは変わりません。端末にのみ保存した楽譜は、保存したブラウザでしか開けません。
- 音やリズムの間違い、楽譜の欠落を見つけたら、ログインして公開楽譜のページの旗を押してください。該当する小節を添えると確認しやすくなります。

## 🔗 自分のアプリで楽譜を使う

- **公開楽譜の取得に登録は不要です。** [ID で1曲を取得](https://bugu-tunes.yixiaojiu.top/usage#song)するか、[曲一覧を同期](https://bugu-tunes.yixiaojiu.top/usage#catalogs)できます。非営利のプロジェクトで利用する際は[利用ルール](https://bugu-tunes.yixiaojiu.top/usage#rules)に従い、[編曲者名、プロフィール、元の楽譜へのリンク](https://bugu-tunes.yixiaojiu.top/usage#credit)を残してください。
- **「アプリで開く」に掲載するには**、[連携ガイド](https://bugu-tunes.yixiaojiu.top/usage#integrations)に沿って GitHub の Issue から申請します。Web 版、Android 版、Windows 版の URL をまとめて登録できます。審査後は対応する公開楽譜からアプリを開けます。[リンク](https://bugu-tunes.yixiaojiu.top/usage#protocol)で渡す情報は `from=bugu-tunes` と `song_id` のみです。

## 📝 記譜ルールと JSON

JSON の取り込みには `title`、`bpm`、`sheet` が必要です。新しい楽譜は数字譜で保存します。リコーダーとギターは英字譜も取り込めます。詳しくは[データ形式](https://bugu-tunes.yixiaojiu.top/usage#fields)と[記譜ルール](https://bugu-tunes.yixiaojiu.top/usage#notation)をご覧ください。

音楽タイルの設計図コードは1件ずつ追加します。`blueprint_codes` は入力順の文字列配列です。公開後にコードだけを変更した場合はすぐに反映されます。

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
| [apps/web/src/features](apps/web/src/features) | 曲一覧、演奏、ガイド、編集、取り込み、ダウンロード、アカウント、審査 |
| [apps/web/src/i18n](apps/web/src/i18n) | i18nextの辞書と言語設定 |
| [apps/web/src/songs](apps/web/src/songs) | 収録されている楽譜 |
| [apps/client](apps/client) | Flutter アプリと Android・Windows のネイティブコード |
| [apps/api](apps/api) | Hono APIと[D1テーブル定義](apps/api/migrations) |
| [packages/shared](packages/shared) | 楽譜の型、解析、バリデーション |

出力先は `apps/web/out/` です。Cloudflare Pagesでは `/api/*` がWorkerで処理され、その他のページやアセットは静的ファイルとして配信されます。

## 📜 免責事項

本サイトは有志による非公式サイトです。『プチプラネット』およびHoYoverseとは関係ありません。楽譜は練習や交流のために簡略化した編曲で、原曲の著作権は各権利者に帰属します。
