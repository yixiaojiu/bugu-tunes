import { GUITAR_CHORDS, NOTE_KEYS, normalizeSheetToDigits } from "@bugu-tunes/shared/notation";
import type { Song } from "@/features/sheet/notation";
import type { Language } from "@/i18n";
import { dangoDaikazoku, dangoOpening } from "@/songs/dango-daikazoku";

const { id: _id, published_at: _publishedAt, updated_at: _updatedAt, ...example } = dangoDaikazoku;

/** 三语导入示例只展示《团子大家族》的前八小节。 */
export const PROMPT_EXAMPLE: Omit<Song, "id"> = {
  ...example,
  sheet: normalizeSheetToDigits(dangoOpening),
};

/** 玩家复制给其他 AI 的提示词，让 AI 输出符合导入协议的谱面 JSON。 */
const exampleJson = `\`\`\`json\n${JSON.stringify(PROMPT_EXAMPLE, null, 2)}\n\`\`\``;
export const IMPORT_PROMPTS: Record<Language, string> = {
  "zh-CN": `你是一个擅长扒谱和改编旋律的音乐助手。请把我接下来告诉你的歌曲改编成「布谷小调」的竖笛按键谱，并按下面的协议输出 JSON。

## 乐器限制
游戏里的竖笛只有 7 个音，没有半音，也不能切换八度：
1=do 2=re 3=mi 4=fa 5=sol 6=la 7=ti

改编规则：
1. 只保留主旋律，一个时刻只有一个音，不要和弦和伴奏。
2. 先整段移调，让尽量多的音落在大调的 1–7 上。
3. 超出这一个八度的音，折叠成同名音（高八度、低八度都按同一个键）。
4. 剩下的半音换成相邻的音。
5. 动漫、流行歌曲只截取副歌等最有代表性的一段，8–16 小节为宜。

## 谱面记号
- 用空格分隔记号，每个记号占一拍。
- 1 2 3 4 5 6 7：发一个音，占一拍。
- -：上一个音延长一拍；跟在休止后面时延长休止。
- 0：休止一拍。
- [12]：方括号把一拍平分给括号里的记号。[12] 是两个八分音符，[1234] 是四个十六分音符。方括号里不要有空格。
- 方括号里也能用 - 和 0，例如「3 [-2]」表示附点四分音符 3 接一个八分音符 2。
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
- instrument：适用乐器，支持 "recorder"（竖笛，默认，7 个单音）和 "guitar"（吉他，7 个和弦：1=C 2=Dm 3=Em 4=F 5=G 6=Am 7=G7），可省略。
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
1=do 2=re 3=mi 4=fa 5=sol 6=la 7=ti
Keep the main melody only. Transpose the phrase to fit as many notes as possible into a major scale, fold notes from other octaves into this octave, then replace any remaining accidentals with neighboring notes. For pop or anime music, choose a recognizable passage of about 8–16 bars.

## Notation
- Separate beats with spaces. 1 2 3 4 5 6 7 each play one note for one beat.
- A dash (-) extends the previous note or rest by one beat. A zero (0) is one beat of rest.
- Divide one beat evenly among symbols in brackets, without spaces. [12] gives two eighth notes and [1234] gives four sixteenths. Use - and 0 inside groups too. 3 [-2] plays 3 for a dotted quarter followed by an eighth-note 2.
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
- instrument — "recorder" (default, 7 single notes) or "guitar" (7 chords: 1=C 2=Dm 3=Em 4=F 5=G 6=Am 7=G7)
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
1=ド 2=レ 3=ミ 4=ファ 5=ソ 6=ラ 7=シ
和音や伴奏は省き、主旋律を単音で書いてください。長音階の7音にできるだけ収まるように全体を移調し、範囲外の音は同じ音名に折り返し、残った半音は近くの音に置き換えます。アニメ曲やポップスはサビなど印象的な8〜16小節を選んでください。

## 楽譜の書き方
- スペースで拍を区切ります。1 2 3 4 5 6 7 は1つで1拍です。
- - は前の音または休符を1拍延ばします。0 は1拍の休符です。
- 角括弧の中はスペースを入れずに1拍を均等に分割します。[12] は8分音符2つ、[1234] は16分音符4つです。- と 0 も使えます。3 [-2] は付点4分音符の3と8分音符の2を表します。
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
- instrument は "recorder"（既定・7単音）または "guitar"（7コード：1=C 2=Dm 3=Em 4=F 5=G 6=Am 7=G7）
- tags は特徴を表す文字列1〜3個の配列
- difficulty は1が簡単、2が普通、3が難しい曲（8分音符やシンコペーションが多い曲）

ほかの項目は使わないでください。コードブロックの後で移調先と変更点を簡潔に説明してください。

## 例
${exampleJson}

## 始め方
曲名が未指定なら、まず私に質問してください。私が添えた旋律や数字譜があればそれを優先します。なければ、検索できる場合は楽譜や数字譜を探してください。記憶を頼りに書く場合は、旋律が正確でない可能性があると明記してください。`,
};

const guitarChords = NOTE_KEYS.map(({ degree, key }) => `${degree}=${GUITAR_CHORDS[key]}`).join(
  " ",
);
const guitarExample = `\`\`\`json
{
  "title": "♪",
  "instrument": "guitar",
  "bpm": 100,
  "sheet": "1 - [11] - | 6 - 6 0 | 4 - 2 - | 5 7 1 - |"
}
\`\`\``;

