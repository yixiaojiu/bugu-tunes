import { sanitizeExportFilename, triggerBlobDownload } from "@/features/sheet/sheet-export";
import { type Board, drawBoard, gutter } from "./tile-art";

export function saveLayout(
  board: Board,
  title: string,
  details: string,
  materials: string,
  source: string,
) {
  // 每块砖优先用 80px。长路线按整图比例分配画布，只缩放地砖区，保留标题和署名。
  const maxPixels = 16_000_000;
  const maxEdge = 16_384;
  const ratio = (board.cols * 40 + 2 * gutter) / (board.rows * 40 + 2 * gutter + 256);
  const maxWidth = Math.max(1100, Math.min(maxEdge, Math.floor(Math.sqrt(maxPixels * ratio))));
  const maxHeight = Math.min(maxEdge, Math.floor(maxPixels / maxWidth));
  const cell = Math.min(
    40,
    (maxWidth - 2 * gutter) / board.cols,
    (maxHeight - 256 - 2 * gutter) / board.rows,
  );
  const w = Math.max(1100, Math.ceil(board.cols * cell) + 2 * gutter);
  const h = Math.ceil(board.rows * cell) + 2 * gutter;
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
  drawBoard(c, board, cell * 2, -(w - board.cols * cell - 2 * gutter) / 2, 0, w, h, null);
  c.restore();
  paper.toBlob((blob) => {
    if (blob) triggerBlobDownload(blob, sanitizeExportFilename(title, "png"));
  });
}
