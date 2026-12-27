import React, { useRef, useState } from "react";
import { detectPie } from "./pie";
import { compareSlices } from "./audit";
import { Pdf } from "./Investigation";
import { Upload, RotateCcw } from "lucide-react";
const demo = [
  { color: "#e75932", percent: 50 },
  { color: "#116353", percent: 30 },
  { color: "#eeb449", percent: 20 },
];
export default function PieLab() {
  const [slices, draw] = useState(demo),
    [inputs, update] = useState(["30", "40", "30"]),
    [preview, set] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const picker = useRef<HTMLInputElement>(null),
    graphic = useRef<SVGSVGElement>(null);
  const numbers = inputs.map(Number),
    diff = inputs.every((s) => s.trim() !== "")
      ? compareSlices(
          slices.map((v) => v.percent),
          numbers,
        )
      : null;
  const largest = diff ? Math.max(...diff.map(Math.abs)) : 0;
  async function read(f: File) {
    if (!f) return;
    wait(true);
    warn("");
    try {
      if (
        f.size > 12000000 ||
        !["image/png", "image/jpeg", "image/webp"].includes(f.type)
      )
        throw Error();
      const img = await createImageBitmap(f);
      const c = document.createElement("canvas"),
        scale = Math.min(1, 1200 / Math.max(img.width, img.height));
      c.width = img.width * scale;
      c.height = img.height * scale;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      img.close();
      const detected = detectPie(
        g.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
      );
      if (!detected) throw Error();
      draw(detected.slices);
      update(detected.slices.map(() => ""));
      set(c.toDataURL());
    } catch {
      warn(
        "Could not isolate a pie. Crop to one flat circle on white, with no text inside. Use a PNG, JPG or WebP under 12 MB. The previous comparison is still shown.",
      );
    } finally {
      wait(false);
    }
  }
  const rows = slices.map(
    (s, i) =>
      s.color +
      "   |   measured " +
      s.percent.toFixed(2) +
      "%   |   label " +
      inputs[i] +
      "%   |   gap " +
      diff?.[i].toFixed(2) +
      " pp",
  );
  return (
    <section className="case">
      <div className="intro case-head">
        <div>
          <small>
            PIE INSPECTOR ·{" "}
            {preview ? "IMAGE MEASUREMENT" : "ILLUSTRATIVE CASE"}
          </small>
          <h1>
            Do the slices <em>add up?</em>
          </h1>
          <p>
            Compare the area of each colored slice with the percentage on its
            label.
          </p>
        </div>
        <input
          hidden
          type="file"
          ref={picker}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            read(e.target.files![0]);
            e.target.value = "";
          }}
        />
        <button
          disabled={busy}
          className="solid"
          onClick={() => picker.current?.click()}
        >
          <Upload size={18} />
          Upload a pie chart
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="workbench">
        <article className="paper">
          <div className="case-line">
            <h2>Area vs. label</h2>
            <button
              disabled={busy}
              onClick={() => {
                set("");
                warn("");
                draw(demo);
                update(["30", "40", "30"]);
              }}
            >
              <RotateCcw size={14} />
              Try example
            </button>
          </div>
          <svg
            viewBox="0 0 620 305"
            ref={graphic}
            fontFamily="Arial"
            aria-label="Measured and reconstructed pie charts"
            role="img"
          >
            {[0, 1].map((side) => (
              <g
                key={side}
                transform={"translate(" + (155 + side * 310) + " 146)"}
              >
                <circle r="105" fill="#e9ece6" />
                {(!side || diff) &&
                  slices.map((s, i) => {
                    const values = side
                      ? numbers
                      : slices.map((t) => t.percent);
                    const angle = values.slice(0, i).reduce((a, b) => a + b, 0);
                    const pt = (n: number) =>
                      [
                        105 * Math.sin((n * Math.PI) / 50),
                        -105 * Math.cos((n * Math.PI) / 50),
                      ].join(" ");
                    if (values[i] === 100)
                      return <circle key={i} r="105" fill={s.color} />;
                    return (
                      <path
                        key={i}
                        d={
                          "M0 0 L" +
                          pt(angle) +
                          " A105 105 0 " +
                          (values[i] > 50 ? 1 : 0) +
                          " 1 " +
                          pt(angle + values[i]) +
                          " Z"
                        }
                        fill={s.color}
                      />
                    );
                  })}
                <text textAnchor="middle" y="137" fontSize="18" fill="#172d25">
                  {side
                    ? diff
                      ? "Rebuilt from labels"
                      : "Enter all labels"
                    : "Measured area"}
                </text>
              </g>
            ))}
          </svg>
          <p>
            {preview
              ? "The detector sampled five concentric rings. The reconstruction starts at 12 o’clock. Match rows by color."
              : "The orange slice fills half the circle. Change its label and balance the other two to see the chart redraw."}
          </p>
          {preview && (
            <img className="sourcepie" src={preview} alt="Original pie chart" />
          )}
        </article>
        <article className="findings">
          <div className="case-line">
            <h2>Slice audit</h2>
            {diff && (
              <Pdf
                graphic={graphic}
                name="Pie audit"
                rows={[
                  preview ? "Local image measurement" : "Illustrative example",
                  ...rows,
                ]}
              />
            )}
          </div>
          <div className="slicer">
            <b>Area</b>
            <b>Label %</b>
            <b>Gap (pp)</b>
          </div>
          {slices.map((s, i) => (
            <div key={i} className="slicer">
              <div>
                <i style={{ background: s.color }} />
                {+s.percent.toFixed(1)}%
              </div>
              <input
                aria-label={"Slice " + (i + 1) + " label"}
                type="number"
                step=".1"
                min="0"
                max="100"
                value={inputs[i]}
                onChange={(e) =>
                  update(inputs.map((t, j) => (i === j ? e.target.value : t)))
                }
              />
              <b>
                {diff
                  ? (diff[i] > 0 ? "+" : "") + Number(diff[i].toFixed(1))
                  : "—"}
              </b>
            </div>
          ))}
          <h3 className="mt-5">
            {diff
              ? "Largest gap: " +
                Number(largest.toFixed(1)) +
                " percentage points"
              : "Enter shares totaling 100%"}
          </h3>
          <p>
            Read the printed percentages from your source. Measurements assume a
            flat, solid pie on white. Labels, shadows and perspective can
            interfere.
          </p>
        </article>
      </div>
    </section>
  );
}
