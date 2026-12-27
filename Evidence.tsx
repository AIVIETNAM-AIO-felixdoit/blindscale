import React, { useState } from "react";
import type { geometry } from "./geometry";
type Shape = ReturnType<typeof geometry>;
export function Evidence({
  image,
  shape,
  values,
}: {
  image: string;
  shape: Shape;
  values: number[];
}) {
  const [active, set] = useState(0);
  const [visible, toggle] = useState(true);
  if (!shape) return <img src={image} alt="Original chart" />;
  const { best, w, h, foot } = shape;
  const bar = best[active] || best[0];
  return (
    <div className="evidence">
      <svg
        viewBox={"0 0 " + w + " " + h}
        role="img"
        aria-label="Source image with detected bar boundaries"
      >
        <image href={image} width={w} height={h} />
        {visible && (
          <>
            <path
              d={"M0 " + foot + "H" + w}
              stroke="#14705e"
              strokeDasharray="6 3"
              strokeWidth={w / 300}
            />
            {best.map((b, i) => (
              <rect
                key={i}
                onClick={() => set(i)}
                x={b.x}
                y={b.start}
                width={b.end - b.x + 1}
                height={b.y - b.start}
                fill={active === i ? "#ffdf5770" : "transparent"}
                stroke={active === i ? "#152f30" : "#14705e"}
                strokeWidth={w / (active === i ? 220 : 500)}
              />
            ))}
          </>
        )}
      </svg>
      <div className="flex flex-wrap gap-1 items-center">
        {best.map((b, i) => (
          <button
            key={i}
            aria-label={"Inspect bar " + (i + 1)}
            aria-pressed={active === i}
            onClick={() => {
              set(i);
              toggle(true);
            }}
          >
            {String.fromCharCode(65 + i)}
          </button>
        ))}
        <button className="ml-auto" onClick={() => toggle(!visible)}>
          {visible ? "Hide overlay" : "Show overlay"}
        </button>
      </div>
      <div className="trace">
        Bar {String.fromCharCode(65 + active)} · {bar.y - bar.start} px tall{" "}
        {values.length === best.length && Number.isFinite(values[active])
          ? " · Review value " + values[active]
          : ""}
      </div>
    </div>
  );
}
export function Lab({
  values,
  labels,
  base,
  change,
}: {
  values: number[];
  labels: string[];
  base: number;
  change: (n: number) => void;
}) {
  const first = values[0],
    min = Math.min(...values);
  const factor = first / (first - base);
  const [open, expand] = useState(false);
  const [choice, answer] = useState<number>();
  const [target, set] = useState(2);
  const available = [2, 5, 10, 20].filter((n) => first * (1 - 1 / n) < min);
  const difference = values.at(-1)! - first;

  return (
    <section className="lab">
      <button
        className="w-full justify-between"
        aria-expanded={open}
        onClick={() => expand(!open)}
      >
        Baseline lab · Can you recreate the illusion?
        <span>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="exercise">
          {available.length && difference !== 0 ? (
            <>
              <h3>
                Make the change look{" "}
                {available.includes(target) ? target : available[0]} times as
                large.
              </h3>
              <p>
                Keep every value fixed. Which axis minimum would produce that
                effect?
              </p>
              <div className="flex flex-wrap gap-2 my-3">
                {[0, ...available.map((n) => first * (1 - 1 / n))].map((n) => (
                  <button
                    key={n}
                    className={choice === n ? "solid" : "chosen"}
                    onClick={() => {
                      answer(n);
                      change(n);
                    }}
                  >
                    {Number(n.toPrecision(8))}
                  </button>
                ))}
              </div>
              {choice !== undefined && (
                <p aria-live="polite">
                  {Math.abs(factor - target) < 0.001
                    ? "Correct!"
                    : "Try another baseline."}{" "}
                  The first bar shows {Number((first - base).toPrecision(5))} of{" "}
                  {first} units. That makes the change look{" "}
                  {Number(factor.toPrecision(5))}× as large.
                </p>
              )}
              {choice !== undefined &&
                Math.abs(factor - target) < 0.001 &&
                available.length > 1 && (
                  <button
                    onClick={() => {
                      set(
                        available[
                          (available.indexOf(target) + 1) % available.length
                        ],
                      );
                      answer(undefined);
                      change(0);
                    }}
                  >
                    Next multiplier →
                  </button>
                )}
            </>
          ) : (
            <p>Use Weekly ridership to try the multiplier challenge.</p>
          )}
          <h3 className="mt-5">Where does the story change?</h3>
          <p>
            Compare each interval at the current baseline of{" "}
            {Number(base.toPrecision(5))}.
          </p>
          <table>
            <thead>
              <tr>
                <th>Interval</th>
                <th>Value change</th>
                <th>Height change</th>
              </tr>
            </thead>
            <tbody>
              {values.slice(1).map((n, i) => (
                <tr key={i}>
                  <td>
                    {labels[i]} → {labels[i + 1]}
                  </td>
                  <td>
                    {Number((((n - values[i]) * 100) / values[i]).toFixed(2))}%
                  </td>
                  <td>
                    {Number(
                      (((n - values[i]) * 100) / (values[i] - base)).toFixed(2),
                    )}
                    %
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
