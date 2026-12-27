import React, { useRef, useState } from "react";
import { Download, ScanLine, RotateCcw, ArrowRight } from "lucide-react";
import { percent, claimedChange, inspectWindow, checkTimeline } from "./audit";
import { downloadAudit } from "./report";
export type Source = {
  values: number[];
  base: number;
  title: string;
  years: string;
  positions?: number[];
  image?: string;
};
const sample: Source = {
  values: [120, 100, 103, 102, 105],
  base: 95,
  title: "Ridership jumps 100%",
  years: "2018, 2019, 2020, 2024, 2025",
};
export function Pdf({
  name,
  rows,
  graphic,
}: {
  name: string;
  rows: string[];
  graphic: React.RefObject<SVGSVGElement | null>;
}) {
  const [state, set] = useState("");
  return (
    <button
      disabled={state === "Preparing…"}
      onClick={async () => {
        set("Preparing…");
        try {
          await downloadAudit(name, rows, graphic.current);
          set("");
        } catch {
          set("Retry PDF");
        }
      }}
    >
      <Download size={16} />
      {state || "Download PDF"}
    </button>
  );
}
export function Investigation({
  source,
  upload,
}: {
  source: Source | null;
  upload: () => void;
}) {
  const seed = source || sample;
  const [headline, title] = useState(seed.title),
    [raw, write] = useState(seed.values.join(", ")),
    [labels, dates] = useState(seed.years),
    [zero, baseline] = useState(String(seed.base)),
    [start, begin] = useState(source ? 0 : 1),
    [stop, end] = useState(seed.values.length - 1),
    [fixed, rebuild] = useState(false);
  const graphic = useRef<SVGSVGElement>(null);
  const values = raw
    .trim()
    .split(/[,\s]+/)
    .map(Number);
  const years = labels
    .trim()
    .split(/[,\s]+/)
    .map(Number);
  const valid =
    values.length >= 2 &&
    values.length <= 10 &&
    values.every((n) => n > 0 && n <= 1e8 && Number.isFinite(n));
  const last = values.length - 1;
  const from = Math.min(start, Math.max(0, last - 1)),
    to = Math.min(last, Math.max(from + 1, stop));
  const series = values.slice(from, to + 1);
  const z = +zero;
  const good = valid && zero !== "" && z >= 0 && z < Math.min(...series);
  const timeline = checkTimeline(values, years, seed.positions);
  const time =
    timeline &&
    checkTimeline(
      series,
      years.slice(from, to + 1),
      seed.positions?.length === values.length
        ? seed.positions.slice(from, to + 1)
        : undefined,
    );
  const claim = claimedChange(headline);
  const audit = inspectWindow(values, from, to);
  const apparent = ((series.at(-1)! - series[0]) * 100) / (series[0] - z);
  const correct = claim !== null && Math.abs(claim - audit.shown) < 0.5;
  const rows = [
    [
      "Headline",
      claim === null ? "Unverified" : correct ? "Consistent" : "Mismatch",
      claim === null
        ? "Enter one English relative change, e.g. “Visits rose 5%”. Check that it describes these endpoints."
        : "Claim " +
          percent(claim) +
          " vs " +
          percent(audit.shown) +
          " across the selected values. Assumes the same measure and period.",
    ],
    [
      "Baseline",
      z === 0 ? "Starts at zero" : "Cropped",
      "Starting at " +
        z +
        " makes the bar height change " +
        percent(apparent) +
        " while the values change " +
        percent(audit.shown) +
        ".",
    ],
    [
      "Time spacing",
      !time ? "No dates" : time.distorted ? "Uneven" : "Proportional",
      !time
        ? "Enter one increasing four-digit year per value."
        : time.gaps.join(" / ") +
          " years between points. " +
          (time.measured
            ? "Measured from detected centers."
            : "Assuming equal visual spacing."),
    ],
    [
      "Selection",
      !audit.omitted
        ? "Full input"
        : audit.reverses
          ? "Direction flips"
          : "Partial range",
      !audit.omitted
        ? "No additional observations supplied. An image alone cannot rule out omitted data."
        : audit.omitted +
          " outside the window. Selected " +
          percent(audit.shown) +
          ", entire input " +
          percent(audit.all) +
          ".",
    ],
  ];
  const indices = values.map((_, i) => i);
  const axis = fixed ? 0 : z;
  const visible = fixed ? values : series;
  const max = Math.max(...visible);
  const spacing =
    fixed && timeline
      ? years
      : seed.positions?.length === values.length && !fixed
        ? seed.positions
        : indices;
  const l = fixed ? 0 : from,
    r = fixed ? last : to;
  const x = (i: number) =>
    76 + (484 * (spacing[i] - spacing[l])) / (spacing[r] - spacing[l]);
  const width = Math.max(
    2,
    Math.min(
      63,
      ...indices.slice(l + 1, r + 1).map((i) => (x(i) - x(i - 1)) * 0.64),
    ),
  );
  const label = (i: number) =>
    timeline ? years[i] : String.fromCharCode(65 + i);
  const reset = () => {
    title(seed.title);
    write(seed.values.join(", "));
    dates(seed.years);
    baseline(String(seed.base));
    begin(source ? 0 : 1);
    end(seed.values.length - 1);
    rebuild(false);
  };
  return (
    <section className="case">
      <div className="intro case-head">
        <div>
          <small>
            INVESTIGATION · {source ? "YOUR DATA" : "ILLUSTRATIVE CASE"}
          </small>
          <h1>
            Check the <em>story.</em>
          </h1>
          <p>
            Change the headline or the time window. See which claims hold up.
          </p>
        </div>
        <button className="solid" onClick={upload}>
          <ScanLine size={18} />
          Read a bar chart
        </button>
      </div>
      <div className="workbench">
        <article className="paper">
          <div className="case-line">
            <small>{fixed ? "RECONSTRUCTED" : "AS PRESENTED"}</small>
            <button onClick={reset}>
              <RotateCcw size={14} />
              Reset case
            </button>
          </div>
          <h2>
            {fixed && good
              ? "Full series: " + percent(audit.all)
              : headline || "Untitled chart"}
          </h2>
          {good ? (
            <>
              <svg
                ref={graphic}
                viewBox="0 0 640 300"
                role="img"
                aria-label="Reconstructed bar chart"
                fontFamily="Arial"
                fontSize="15"
              >
                {[0, 1, 2, 3].map((i) => (
                  <g key={i}>
                    <path
                      d={"M53 " + (246 - i * 66) + "H615"}
                      stroke="#c7c8bf"
                      strokeDasharray={i ? "4 4" : ""}
                    />
                    <text
                      x="46"
                      y={251 - i * 66}
                      textAnchor="end"
                      fill="#40554c"
                    >
                      {Number((axis + ((max - axis) * i) / 3).toPrecision(4))}
                    </text>
                  </g>
                ))}
                {indices.map((i) => {
                  const show = i >= l && i <= r;
                  const h = Math.max(
                    0,
                    (198 * (values[i] - axis)) / (max - axis),
                  );
                  return (
                    <g
                      key={i}
                      textAnchor="middle"
                      opacity={show ? 1 : 0}
                      style={{ transform: "translateX(" + x(i) + "px)" }}
                    >
                      <rect
                        x={-width / 2}
                        y={246 - h}
                        width={width}
                        height={h}
                        rx="2"
                        fill={
                          fixed
                            ? i < from || i > to
                              ? "#8d9882"
                              : "#116353"
                            : "#e65533"
                        }
                      />
                      <text y={236 - h} fontWeight="bold">
                        {values[i]}
                      </text>
                      <text y="271">{label(i)}</text>
                    </g>
                  );
                })}
              </svg>
              <div className="case-line">
                <p>
                  {fixed
                    ? "Zero baseline · all observations"
                    : "Baseline " + z + " · " + series.length + " observations"}
                </p>
                <button className="solid" onClick={() => rebuild(!fixed)}>
                  {fixed ? "View original" : "Reconstruct reality"}
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <p role="alert">
              Enter 2–10 positive values up to 100 million. The baseline must be
              zero or higher and below every selected value.
            </p>
          )}
          <div className="fields" onChange={() => rebuild(false)}>
            <label>
              Headline
              <input
                value={headline}
                onChange={(e) => title(e.target.value)}
                maxLength={130}
              />
            </label>
            <label>
              Values, including any wider context
              <input
                value={raw}
                onChange={(e) => {
                  write(e.target.value);
                  begin(0);
                  end(e.target.value.trim().split(/[,\s]+/).length - 1);
                }}
                maxLength={115}
              />
            </label>
            <label>
              Years in order (optional)
              <input
                value={labels}
                placeholder="2018, 2019, 2020"
                onChange={(e) => dates(e.target.value)}
                maxLength={70}
              />
            </label>
            <div className="datefields">
              <label>
                Baseline
                <input
                  type="number"
                  min="0"
                  value={zero}
                  onChange={(e) => baseline(e.target.value)}
                />
              </label>
              <label>
                Show from
                <select value={from} onChange={(e) => begin(+e.target.value)}>
                  {indices.slice(0, to).map((i) => (
                    <option key={i} value={i}>
                      {label(i)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Through
                <select value={to} onChange={(e) => end(+e.target.value)}>
                  {indices.slice(from + 1).map((i) => (
                    <option key={i} value={i}>
                      {label(i)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </article>
        <div>
          {good && (
            <article className="findings">
              <div className="case-line">
                <h2>Findings</h2>
                <Pdf
                  name="Timeline"
                  graphic={graphic}
                  rows={[
                    "Headline: " + headline,
                    "Values: " + values.join(", "),
                    "Labels: " + indices.map(label).join(", "),
                    "Selected: " +
                      label(from) +
                      " to " +
                      label(to) +
                      " | Figure: " +
                      (fixed ? "reconstructed" : "as presented"),
                    ...rows.map((t) => t.join(" / ")),
                  ]}
                />
              </div>
              {rows.map(([a, b, c], i) => (
                <div className="finding" key={a}>
                  <div className="case-line">
                    <b>{a}</b>
                    <span
                      className={
                        [
                          "Mismatch",
                          "Cropped",
                          "Uneven",
                          "Direction flips",
                        ].includes(b)
                          ? "warn"
                          : ""
                      }
                    >
                      {b}
                    </span>
                  </div>
                  <p>{c}</p>
                </div>
              ))}
              <p>
                Checks describe the original selection. A visual distortion does
                not prove intent.
              </p>
            </article>
          )}
          {seed.image && (
            <details>
              <summary>Review the source image</summary>
              <img src={seed.image} alt="Uploaded source" />
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
