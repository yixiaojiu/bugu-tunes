import Link from "next/link";
import { StarIcon } from "@/components/decorations";
import { ImportedSongList } from "@/features/import/imported-song-list";
import { InstallButton } from "@/features/install/install-button";
import { NOTE_KEYS } from "@/features/sheet/notation";
import { SongCard } from "@/features/sheet/song-card";
import { songList } from "@/songs/song-list";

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
        <InstallButton />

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
          <Link
            href="/import"
            className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-[#ffe7ef] p-3 transition hover:bg-[#ffdce8] sm:flex-row sm:justify-between sm:pl-4 sm:text-left"
          >
            <div>
              <div className="font-black">想弹的歌曲库里没有？</div>
              <div className="text-xs font-semibold text-ink/55">
                复制提示词发给 AI，让它把任意歌改编成按键谱，导入就能试听和练习
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-peach px-5 py-2 font-black text-white shadow-[0_4px_0_#e07f4a]">
              导入谱面 →
            </span>
          </Link>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-black">曲库</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {songList.map((song, index) => (
            <SongCard key={song.id} song={song} index={index} />
          ))}
          <Link
            href="/import"
            className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-[1.75rem] border-2 border-dashed border-peach/50 bg-white/40 p-4 text-center transition hover:-translate-y-1 hover:bg-white/70"
          >
            <span className="grid size-10 place-items-center rounded-full bg-peach text-2xl font-black text-white">
              +
            </span>
            <span className="mt-1 text-lg font-black">导入谱面</span>
            <span className="text-sm font-semibold text-ink/55">用 AI 把任意歌改编成按键谱</span>
          </Link>
        </div>
      </section>
      <ImportedSongList />
    </main>
  );
}
