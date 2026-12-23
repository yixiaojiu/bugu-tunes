import { sanitizeExportFilename, triggerBlobDownload } from "@/features/sheet/sheet-export";
import { type Board, drawBoard, gutter } from "./tile-art";

export function layoutPages(board: Board) {
  // 相邻图片重复四小格，跨页双砖也能在一张图上看全。
  return (
    (1 + Math.ceil(Math.max(0, board.cols - 36) / 32)) *
    (1 + Math.ceil(Math.max(0, board.rows - 48) / 44))
  );
}

export function saveLayout(
  board: Board,
  page: number,
  title: string,
  details: string,
  materials: string,
  source: string,
) {
  const across = 1 + Math.ceil(Math.max(0, board.cols - 36) / 32);
  const x = Math.min((page % across) * 32, Math.max(0, board.cols - 36));
  const y = Math.max(0, board.rows - 48 - Math.floor(page / across) * 44);
  const cols = Math.min(36, board.cols),
    rows = Math.min(48, board.rows);
  const size = 80;
  const w = Math.max(1100, cols * 40 + 2 * gutter),
    h = rows * 40 + 2 * gutter;
  const paper = document.createElement("canvas");
  paper.width = w;
  paper.height = h + 256;
  const c = paper.getContext("2d")!;
  c.fillStyle = "#fff8ef";
  c.fillRect(0, 0, w, h + 256);
  c.fillStyle = "#483c50";
  c.font = "900 38px sans-serif";
  c.fillText(title, 34, 54, w - 70);
  c.font = "bold 24px sans-serif";
  c.fillText(details, 34, 97, w - 70);
  c.fillText(materials, 34, 136, w - 70);
  c.font = "20px sans-serif";
  c.fillText(source, 34, h + 224, w - 70);
  c.save();
  c.translate(0, 168);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  drawBoard(c, board, size, x * 40 - (w - cols * 40 - 2 * gutter) / 2, y * 40, w, h, null);
  c.restore();
  paper.toBlob((blob) => {
    if (blob) triggerBlobDownload(blob, sanitizeExportFilename(title + "-" + (page + 1), "png"));
  });
}