export const GUITAR_PROMPTS: Record<Language, string> = {
  "zh-CN": `请把我接下来指定的歌曲改编成《星布谷地》的吉他扫弦伴奏，方便跟唱。优先参考我提供的和弦谱，保留原曲的换和弦位置和节奏重音。必要时整体移调到 C 大调或 A 小调，再简化无法演奏的和弦。

游戏中每个数字键按一下就会扫响一个完整和弦：
${guitarChords}

用数字写和弦进行，不要逐音抄主旋律，也不要在 sheet 里写和弦名或六线谱。空格分拍，| 分小节，每小节拍数与原曲一致。- 表示这一拍不再扫弦，让余音自然消退，0 表示休止。[11] 表示一拍内扫两次 C 和弦，[57] 表示前半拍扫 G、后半拍扫 G7。

只输出一个合法 JSON 对象。title 填曲名，instrument 固定为 "guitar"，bpm 填 20–400 的整数，sheet 填完整伴奏谱。格式示例：
${guitarExample}`,
  en: `Arrange the song I name for strummed guitar accompaniment in Petit Planet so I can sing along. Use my chord chart if provided. Keep the original chord changes and rhythmic accents. If needed, transpose the whole song to C major or A minor and simplify any unavailable chords.

Each number triggers one full chord with a single strum:
${guitarChords}

Write the chord progression in numbers. Leave out melody notes, chord names and tablature from sheet. Separate beats with spaces and bars with |. Keep the original meter. Use - to let the previous strum decay for a beat and 0 for a rest. [11] strums C twice in one beat. [57] strums G on the first half and G7 on the second.

Return only one valid JSON object. Use the song name for title, "guitar" for instrument, an integer from 20 to 400 for bpm and the full accompaniment for sheet. Example:
${guitarExample}`,
  ja: `これから指定する曲を『星布谷地』のギターで弾き語りできるように、ストローク伴奏に編曲してください。コード譜があればそれを優先し、原曲のコードが変わるタイミングとリズムのアクセントを保ってください。必要に応じて曲全体をハ長調かイ短調に移調し、弾けないコードを簡略化してください。

数字キーを1回押すと、対応するコードが一度に鳴ります。
${guitarChords}

sheet にはコード進行を数字で書き、主旋律やコード名、タブ譜は入れないでください。拍は空白、小節は | で区切り、原曲の拍子を保ちます。- は弾き直さずに1拍分余韻を残し、0 は休符を表します。[11] は1拍で C を2回、[57] は前半に G、後半に G7 を弾きます。

有効な JSON オブジェクトを1つだけ出力してください。title は曲名、instrument は "guitar"、bpm は20〜400の整数、sheet は伴奏譜全体です。形式例：
${guitarExample}`,
};

export const TILE_PROMPTS: Record<Language, string> = {
  "zh-CN":
    '将我提供的歌曲改编成《星布谷地》音乐地砖曲谱。只输出一个合法 JSON 对象，格式见下方。按原曲节奏编排，bpm 为 20–400 的整数。只用 1–7 和 1\'（高音 Do），不要用 8、低音、半音或字母。空格分拍，| 分小节，0 休止，- 延长，方括号均分一拍，例如 [71\'] 是两个半拍。可用 (15) 表示两砖并排同时发声，[(15)(26)] 是两组双音各半拍。圆括号内只写两个音，禁止休止或延音。尽量减少密集分拍，确保能沿路跑奏。instrument 必须为 music_tiles。仅在我提供真实蓝图码时，按原顺序放进 blueprint_codes 字符串数组，不要编造。\n\n```json\n{"title":"♪","instrument":"music_tiles","bpm":144,"sheet":"(15) 3 5 [71\'] | 6 5 (31\') -"}\n```',
  en: 'Arrange my song for Petit Planet music tiles. Return one valid JSON object like the example. Use integer bpm 20–400 and instrument music_tiles. Only use 1–7 and 1\' (high do), no 8, letters, accidentals or lower octaves. Separate beats by spaces and bars by |. 0 rests, - holds, [71\'] divides one beat equally into two notes. Use (15) for two simultaneous tiles and [(15)(26)] for two half-beat pairs. Parentheses contain exactly two pitches, no rests or holds. Avoid dense subdivisions so players can run the path. Include blueprint_codes only as an ordered array of strings I supply. Never invent codes.\n\n```json\n{"title":"♪","instrument":"music_tiles","bpm":144,"sheet":"(15) 3 5 [71\'] | 6 5 (31\') -"}\n```',
  ja: '曲を星布谷地の音楽タイル向けに編曲してください。例と同じ形式の JSON オブジェクトだけを出力。instrument は music_tiles、bpm は20〜400の整数。1〜7 と 1\'（高いド）のみ。8、英字、半音、低音は使わない。拍は空白、小節は | で区切り、0 は休符、- は伸ばし、[71\'] は1拍の2等分。(15) は2枚を並べて同時に鳴らし、[(15)(26)] は半拍ずつの二重音。丸括弧内は音を2つだけ書き、休符や伸ばしは入れない。走って演奏できるよう細かい分割は控えること。実際に指定された設計図コードのみ blueprint_codes に文字列配列で順番に入れ、勝手に作らないこと。\n\n```json\n{"title":"♪","instrument":"music_tiles","bpm":144,"sheet":"(15) 3 5 [71\'] | 6 5 (31\') -"}\n```',
};
