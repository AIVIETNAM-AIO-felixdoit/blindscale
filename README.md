![BlindScale. Two red bars above a frosted glass baseline](docs/cover.png)

# <img src="public/broken-axis.svg" width="36" alt=""> BlindScale

**Students can move the baseline of a bar chart and see why a five percent increase can look like a doubling.**

![The axis moves from 95 to zero. Apparent growth falls from 100% to the actual 5%.](docs/demo.gif)

[![React](https://img.shields.io/badge/React-19-143b34?logo=react)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-7-31567c?logo=typescript)](https://www.typescriptlang.org/) [![OCR](https://img.shields.io/badge/Tesseract.js-local-eb5734)](https://github.com/naptha/tesseract.js) [![Tests](https://img.shields.io/badge/benchmark-12_charts-116353)](docs/results.json)

- [Open BlindScale](https://blindscale.vercel.app)
- [Watch the demo on YouTube](https://youtu.be/A9l6MADljTo)
- [Download the sample chart](docs/example.png)
- [See the raw benchmark results](docs/results.json)
- Built during [ForgeHacks December 2026](https://forgehacks-december-2026.devpost.com/) · AI + Education · solo

## Try a 30-second investigation

Open [BlindScale](https://blindscale.vercel.app) and choose **Investigate**. The illustrative headline claims ridership jumped 100%. The plotted values move from 100 to 105. A baseline of 95 makes the visible height double. The middle gap spans four years, yet each pair is spaced equally.

Press **Reconstruct reality**. Restoring the earlier observation of 120 changes the full-period result to a 12.5% decline. The two windows answer different questions. The tool can only compare observations you supply.

![Reconstructed timeline with proportional spacing](docs/investigate.png)

Try **Pie charts** next. Half the example circle is orange, but its label says 30%. Change the three inputs or upload a clean, solid pie on white. Select **Download PDF** in either tool to keep a figure with the checks behind it.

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

## Make a five percent increase look like twenty-five

Open **Baseline lab** and solve the first question. Then select the 5× challenge. Try a baseline of 80. The first visible bar is now only 20 units high and the extra five units represent a quarter of its height. The interval table shows why the same baseline affects each adjacent pair differently. Download the report to keep every calculation.

For a chart you upload, select a letter under the source image. The highlighted column and pixel height let you check the estimate against the original. If a digit is missing from the initial OCR pass, the app isolates tick labels along the vertical axis and retries numeric recognition on the cropped regions.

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

## How the other checks work

- A conservative English parser compares one relative-change claim with the selected endpoints. Verify the measure and period. Comparative claims such as "300% faster" need a separate reference and stay unverified.
- The timeline compares pixel spacing per year across intervals. A spread above 10% is flagged. The form uses equal spacing if bar centers are unavailable. Use strictly increasing four-digit years.
- The pie detector checks the circular outline and samples colors at five radii. The angular shares are compared with percentages entered by the reader. Use one flat, unobstructed pie on white. Avoid gradients, exploded slices and legends inside the plot.
- PDF reports are assembled in the browser. Use English text for the PDF. The embedded font supports a limited character set.

## Run locally

Use Node 22.18 or later and npm.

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
node v2-check.mjs
node v3-check.mjs
```

## Results

| Method | Correct bar count and baseline | All bars within tolerance |
|---|---:|---:|
| Single OCR pass + geometry | 10/12 | 10/12 |
| BlindScale with targeted OCR retries | 12/12 | 12/12 |

Both runs used the same 12 synthetic bar charts, the same Tesseract model and the same geometry and calibration code. All charts start at zero and omit printed bar values. A chart passes if the baseline and bar count are correct and every value is within 1.5% of the axis range.

On chart 01 the first pass found only the tick labeled 10. One tick cannot establish a scale. Reading the axis labels individually recovered six ticks and all eight bars. The largest error on that chart was 0.016 on a scale from 0 to 10.

Run `npm run benchmark` after `npm ci` with Node 22.18+ and Microsoft Edge installed. [See the comparison code](compare.mjs) and [per-chart results](docs/comparison.json).

Across the 70 values estimated by BlindScale, mean absolute error was 0.114% of the axis range and maximum error was 0.250%. All 12 charts had at least one rounding or measurement error. This small development set measures the contribution of the retry step. It does not establish accuracy on real-world charts or learning outcomes.

### Other checks and limits

The 27 automated tests include four checks of claim parsing, time intervals, selected windows and percentage gaps, plus eleven pie geometry tests. Three math tests cover the opening example, invalid baselines and 20,000 comparisons. Nine additional tests exercise image geometry, tick recognition and calibration. The browser check covers image review, resetting the scale, downloading a report and mobile width.

A separate test used four nonzero baselines (95, 40, 2 and 1,500). In 4 of 4 cases, the app recovered the exact baseline and all five values within 1.5% of the axis range. Both sets are synthetic and share design assumptions. Photographs and more complex charts need separate evaluation. [View the cropped-axis results](docs/cropped.json).

Use 2–8 positive values on a linear vertical bar chart. Cropped axes need visible ticks. Avoid stacked, grouped, negative or logarithmic charts. Printed years, decorative text and low contrast can confuse OCR. Always check the proposed numbers.

## What's next

1. Let a student adjust a detected bar boundary by hand.
2. Evaluate real screenshots on a teacher-reviewed collection.
3. Test whether students retain the skill a week after the quiz.
