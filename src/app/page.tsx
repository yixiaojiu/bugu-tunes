import Link from "next/link";
import { StarIcon } from "@/components/decorations";
import { NOTE_KEYS, parseSheet } from "@/features/sheet/notation";
import { songList } from "@/songs/song-list";

const CARD_TINTS = [
  "bg-[#fff0de]",
  "bg-[#ffe7ef]",
  "bg-[#e6f3ff]",
  "bg-[#e7f7ee]",
  "bg-[#f0eaff]",
  "bg-[#fff6d6]",
];

const STEPS = [
  { title: "试听", text: "先听一遍旋律，键位会跟着亮起来" },
  { title: "跟弹", text: "按对了才往下走，不着急，先记住顺序" },
  { title: "节奏", text: "跟着节拍弹，练熟了就去游戏里演奏" },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <section className="pt-4 pb-8 text-center">
        <div className="mx-auto mb-3 flex w-fit items-center gap-2">
          <StarIcon className="size-9 -rotate-12" filled />
          <h1 className="text-4xl font-black tracking-wide sm:text-5xl">布谷琴谱</h1>
          <StarIcon className="size-7 rotate-12" filled />
        </div>
        <p className="font-bold text-ink/60">星布谷地乐器按键谱 · 没学过乐器也能弹出一首歌</p>

        <div className="mx-auto mt-6 max-w-2xl rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6">
          <div className="flex justify-center gap-1.5 sm:gap-3">
            {NOTE_KEYS.map(({ key, degree, solfege }) => (
              <div key={key} className="flex flex-col items-center gap-1">
                <div className="flex size-10 flex-col items-center justify-center rounded-full bg-white shadow-[0_3px_0_#f0d9c8] sm:size-14">
                  <span className="text-lg leading-none font-black sm:text-2xl">{degree}</span>
                  <span className="text-[9px] font-bold text-ink/50 sm:text-[11px]">{solfege}</span>
                </div>
                <span className="rounded bg-ink px-1 text-[10px] font-black text-white">{key}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm font-semibold text-ink/60">
            游戏里的乐器只有 7 个音，谱子上的字母就是要按的键
          </p>
          <div className="mt-4 grid gap-2 text-left sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <div key={step.title} className="flex gap-2 rounded-2xl bg-cream/80 p-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-peach text-xs font-black text-white">
                  {index + 1}
                </span>
                <div>
                  <div className="font-black">{step.title}</div>
                  <div className="text-xs font-semibold text-ink/55">{step.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-black">曲库</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {songList.map((song, index) => (
            <Link
              key={song.id}
              href={`/song?id=${song.id}`}
              className={`group rounded-[1.75rem] p-4 ring-1 ring-white transition hover:-translate-y-1 hover:shadow-[0_8px_0_rgb(240_217_200/0.8)] ${CARD_TINTS[index % CARD_TINTS.length]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xl font-black">{song.title}</h3>
                  <p className="text-sm font-semibold text-ink/55">{song.subtitle}</p>
                </div>
                <span className="flex shrink-0">
                  {[1, 2, 3].map((star) => (
                    <StarIcon key={star} className="size-4" filled={star <= song.difficulty} />
                  ))}
                </span>
              </div>
              <div className="mt-3 flex gap-1">
                {parseSheet(song.sheet)
                  .notes.slice(0, 8)
                  .map((note, noteIndex) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: 开头几个音的顺序固定
                      key={noteIndex}
                      className="grid size-7 place-items-center rounded-lg bg-white/80 text-xs font-black"
                    >
                      {note.key}
                    </span>
                  ))}
                <span className="grid h-7 place-items-center px-1 text-xs font-black text-ink/40">
                  …
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold">
                {song.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-white/70 px-2 py-0.5 text-ink/65">
                    {tag}
                  </span>
                ))}
                <span className="px-1 py-0.5 text-ink/45">
                  {song.bpm} BPM · 整理：{song.author}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
