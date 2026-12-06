const BUNTING_COLORS = ["#ff8fb1", "#ffd25e", "#7cc2ff", "#7fd6a4", "#ff9f68", "#b9a6f2"];

/** 页面顶部的彩旗串。 */
export function Bunting() {
  return (
    <div className="pointer-events-none relative h-10 w-full overflow-hidden" aria-hidden>
      <div className="absolute inset-x-0 top-2 h-px bg-[#c9a48f]" />
      <div className="absolute inset-x-0 top-2 flex justify-between px-2">
        {Array.from({ length: 24 }, (_, index) => (
          <svg
            // biome-ignore lint/suspicious/noArrayIndexKey: 固定数量的装饰彩旗
            key={index}
            aria-hidden
            width="18"
            height="22"
            viewBox="0 0 18 22"
            className={index % 2 === 0 ? "rotate-3" : "-rotate-3"}
          >
            <path
              d="M1 0 H17 L9 20 Z"
              fill={BUNTING_COLORS[index % BUNTING_COLORS.length]}
              stroke="#fff"
              strokeOpacity="0.6"
              strokeLinejoin="round"
            />
          </svg>
        ))}
      </div>
    </div>
  );
}

/** 圆角五角星，用于标题和难度。 */
export function StarIcon({ className, filled }: { className: string; filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"
        fill={filled ? "#ffd25e" : "#f3e3d6"}
        stroke={filled ? "#f2a93b" : "#e6cfbd"}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const SPARKLES = [
  { left: "6%", top: "18%", size: 14, delay: "0s" },
  { left: "88%", top: "12%", size: 18, delay: "0.8s" },
  { left: "72%", top: "38%", size: 10, delay: "1.6s" },
  { left: "14%", top: "62%", size: 12, delay: "0.4s" },
  { left: "93%", top: "70%", size: 14, delay: "2.1s" },
  { left: "40%", top: "8%", size: 10, delay: "1.2s" },
];

/** 背景里缓慢闪烁的小星光。 */
export function Sparkles() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
      {SPARKLES.map((sparkle) => (
        <svg
          key={`${sparkle.left}-${sparkle.top}`}
          aria-hidden
          viewBox="0 0 20 20"
          width={sparkle.size}
          height={sparkle.size}
          className="absolute animate-twinkle"
          style={{ left: sparkle.left, top: sparkle.top, animationDelay: sparkle.delay }}
        >
          <path
            d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z"
            fill="#fff"
          />
        </svg>
      ))}
    </div>
  );
}
