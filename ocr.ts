import { geometry, calibrate } from "./geometry";
import { createWorker, PSM } from "tesseract.js";
export async function scan(file: File, update: (s: string) => void) {
  const base = location.origin + "/ocr";
  const worker = await createWorker("eng", 1, {
    workerPath: base + "/worker.min.js",
    corePath: base + "/tesseract-core-lstm.wasm.js",
    langPath: base,
    logger: (m) => update(m.status + " " + Math.round(m.progress * 100) + "%"),
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const bitmap = await createImageBitmap(file);
    const shape = geometry(bitmap);
    const scale = Math.min(4, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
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
    const words = nums
      .map((w) => ({ ...w, x: w.x / scale, y: w.y / scale }))
      .sort((a, b) => a.x - b.x);
    return { words, fit: calibrate(shape, words) };
  } finally {
    await worker.terminate();
  }
}
