export async function downloadAudit(
  name: string,
  rows: string[],
  element: SVGSVGElement | null,
) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.07, 0.28, 0.23);
  const clean = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/→/g, "->")
      .replace(/−/g, "-")
      .replace(/[^\x20-\x7e]/g, " ");
  let y = 798;
  function line(s: string, size = 11, heavy = false) {
    const font = heavy ? bold : body;
    let words = clean(s);
    while (words.length) {
      let end = words.length;
      while (end > 1 && font.widthOfTextAtSize(words.slice(0, end), size) > 505)
        end--;
      if (end < words.length && words.lastIndexOf(" ", end) > end * 0.65)
        end = words.lastIndexOf(" ", end);
      page.drawText(words.slice(0, end), {
        font,
        size,
        x: 44,
        y,
        color: green,
      });
      words = words.slice(end).trim();
      y -= size + 5;
    }
    y -= 4;
  }
  line("BlindScale   /   " + name, 22, true);
  line("Chart inspection  |  " + new Date().toISOString().slice(0, 10));
  if (element) {
    const svg = element.cloneNode(true) as SVGSVGElement;
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = Math.round(
      (1400 * svg.viewBox.baseVal.height) / svg.viewBox.baseVal.width,
    );
    svg.setAttribute("width", String(c.width));
    svg.setAttribute("height", String(c.height));
    const img = new Image();
    img.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const png = await doc.embedPng(c.toDataURL());
    const height = Math.min(220, (c.height * 500) / c.width);
    y -= height;
    page.drawImage(png, {
      x: 44,
      y,
      width: (height * c.width) / c.height,
      height,
    });
    y -= 25;
  }
  for (const s of rows) line(s);
  line(
    "Review the source labels. These checks cannot establish intent.",
    10,
    true,
  );
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "BlindScale-" + name.replaceAll(" ", "-") + ".pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
