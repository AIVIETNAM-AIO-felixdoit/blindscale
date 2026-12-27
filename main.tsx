import { Evidence, Lab } from "./Evidence";
import type { geometry } from "./geometry";
import Lesson from "./Lesson";
import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Upload,
  BookOpen,
  Download,
  RotateCcw,
  ScanLine,
  X,
  ArrowRight,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/source-serif-4/index.css";
import "./style.css";
import { measure } from "./scale.mjs";
import { scan } from "./ocr";
import { Investigation, type Source } from "./Investigation";
import PieLab from "./PieLab";
import "./cases.css";
const cases = [
  {
    title: "Weekly ridership",
    unit: "Thousands of passengers",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    values: [100, 102, 101, 103, 105],
    base: 95,
  },
  {
    title: "School attendance",
    unit: "Percent present",
    labels: ["Sep", "Oct", "Nov", "Dec"],
    values: [96, 95, 94, 92],
    base: 90,
  },
  {
    title: "Solar output",
    unit: "Megawatt hours",
    labels: ["2022", "2023", "2024", "2025"],
    values: [30, 42, 39, 60],
    base: 0,
  },
];
const fmt = (n: number) =>
  Number(n.toPrecision(5)).toLocaleString("en-US", {
    maximumFractionDigits: 5,
  });
