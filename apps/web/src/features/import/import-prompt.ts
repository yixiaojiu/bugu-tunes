import type { Song } from "@/features/sheet/notation";
import type { Language } from "@/i18n";
import { dangoDaikazoku, dangoOpening } from "@/songs/dango-daikazoku";

const { id: _id, published_at: _publishedAt, updated_at: _updatedAt, ...example } = dangoDaikazoku;

/** 三语导入示例只展示《团子大家族》的前八小节。 */
export const PROMPT_EXAMPLE: Omit<Song, "id"> = {
  ...example,
  sheet: dangoOpening,
};

/** 玩家复制给其他 AI 的提示词，让 AI 输出符合导入协议的谱面 JSON。 */
const exampleJson = `\`\`\`json\n${JSON.stringify(PROMPT_EXAMPLE, null, 2)}\n\`\`\``;
export const IMPORT_PROMPTS: Record<Language, string> = {
  "zh-CN": `你是一个擅长扒谱和改编旋律的音乐助手。请把我接下来告诉你的歌曲改编成「布谷小调」的竖笛按键谱，并按下面的协议输出 JSON。

## 乐器限制
游戏里的竖笛只有 7 个音，没有半音，也不能切换八度：
A=do(1) S=re(2) D=mi(3) F=fa(4) J=sol(5) K=la(6) L=ti(7)

改编规则：
1. 只保留主旋律，一个时刻只有一个音，不要和弦和伴奏。
2. 先整段移调，让尽量多的音落在大调的 1–7 上。
3. 超出这一个八度的音，折叠成同名音（高八度、低八度都按同一个键）。
4. 剩下的半音换成相邻的音。
5. 动漫、流行歌曲只截取副歌等最有代表性的一段，8–16 小节为宜。

## 谱面记号
- 用空格分隔记号，每个记号占一拍。
- A S D F J K L：发一个音，占一拍。
- -：上一个音延长一拍；跟在休止后面时延长休止。
- 0：休止一拍。
- [AS]：方括号把一拍平分给括号里的记号。[AS] 是两个八分音符，[ASDF] 是四个十六分音符。方括号里不要有空格。
- 方括号里也能用 - 和 0，例如「D [-S]」表示附点四分音符 D 接一个八分音符 S。
- |：小节线。每小节的拍数要和原曲拍号一致（4/4 拍每小节 4 个记号，3/4 拍每小节 3 个）。

## JSON 字段
必填：
- title：中文曲名。
- bpm：正整数，按原曲速度。
- sheet：谱面字符串，每 4 小节换一行（用 \\n 换行），每行末尾也写 |。

可选（不确定就直接省略这个字段，不要编造）：
- subtitle：原名或出处，例如「きらきら星 · 法国民谣」「《某动画》片头曲」。
- author：我提供的昵称；我没提供就省略。
- author_url：我提供的个人主页链接（如 GitHub、B 站主页，需为 http:// 或 https:// 开头，仅在填了 author 时填写）；我没提供就省略。
- notes：可选的改编说明或演奏提醒（例如参考来源、移调说明）；不需要就省略。
- instrument：适用乐器，支持 "recorder"（竖笛，默认，7 个单音）和 "guitar"（吉他，7 个和弦：A=C S=Dm D=Em F=F J=G K=Am L=G7），可省略。
- tags：1–3 个标签，例如「童谣」「动漫」「入门」。
- difficulty：难度，1 简单 / 2 中等 / 3 较难（八分音符、切分多时选 3）。

除了上面这些字段，不要加 id 或其他字段，JSON 里不要写注释。
先输出一个 json 代码块，然后用一两句话说明移调到了什么调、改动了哪几个音。

## 示例
${exampleJson}

## 怎么开始
我会在这段提示词后面告诉你歌名，可能会附上旋律（简谱、数字谱或音名）：
- 我附了旋律：以它为准进行改编。
- 没附旋律：如果你能联网搜索，先搜这首歌的简谱或数字谱再改编；不能联网就凭记忆写，并在最后的说明里提醒我"旋律凭记忆写成，可能不准"。
- 我提到了自己的昵称或主页链接就填进 author / author_url，否则省略。
- 如果我还没说歌名，先问我想弹哪首歌，不要自己挑。
`,
  en: `You are a music arranger. Turn the song I name into a recorder score for Bugu Tunes in Petit Planet.

## Instrument
The recorder plays one note at a time. There are no accidentals or octave changes.
A=do(1) S=re(2) D=mi(3) F=fa(4) J=sol(5) K=la(6) L=ti(7)
Keep the main melody only. Transpose the phrase to fit as many notes as possible into a major scale, fold notes from other octaves into this octave, then replace any remaining accidentals with neighboring notes. For pop or anime music, choose a recognizable passage of about 8–16 bars.

## Notation
- Separate beats with spaces. A S D F J K L each play one note for one beat.
- A dash (-) extends the previous note or rest by one beat. A zero (0) is one beat of rest.
- Divide one beat evenly among symbols in brackets, without spaces. [AS] gives two eighth notes and [ASDF] gives four sixteenths. Use - and 0 inside groups too. D [-S] plays D for a dotted quarter followed by an eighth-note S.
- Separate bars with |. Match the original meter, with four beats per bar in 4/4 and three in 3/4.

## Output
Return one JSON object inside a json code block, with no comments or id. Include these required fields.
- title — song title
- bpm — positive integer at the original tempo
- sheet — notation string, four bars per line, using \\n for line breaks and ending each line with |

Optional fields, only when known
- subtitle — original title or source
- author and author_url — only the nickname and http:// or https:// profile I provide. Omit author_url without author.
- notes — arrangement or performance tips
- instrument — "recorder" (default, 7 single notes) or "guitar" (7 chords: A=C S=Dm D=Em F=F J=G K=Am L=G7)
- tags — one to three descriptive strings
- difficulty — 1 easy, 2 medium, 3 hard (frequent eighth notes or syncopation)

Use no other fields. After the code block, briefly explain the key and any changes.

## Example
${exampleJson}

## Getting started
Ask which song I want if I haven’t named one. Prefer any melody or notation I supply. Otherwise look up sheet music or numbered notation if possible. If you work from memory, say that the melody may be inaccurate.`,
  ja: `あなたは耳コピと編曲が得意な音楽アシスタントです。指定した曲を『プチプラネット』のリコーダーで演奏できるブグメロディ用のJSONにしてください。

## 楽器の制約
音は次の7つだけで、半音やオクターブの切り替えはありません。
A=ド(1) S=レ(2) D=ミ(3) F=ファ(4) J=ソ(5) K=ラ(6) L=シ(7)
和音や伴奏は省き、主旋律を単音で書いてください。長音階の7音にできるだけ収まるように全体を移調し、範囲外の音は同じ音名に折り返し、残った半音は近くの音に置き換えます。アニメ曲やポップスはサビなど印象的な8〜16小節を選んでください。

## 楽譜の書き方
- スペースで拍を区切ります。A S D F J K L は1つで1拍です。
- - は前の音または休符を1拍延ばします。0 は1拍の休符です。
- 角括弧の中はスペースを入れずに1拍を均等に分割します。[AS] は8分音符2つ、[ASDF] は16分音符4つです。- と 0 も使えます。D [-S] は付点4分音符のDと8分音符のSを表します。
- | で小節を区切ります。原曲の拍子に合わせて、4/4なら4拍、3/4なら3拍ずつ書いてください。

## JSONの形式
コメントやidを入れず、jsonコードブロックでオブジェクトを1つ出力します。
必須項目
- title は曲名
- bpm は原曲のテンポを表す正の整数
- sheet は楽譜の文字列。4小節ごとに \\n で改行し、各行末に | を付けます。

任意項目（不明なものは省略し、推測で埋めないでください）
- subtitle は原題や出典
- author は私が伝えたニックネーム、author_url は私が伝えた http:// または https:// のプロフィールURLです。author がないときは author_url も省略します。
- notes は編曲メモや演奏のヒント
- instrument は "recorder"（既定・7単音）または "guitar"（7コード：A=C S=Dm D=Em F=F J=G K=Am L=G7）
- tags は特徴を表す文字列1〜3個の配列
- difficulty は1が簡単、2が普通、3が難しい曲（8分音符やシンコペーションが多い曲）

ほかの項目は使わないでください。コードブロックの後で移調先と変更点を簡潔に説明してください。

## 例
${exampleJson}

## 始め方
曲名が未指定なら、まず私に質問してください。私が添えた旋律や数字譜があればそれを優先します。なければ、検索できる場合は楽譜や数字譜を探してください。記憶を頼りに書く場合は、旋律が正確でない可能性があると明記してください。`,
};
