import {
  geometry,
  calibrate,
  tickRows,
  missingRows,
  mergeWords,
  type Word,
} from "./geometry";
import { createWorker, PSM } from "tesseract.js";

const NUMERIC = /^\d+(\.\d+)?$/;
const parseNumber = (text: string) => {
  const s = text.replace(/[\s$,%]/g, "").replace(/\.$/, "");
  return NUMERIC.test(s) ? Number(s) : undefined;
};

type Worker = Awaited<ReturnType<typeof createWorker>>;

// Generic fallback: find tick label lines in the axis strip from pixels alone,
// then read each one as its own tiny image with numeric OCR. Single digits that
// sparse page OCR skips are found this way.
async function readAxis(
  worker: Worker,
  bitmap: ImageBitmap,
  shape: NonNullable<ReturnType<typeof geometry>>,
  words: Word[],
): Promise<Word[]> {
  const { w, h } = shape;
  const full = document.createElement("canvas");
  full.width = w;
  full.height = h;
  const fg = full.getContext("2d", { willReadFrequently: true })!;
  fg.fillStyle = "white";
  fg.fillRect(0, 0, w, h);
  fg.drawImage(bitmap, 0, 0);
  const px = fg.getImageData(0, 0, w, h).data;
  const rows = tickRows(px, w, h, shape);
  if (!missingRows(rows, words, shape).length) return [];
  const bgLum = 0.3 * px[0] + 0.59 * px[1] + 0.11 * px[2];
  const found: Word[] = [];
  await worker.setParameters({
    tessedit_char_whitelist: "0123456789.,%$",
  });
  try {
    for (const r of rows) {
      const bw = r.x1 - r.x0,
        bh = r.y1 - r.y0;
      const pad = Math.max(2, Math.round(bh * 0.3));
      const s = Math.min(8, Math.max(1, 56 / bh));
      const border = 24;
      const c = document.createElement("canvas");
      c.width = Math.ceil((bw + 2 * pad) * s) + 2 * border;
      c.height = Math.ceil((bh + 2 * pad) * s) + 2 * border;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.fillStyle = "white";
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = true;
      g.drawImage(
        full,
        Math.max(0, r.x0 - pad),
        Math.max(0, r.y0 - pad),
        bw + 2 * pad,
        bh + 2 * pad,
        border,
        border,
        (bw + 2 * pad) * s,
        (bh + 2 * pad) * s,
      );
      const img = g.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
        d[i] = d[i + 1] = d[i + 2] = Math.abs(lum - bgLum) > 64 ? 0 : 255;
      }
      g.putImageData(img, 0, 0);
      for (const mode of [PSM.SINGLE_LINE, PSM.SINGLE_WORD, PSM.SINGLE_CHAR]) {
        await worker.setParameters({ tessedit_pageseg_mode: mode });
        const { data } = await worker.recognize(c);
        const n = parseNumber(data.text);
        if (n !== undefined) {
          found.push({
            n,
            x: r.x0,
            y: (r.y0 + r.y1) / 2,
            c: Math.round(data.confidence),
          });
          break;
        }
      }
    }
  } finally {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: "",
    });
  }
  return found;
}

export async function scan(file: File, update: (s: string) => void) {
  const base = location.origin + "/ocr";
  const worker = await createWorker("eng", 1, {
    workerPath: base + "/worker.min.js",
    corePath: base + "/tesseract-core-lstm.wasm.js",
    langPath: base,
    logger: (m) => update(m.status + " " + Math.round(m.progress * 100) + "%"),
  });
  let bitmap: ImageBitmap | undefined;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    bitmap = await createImageBitmap(file);
    const shape = geometry(bitmap);
    const scale = Math.min(4, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const rgb = pixels.data;
    for (let i = 0; i < rgb.length; i += 4) {
      const lum = 0.3 * rgb[i] + 0.59 * rgb[i + 1] + 0.11 * rgb[i + 2];
      rgb[i] =
        rgb[i + 1] =
        rgb[i + 2] =
          (shape?.dark ? lum > 150 : lum < 165) ? 0 : 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const nums =
      data.blocks
        ?.flatMap((b) =>
          b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)),
        )
        .flatMap((w) => {
          const s = w.text.replace(/[$,%]/g, "");
          return /^\d+(\.\d+)?$/.test(s)
            ? [
                {
                  n: Number(s),
                  x: w.bbox.x0,
                  y: (w.bbox.y0 + w.bbox.y1) / 2,
                  c: Math.round(w.confidence),
                },
              ]
            : [];
        }) || [];
    let words: Word[] = nums
      .map((w) => ({ ...w, x: w.x / scale, y: w.y / scale }))
      .sort((a, b) => a.x - b.x);
    const firstPass = words.slice();
    if (shape) {
      update("Reading axis labels");
      try {
        words = mergeWords(
          words,
          await readAxis(worker, bitmap, shape, words),
          shape,
        );
      } catch {
        // The fallback is best effort; keep the first pass result.
      }
    }
    const lines =
      data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)) ?? [];
    const title =
      lines
        .find(
          (l) =>
            l.bbox.y0 < canvas.height * 0.32 &&
            /[a-z]{2}/i.test(l.text) &&
            /%|double/i.test(l.text),
        )
        ?.text.trim() || "";
    const years = words
      .filter(
        (w) =>
          w.n >= 1000 &&
          w.n <= 9999 &&
          Number.isInteger(w.n) &&
          w.y > (shape?.foot ?? (canvas.height / scale) * 0.72),
      )
      .map((w) => w.n);
    return {
      words,
      firstPass,
      fit: calibrate(shape, words),
      shape,
      title,
      years,
    };
  } finally {
    bitmap?.close();
    await worker.terminate();
  }
}