const pct = (n: number) => (n > 0 ? "+" : "") + fmt(n) + "%";
function Plot({
  values,
  labels,
  z,
  clean,
}: {
  values: number[];
  labels: string[];
  z: number;
  clean: boolean;
}) {
  const span = (Math.max(...values) - z) * 1.2;
  const step = 390 / values.length;
  return (
    <svg
      viewBox="0 0 460 280"
      role="img"
      aria-label={"Baseline " + z + ", values " + values.join(", ")}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <g key={i}>
          <path
            d={"M60 " + (235 - i * 51) + "H451"}
            stroke={i ? "#dedfd7" : "#626860"}
            strokeDasharray={i ? "3 4" : ""}
          />
          <text
            x="52"
            y={239 - i * 51}
            textAnchor="end"
            fontSize="11"
            fill={!i && z ? "#c23e20" : "#656b65"}
          >
            {fmt(z + (i * span) / 4)}
          </text>
        </g>
      ))}
      {values.map((n, i) => {
        let h = (204 * (n - z)) / span,
          x = 60 + step * (i + 0.5);
        return (
          <g key={i} textAnchor="middle">
            <rect
              x={x - step * 0.31}
              y={235 - h}
              width={step * 0.62}
              height={h}
              rx="2"
              fill={clean ? "#116353" : "#eb5734"}
            />
            <text x={x} y={226 - h} fontSize="13" fontWeight="600">
              {fmt(n)}
            </text>
            <text x={x} y="260" fontSize="12">
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
function App() {
  const [mode, tab] = useState("Bar charts");
  const [draft, setDraft] = useState({ title: "", years: "" });
  const [source, setSource] = useState<Source | null>(null);
  const [revision, refresh] = useState(0);
  const [d, set] = useState(cases[0]),
    [z, base] = useState(95),
    [modal, show] = useState(""),
    [img, image] = useState(""),
    [raw, edit] = useState(""),
    [floor, lower] = useState("0"),
    [status, report] = useState(""),
    [busy, working] = useState(false);
  const [shape, trace] = useState<ReturnType<typeof geometry>>();
  const pick = useRef<HTMLInputElement>(null);
  const a = d.values[0],
    b = d.values.at(-1)!,
    m = measure(a, b, z),
    min = Math.min(...d.values);
  const nums = raw
    .trim()
    .split(/[,\s]+/)
    .map(Number);
  const ok =
    nums.length >= 2 &&
    nums.length <= 8 &&
    nums.every((n) => Number.isFinite(n) && n > 0 && n <= 1e9) &&
    floor !== "" &&
    +floor >= 0 &&
    +floor < Math.min(...nums);
  function select(t: typeof d) {
    set(t);
    base(t.base);
    show("");
  }
  async function upload(f: File) {
    if (!f || busy) return;
    if (
      f.size > 12000000 ||
      !["image/jpeg", "image/png", "image/webp"].includes(f.type)
    ) {
      report("Choose a PNG, JPEG or WebP under 12 MB.");
      return;
    }
    if (img && source?.image !== img) URL.revokeObjectURL(img);
    image(URL.createObjectURL(f));
    setDraft({ title: "", years: "" });
    trace(undefined);
    edit("");
    lower("0");
    working(true);
    report("Loading OCR");
    try {
      const { words, fit, shape, title, years } = await scan(f, report);
      setDraft({ title, years: years.join(", ") });
      trace(shape);
      if (fit) {
        edit(fit.numbers.join(", "));
        lower(String(fit.base));
        report(fit.method + ". Check all values before confirming.");
        return;
      }
      const left = words[0]?.x ?? 0;
      const ticks = words.filter((w) => w.x <= left + 32);
      const bars =
        ticks.length >= 2 ? words.filter((w) => w.x > left + 32) : words;
      edit(
        bars
          .slice(0, 8)
          .map((w) => w.n)
          .join(", "),
      );
      if (ticks.length >= 2)
        lower(String(ticks.sort((a, b) => b.y - a.y)[0].n));
      report(
        words.length
          ? "OCR candidates (confidence): " +
              words.map((w) => w.n + " (" + w.c + "%)").join(" · ")
          : "No numbers found. Enter the labels manually.",
      );
    } catch {
      report("Could not read this image. Enter the values manually.");
    } finally {
      working(false);
    }
  }
  function save() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          "BlindScale | " +
            d.title +
            "\n" +
            d.unit +
            "\n" +
            d.values.map((v, i) => d.labels[i] + " " + v).join("\n") +
            "\nBaseline " +
            z +
            "\nValue change " +
            pct(m.actual) +
            "\nBar height change " +
            pct(m.visible) +
            "\nHeight sensitivity " +
            fmt(m.factor) +
            "x\nCompare with a zero baseline. Verify all source labels.\n\nInterval | Value change | Height change\n" +
            d.values
              .slice(1)
              .map((n, i) => {
                const row = measure(d.values[i], n, z);
                return (
                  d.labels[i] +
                  " to " +
                  d.labels[i + 1] +
                  " | " +
                  pct(row.actual) +
                  " | " +
                  pct(row.visible)
                );
              })
              .join("\n"),
        ],
        { type: "text/plain" },
      ),
    );
    link.download = "blindscale.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <main>
      <header className="flex items-center justify-between">
        <strong className="flex items-center gap-2">
          <img
            className="logo"
            src="/broken-axis.svg"
            alt=""
            width="36"
            height="36"
          />
          BlindScale
        </strong>
        <button
          onClick={() => show(mode === "Bar charts" ? "guide" : "methods")}
        >
          <BookOpen size={17} />
          How it works
        </button>
      </header>
      <div className="modes" role="group" aria-label="Tools">
        {["Bar charts", "Investigate", "Pie charts"].map((t) => (
          <button key={t} aria-pressed={mode === t} onClick={() => tab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div hidden={mode !== "Bar charts"}>
        <section className="intro flex flex-wrap justify-between items-end gap-5">
          <div>
            <small>CHART INSPECTOR</small>
            <h1>
              Does the scale <em>mislead?</em>
            </h1>
            <p>Compare what the bars suggest with what the numbers say.</p>
          </div>
          <button className="solid" onClick={() => show("upload")}>
            <Upload size={18} />
            Analyze a chart
          </button>
        </section>
        <nav className="flex flex-wrap gap-2 items-center">
          <button className="solid" onClick={() => show("lesson")}>
            Take the quiz
          </button>
          <span>Try an example</span>
          {cases.map((t) => (
            <button
              key={t.title}
              className={d === t ? "chosen" : ""}
              onClick={() => select(t)}
            >
              {t.title}
            </button>
          ))}
        </nav>
        <article>
          <div className="heading flex justify-between items-center">
            <div>
              <h2>{d.title}</h2>
              <p>
                {d.unit} ·{" "}
                {cases.includes(d) ? "Illustrative data" : "User confirmed"}
              </p>
            </div>
            <button onClick={save}>
              <Download size={17} />
              Report
            </button>
          </div>
          <div className="grid md:grid-cols-2">
            {[false, true].map((clean) => (
              <div
                key={String(clean)}
                className={"plot " + (clean ? "clean" : "")}
              >
                <div className="flex justify-between items-center">
                  <b>{clean ? "Zero baseline" : "Selected baseline"}</b>
                  <strong>{pct(clean ? m.actual : m.visible)}</strong>
                </div>
                <p>
                  {clean ? "Change in value" : "Change in bar height"} ·{" "}
                  {d.labels[0]} to {d.labels.at(-1)}
                </p>
                <Plot {...d} clean={clean} z={clean ? 0 : z} />
              </div>
            ))}
          </div>
          <div className="control flex items-center gap-4">
            <label htmlFor="slider">
              Axis starts at <b>{fmt(z)}</b>
            </label>
            <input
              id="slider"
              type="range"
              min="0"
              max={Math.max(min * 0.99, d.base)}
              step="any"
              value={z}
              onChange={(e) => base(+Number(e.target.value).toPrecision(12))}
            />
            <button onClick={() => base(d.base)}>
              <RotateCcw size={15} />
              Reset
            </button>
          </div>
        </article>
        <aside className="flex gap-6 items-center">
          <strong>{fmt(m.factor)}×</strong>
          <div>
            <h3>
              {z === 0
                ? "The scale starts at zero"
                : a === b
                  ? "The endpoints are equal"
                  : "The baseline amplifies the change"}
            </h3>
            <p>
              At {fmt(z)}, the first bar is {fmt(a - z)} units tall. A change of{" "}
              {fmt(b - a)} units shifts its height by {pct(m.visible)}, while
              the value changes by {pct(m.actual)}.
            </p>
          </div>
          <button onClick={() => show("guide")} aria-label="Show formula">
            <ArrowUpRight />
          </button>
        </aside>
        <Lab
          key={d.values.join(",")}
          values={d.values}
          labels={d.labels}
          base={z}
          change={base}
        />
      </div>
      <div hidden={mode !== "Investigate"}>
        {source && (
          <button
            className="mt-4"
            onClick={() => {
              if (source.image && source.image !== img)
                URL.revokeObjectURL(source.image);
              setSource(null);
              refresh((n) => n + 1);
            }}
          >
            Open the ridership case
          </button>
        )}
        <Investigation
          key={revision}
          source={source}
          upload={() => show("upload")}
        />
      </div>
      <div hidden={mode !== "Pie charts"}>
        <PieLab />
      </div>
      <footer>
        BlindScale · Data literacy lab{" "}
        <span>Image analysis runs in your browser</span>
      </footer>
      {modal && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") show("");
          }}
        >
          <section role="dialog" aria-modal="true">
            <button
              autoFocus
              className="float-right"
              aria-label="Close"
              onClick={() => show("")}
            >
              <X />
            </button>
            {modal === "lesson" ? (
              <Lesson />
            ) : modal === "methods" ? (
              mode === "Pie charts" ? (
                <>
                  <h2>Check a slice</h2>
                  <p>
                    Crop one solid pie against white. Keep the legend handy and
                    remove text inside the circle. The detector checks the
                    outline, then samples colors around five rings.
                  </p>
                  <p>
                    Enter the printed share for each color. Half a circle takes
                    180° of 360°, or 50%. A 30% label leaves a 20 percentage
                    point gap. The second pie draws the shares you enter.
                  </p>
                </>
              ) : (
                <>
                  <h2>Investigate a claim</h2>
                  <p>
                    Upload a vertical bar chart, check the values, then select
                    Investigate headline &amp; timing. Verify the English
                    headline and years or type them manually. Only simple
                    relative changes are compared.
                  </p>
                  <p>
                    Include earlier or later values if you have them. Use Show
                    from and Through to reproduce the published window.
                    Reconstruct reality restores all the supplied data, a zero
                    baseline and proportional year spacing.
                  </p>
                  <p>
                    Try the sample challenge. Make a 5% increase look like 100%
                    by changing just the baseline. Then check the full period.
                  </p>
                </>
              )
            ) : modal === "guide" ? (
              <>
                <h2>Read the baseline</h2>
                <p>
                  Bar charts encode values through length. Cutting off the
                  bottom changes the apparent growth. A cropped axis alone does
                  not establish intent.
                </p>
                <h3>Compare the first and last bars</h3>
                <p>
                  Value change = ({fmt(b)} − {fmt(a)}) ÷ {fmt(a)} ={" "}
                  {pct(m.actual)}
                </p>
                <p>
                  Height change = ({fmt(b)} − {fmt(a)}) ÷ ({fmt(a)} − {fmt(z)})
                  = {pct(m.visible)}
                </p>
                <p>
                  Scale factor = {fmt(a)} ÷ {fmt(a - z)} = {fmt(m.factor)}×
                </p>
                <button
                  className="solid"
                  onClick={() => {
                    base(0);
                    show("");
                  }}
                >
                  Try a zero baseline <ArrowRight />
                </button>
              </>
            ) : (
              <>
                <h2>Inspect your chart</h2>
                <p>
                  Use a vertical bar chart with a linear axis and visible tick
                  labels. The local OCR model reads numbers. Check its guesses
                  against the image before comparing.
                </p>
                <input
                  ref={pick}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    upload(e.target.files![0]);
                    e.target.value = "";
                  }}
                />
                <button
                  className="solid"
                  disabled={busy}
                  onClick={() => pick.current?.click()}
                >
                  <ScanLine size={18} />
                  Choose image
                </button>
                {img && (
                  <Evidence key={img} image={img} shape={shape} values={nums} />
                )}
                <p role="status">{status}</p>
                <label>
                  Values from left to right (2–8 positive numbers)
                  <input
                    placeholder="100, 102, 101, 103, 105"
                    value={raw}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
                <label>
                  Original axis minimum
                  <input
                    type="number"
                    min="0"
                    value={floor}
                    onChange={(e) => lower(e.target.value)}
                  />
                </label>
                {!ok && raw && (
                  <p>
                    Use a nonnegative baseline below every value. Values must be
                    positive and at most one billion.
                  </p>
                )}
                <button
                  className="solid"
                  disabled={!ok || busy}
                  onClick={() => {
                    tab("Bar charts");
                    select({
                      title: "Your chart",
                      labels: nums.map((_, i) => String.fromCharCode(65 + i)),
                      unit: "Source units",
                      values: nums,
                      base: +floor,
                    });
                  }}
                >
                  Confirm and compare <ArrowRight size={18} />
                </button>
                <button
                  disabled={!ok || busy}
                  onClick={() => {
                    if (source?.image && source.image !== img)
                      URL.revokeObjectURL(source.image);
                    setSource({
                      values: nums,
                      base: +floor,
                      years: draft.years,
                      title: draft.title,
                      positions:
                        shape?.best.length === nums.length
                          ? shape.best.map((b) => (b.x + b.end) / 2)
                          : undefined,
                      image: img,
                    });
                    refresh((n) => n + 1);
                    tab("Investigate");
                    show("");
                  }}
                >
                  Investigate headline &amp; timing <ArrowRight size={16} />
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
