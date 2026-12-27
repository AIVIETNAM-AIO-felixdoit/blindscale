![BlindScale. Two red bars above a frosted glass baseline](docs/cover.png)

# BlindScale

**Students can move the baseline of a bar chart and see why a five percent increase can look like a doubling.**

[![React](https://img.shields.io/badge/React-19-143b34?logo=react)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-7-31567c?logo=typescript)](https://www.typescriptlang.org/) [![OCR](https://img.shields.io/badge/Tesseract.js-local-eb5734)](https://github.com/naptha/tesseract.js) [![Tests](https://img.shields.io/badge/benchmark-12_charts-116353)](docs/results.json)

- [Open BlindScale](https://blindscale.vercel.app)
- [Download the sample chart](docs/example.png)
- [See the raw benchmark results](docs/results.json)
- Built during [ForgeHacks December 2026](https://forgehacks-december-2026.devpost.com/) · AI + Education · solo

## Did ridership double?

In the sample dataset, Monday has 100,000 passengers and Friday has 105,000. Put the bottom of the graph at 95,000 and Friday's bar is twice as tall. The labels are correct. The difference comes from how much of each bar we can see.

BlindScale gives a student or teacher a way to test that impression before trusting a screenshot. The same numbers appear on two scales, and the student can scrub between them, check the arithmetic, and practice on three short questions.

| Read the image | Compare scales | Check the math |
|---|---|---|
| ![Source and detected values](docs/read.png) | ![Comparison with zero](docs/compare.png) | ![Arithmetic behind the result](docs/formula.png) |

## Try it

1. Run the app locally and open Weekly ridership.
2. Drag the baseline to zero, then reset it.
3. Open Analyze a chart and choose the [sample PNG](docs/example.png).
4. Review the proposed values and axis minimum against the image.
5. Confirm, open How it works, and download a text report.
6. Try the quiz with a classmate and compare your answers.

## What the model does

```mermaid
flowchart LR
 A[Image] --> B[Canvas preprocessing]
 B --> C[Tesseract LSTM OCR]
 B --> D[Solid column detection]
 C --> E[Match printed labels or fit a linear scale]
 D --> E
 E --> F[Human review]
 F --> G[Percentage calculations]
 G --> H[Two SVG charts and report]
```

Tesseract.js runs its English LSTM model in a local browser worker. Vite copies the model and WebAssembly assets from installed dependencies at startup. The image stays in browser memory. The geometry pass finds vertical runs of similar color with a common bottom edge, then groups them by width. For unlabeled bars, pairs of axis ticks propose linear mappings from pixel height to units. The mapping with the most agreeing ticks supplies the estimates. When geometry fails, the form still allows manual correction.

For initial value A, final value B and baseline Z, the relative change is (B − A) / A. The visible bar length changes by (B − A) / (A − Z). The scale factor A / (A − Z) describes sensitivity to a change. It cannot establish a chart maker's intent.

## Run locally

Use Node 22.12 or later and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm exec vite preview -- --port 4173
```

For browser checks, leave the preview running and use a second terminal with Microsoft Edge installed.

```sh
node verify.mjs
node benchmark.mjs
node evaluate.mjs
```

## Evidence and limits

The three unit tests cover the opening example, invalid baselines and 20,000 comparisons. The browser check covers image review, resetting the scale, downloading a report and mobile width.

On 12 generated charts without printed bar values, 10 yielded the expected number of bars and a correct zero baseline. Across those 58 bars, mean absolute error was 0.161% of the full axis range and the largest error was 1.10%. No chart matched every value exactly. Charts 01 and 05 failed to return the full series. The figures exclude those failures from the numerical error calculation. These are synthetic fixtures with a common layout, not a measure of accuracy on arbitrary screenshots.

Use 2–8 positive values on a linear vertical bar chart. Cropped axes need visible ticks. Avoid stacked, grouped, negative or logarithmic charts. Printed years, decorative text and low contrast can confuse OCR. Always check the proposed numbers.

## What's next

1. Add an overlay linking each estimate to the source pixels.
2. Evaluate nonzero baselines and varied layouts on a teacher-reviewed collection.
3. Test whether students retain the skill a week after the quiz.
