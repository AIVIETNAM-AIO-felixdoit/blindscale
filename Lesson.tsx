import React, { useState } from "react";
const rounds = [
  { name: "Library visits", a: 80, b: 88, z: 72, choices: [10, 50, 100] },
  { name: "Bus delays", a: 50, b: 45, z: 40, choices: [-50, -10, -5] },
  { name: "Solar power", a: 60, b: 75, z: 0, choices: [15, 20, 25] },
];
export default function Lesson() {
  const [index, next] = useState(0),
    [score, add] = useState(0),
    [guess, pick] = useState<number | null>(null);
  const { name, a, b, z, choices } = rounds[index];
  const actual = (100 * (b - a)) / a,
    visible = (100 * (b - a)) / (a - z);
  return (
    <>
      <small>
        ROUND {index + 1} / 3 · {score} CORRECT
      </small>
      <h2>{name}</h2>
      <svg
        viewBox="0 0 360 176"
        aria-label={"From " + a + " to " + b + " starting at " + z}
      >
        {[a, b].map((v, i) => {
          const h = (112 * (v - z)) / (Math.max(a, b) - z);
          return (
            <g key={v}>
              <rect
                x={76 + 150 * i}
                y={146 - h}
                width="78"
                height={h}
                fill="#de522f"
              />
              <text x={115 + 150 * i} textAnchor="middle" y={138 - h}>
                {v}
              </text>
            </g>
          );
        })}
        <path d="M44 146H340" stroke="#536859" />
        <text x="10" y="150">
          {z}
        </text>
      </svg>
      <h3>By what percentage did the value change?</h3>
      <div className="flex gap-3">
        {choices.map((n) => (
          <button
            className={n === guess ? "solid" : "chosen"}
            disabled={guess !== null}
            key={n}
            onClick={() => {
              pick(n);
              if (n === actual) add(score + 1);
            }}
          >
            {n}%
          </button>
        ))}
      </div>
      {guess !== null && (
        <>
          <p>
            {guess === actual ? "Correct." : "Look at the first value."} The
            change is {b - a} divided by {a}, or {actual}%. The bar height
            changed by {visible}% because its starting length was {a - z}.
          </p>
          <button
            className="solid"
            onClick={() => {
              pick(null);
              next((index + 1) % 3);
              if (index === 2) add(0);
            }}
          >
            {index === 2 ? "Play again" : "Next chart"}
          </button>
        </>
      )}
    </>
  );
}
