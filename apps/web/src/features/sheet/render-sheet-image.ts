import {
  DEFAULT_INSTRUMENT,
  getInstrumentKeySpec,
  type InstrumentId,
  type KeyLabel,
  type ParsedSheet,
  type SheetBar,
  type Song,
} from "@/features/sheet/notation";

const CANVAS_WIDTH = 960;
const SCALE = 2;
const PADDING_X = 44;
const PADDING_TOP = 44;
const PADDING_BOTTOM = 36;
const CONTENT_WIDTH = CANVAS_WIDTH - PADDING_X * 2;
const COL_GAP = 16;
const HALF_COL_WIDTH = (CONTENT_WIDTH - COL_GAP) / 2;
const MAX_BEATS_PER_ROW = 8;
const STEP_HEIGHT = 56;
const BEAT_ROW_GAP = 8;
const BAR_PAD_X = 12;
const BAR_PAD_TOP = 26;
const BAR_PAD_BOTTOM = 12;
const BAR_ROW_GAP = 14;
const FONT_FAMILY =
  '"Nunito", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif';

interface LayoutBar {
  barIndex: number;
  bar: SheetBar;
  x: number;
  y: number;
  width: number;
  height: number;
  beatRows: SheetBar[];
}

function splitBarRows(bar: SheetBar): SheetBar[] {
  if (bar.length <= MAX_BEATS_PER_ROW) {
    return [bar];
  }
  const rows: SheetBar[] = [];
  for (let i = 0; i < bar.length; i += MAX_BEATS_PER_ROW) {
    rows.push(bar.slice(i, i + MAX_BEATS_PER_ROW));
  }
  return rows;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const char of Array.from(paragraph)) {
      const candidate = current + char;
      if (current !== "" && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = char;
      } else {
        current = candidate;
      }
    }
    if (current !== "" || lines.length === 0) {
      lines.push(current);
    }
  }
  return lines;
}

export interface SheetImageLabels {
  metaLine: string;
  keyModeTag: string;
  notesPrefix: string;
  footerBrand: string;
  sourceUrl?: string;
}

/**
 * 纯前端 Canvas 2D 渲染高清（2x）奶油风谱面长图，返回 PNG Blob。
 */
export async function renderSheetToPngBlob(
  song: Pick<Song, "title" | "subtitle" | "difficulty" | "notes" | "instrument">,
  sheet: ParsedSheet,
  keyLabel: KeyLabel,
  labels: SheetImageLabels,
): Promise<Blob> {
  const instrument: InstrumentId = song.instrument ?? DEFAULT_INSTRUMENT;
  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (measureCtx === null) {
    throw new Error("Canvas 2D is unavailable");
  }

  // 1. 预先计算头部文字排版与高度
  let cursorY = PADDING_TOP;
  measureCtx.font = `900 34px ${FONT_FAMILY}`;
  const titleLines = wrapTextLines(measureCtx, song.title, CONTENT_WIDTH - 120);
  const titleBlockTop = cursorY;
  cursorY += titleLines.length * 44;

  let subtitleLines: string[] = [];
  if (song.subtitle) {
    cursorY += 4;
    measureCtx.font = `600 16px ${FONT_FAMILY}`;
    subtitleLines = wrapTextLines(measureCtx, song.subtitle, CONTENT_WIDTH);
    cursorY += subtitleLines.length * 24;
  }

  cursorY += 12;
  const metaY = cursorY;
  cursorY += 26;

  let notesLines: string[] = [];
  let notesBoxTop = 0;
  let notesBoxHeight = 0;
  if (song.notes) {
    cursorY += 10;
    measureCtx.font = `600 14px ${FONT_FAMILY}`;
    notesLines = wrapTextLines(
      measureCtx,
      `${labels.notesPrefix}${song.notes}`,
      CONTENT_WIDTH - 32,
    );
    notesBoxTop = cursorY;
    notesBoxHeight = notesLines.length * 21 + 20;
    cursorY += notesBoxHeight;
  }

  cursorY += 24;

  // 2. 计算所有小节卡片布局（与网页 SheetView 一致：默认双列，>6 拍自动跨整行）
  const layoutBars: LayoutBar[] = [];
  let rowIndex = 0;
  let col = 0;
  let rowTop = cursorY;
  let rowMaxHeight = 0;

  for (let barIndex = 0; barIndex < sheet.bars.length; barIndex += 1) {
    const bar = sheet.bars[barIndex];
    const fullSpan = bar.length > 6;
    const beatRows = splitBarRows(bar);
    const height =
      BAR_PAD_TOP +
      beatRows.length * STEP_HEIGHT +
      Math.max(0, beatRows.length - 1) * BEAT_ROW_GAP +
      BAR_PAD_BOTTOM;

    if (fullSpan && col !== 0) {
      rowTop += rowMaxHeight + BAR_ROW_GAP;
      col = 0;
      rowMaxHeight = 0;
      rowIndex += 1;
    }

    const x = fullSpan ? PADDING_X : PADDING_X + col * (HALF_COL_WIDTH + COL_GAP);
    const width = fullSpan ? CONTENT_WIDTH : HALF_COL_WIDTH;
    layoutBars.push({ barIndex, bar, x, y: rowTop, width, height, beatRows });
    rowMaxHeight = Math.max(rowMaxHeight, height);

    if (fullSpan || col === 1) {
      rowTop += rowMaxHeight + BAR_ROW_GAP;
      col = 0;
      rowMaxHeight = 0;
      rowIndex += 1;
    } else {
      col = 1;
    }
  }
  if (col !== 0) {
    rowTop += rowMaxHeight + BAR_ROW_GAP;
  }
  void rowIndex;

  const footerTop = rowTop + 14;
  const totalHeight = footerTop + 26 + PADDING_BOTTOM;

  // 3. 创建实际 2x 高清画布并绘制
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH * SCALE;
  canvas.height = Math.ceil(totalHeight * SCALE);
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("Canvas 2D is unavailable");
  }
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";

  // 柔和奶油桃紫渐变背景
  const bg = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, totalHeight);
  bg.addColorStop(0, "#fff0e5");
  bg.addColorStop(0.5, "#ffeaf2");
  bg.addColorStop(1, "#efeaff");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight);

  // 右上角标注模式胶囊（ASD / 123）
  ctx.font = `800 13px ${FONT_FAMILY}`;
  const modePillWidth = ctx.measureText(labels.keyModeTag).width + 24;
  const modePillX = PADDING_X + CONTENT_WIDTH - modePillWidth;
  drawRoundedRect(ctx, modePillX, titleBlockTop + 6, modePillWidth, 28, 14);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fill();
  ctx.fillStyle = "#563d5c";
  ctx.textAlign = "center";
  ctx.fillText(labels.keyModeTag, modePillX + modePillWidth / 2, titleBlockTop + 20);

  // 曲名
  ctx.textAlign = "left";
  ctx.fillStyle = "#4a3752";
  ctx.font = `900 34px ${FONT_FAMILY}`;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, PADDING_X, titleBlockTop + 22 + idx * 44);
  });

  // 副标题
  if (subtitleLines.length > 0) {
    const subTop = titleBlockTop + titleLines.length * 44 + 4;
    ctx.fillStyle = "rgba(74,55,82,0.62)";
    ctx.font = `600 16px ${FONT_FAMILY}`;
    subtitleLines.forEach((line, idx) => {
      ctx.fillText(line, PADDING_X, subTop + 12 + idx * 24);
    });
  }

  // 元信息（星级 + BPM / 小节 / 音数 / 作者）
  let metaCursorX = PADDING_X;
  if (song.difficulty !== undefined) {
    ctx.font = `800 15px ${FONT_FAMILY}`;
    const starsText = "★".repeat(song.difficulty) + "☆".repeat(3 - song.difficulty);
    ctx.fillStyle = "#f2a93b";
    ctx.fillText(starsText, metaCursorX, metaY + 12);
    metaCursorX += ctx.measureText(starsText).width + 12;
  }
  ctx.fillStyle = "rgba(74,55,82,0.65)";
  ctx.font = `700 14px ${FONT_FAMILY}`;
  ctx.fillText(labels.metaLine, metaCursorX, metaY + 12);

  // 演奏说明框
  if (notesLines.length > 0) {
    drawRoundedRect(ctx, PADDING_X, notesBoxTop, CONTENT_WIDTH, notesBoxHeight, 16);
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "rgba(74,55,82,0.72)";
    ctx.font = `600 14px ${FONT_FAMILY}`;
    notesLines.forEach((line, idx) => {
      ctx.fillText(line, PADDING_X + 16, notesBoxTop + 20 + idx * 21);
    });
  }

  // 4. 逐小节绘制音符卡片
  for (const item of layoutBars) {
    drawRoundedRect(ctx, item.x, item.y, item.width, item.height, 18);
    ctx.fillStyle = "rgba(255,255,255,0.74)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 小节号
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(74,55,82,0.42)";
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.fillText(String(item.barIndex + 1), item.x + BAR_PAD_X + 2, item.y + 14);

    const innerWidth = item.width - BAR_PAD_X * 2;
    const beatGap = 7;

    item.beatRows.forEach((rowBeats, rIdx) => {
      const rowY = item.y + BAR_PAD_TOP + rIdx * (STEP_HEIGHT + BEAT_ROW_GAP);
      const beatCount = rowBeats.length;
      const beatWidth = (innerWidth - beatGap * (beatCount - 1)) / beatCount;

      rowBeats.forEach((beat, bIdx) => {
        const beatX = item.x + BAR_PAD_X + bIdx * (beatWidth + beatGap);
        const stepGap = beat.length > 1 ? 3 : 0;
        const stepWidth = (beatWidth - stepGap * (beat.length - 1)) / beat.length;

        beat.forEach((step, sIdx) => {
          const sx = beatX + sIdx * (stepWidth + stepGap);
          drawRoundedRect(ctx, sx, rowY, stepWidth, STEP_HEIGHT, 12);
          ctx.fillStyle = "#fff8ee";
          ctx.fill();

          const cx = sx + stepWidth / 2;
          const cy = rowY + STEP_HEIGHT / 2;

          if (step.symbol === "-") {
            const barW = Math.max(10, Math.min(34, stepWidth * 0.52));
            drawRoundedRect(ctx, cx - barW / 2, cy - 3, barW, 6, 3);
            ctx.fillStyle = "rgba(74,55,82,0.28)";
            ctx.fill();
          } else if (step.symbol === "0") {
            ctx.beginPath();
            ctx.arc(cx, cy, 5, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(74,55,82,0.32)";
            ctx.lineWidth = 2;
            ctx.stroke();
          } else if (instrument === "music_tiles" && step.noteIndex !== null) {
            ctx.textAlign = "center";
            ctx.fillStyle = "#4a3752";
            const pair = step.secondNoteIndex !== undefined;
            ctx.font = `900 ${pair ? 17 : 20}px ${FONT_FAMILY}`;
            for (const [j, index] of [step.noteIndex, step.secondNoteIndex].entries()) {
              if (index === undefined) continue;
              const note = sheet.notes[index];
              ctx.fillText(
                note.octave === 1 ? "1̇" : String(note.degree),
                cx,
                pair ? cy + (j ? 11 : -11) : cy,
              );
            }
          } else {
            const spec = getInstrumentKeySpec(instrument, step.symbol);
            const primary = keyLabel === "keyboard" ? spec.key : spec.mobileLabel;
            const secondary = keyLabel === "keyboard" ? spec.keyboardSubLabel : spec.mobileSubLabel;
            const primarySize =
              primary.length > 1 ? (stepWidth < 40 ? 13 : 17) : stepWidth < 34 ? 15 : 20;

            ctx.textAlign = "center";
            ctx.fillStyle = "#4a3752";
            ctx.font = `900 ${primarySize}px ${FONT_FAMILY}`;
            ctx.fillText(primary, cx, secondary === null ? cy : cy - 7);

            if (secondary !== null) {
              ctx.fillStyle = "rgba(74,55,82,0.48)";
              ctx.font = `700 11px ${FONT_FAMILY}`;
              ctx.fillText(secondary, cx, cy + 14);
            }
          }
        });
      });
    });
  }

  // 5. 底部轻量水印
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(74,55,82,0.68)";
  ctx.font = `700 14px ${FONT_FAMILY}`;
  const footer = labels.sourceUrl
    ? `${labels.footerBrand} · ${labels.sourceUrl}`
    : labels.footerBrand;
  ctx.fillText(footer, CANVAS_WIDTH / 2, footerTop + 12);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("Failed to encode PNG"));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}
