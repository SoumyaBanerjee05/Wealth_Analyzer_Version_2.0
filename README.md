# Wealth Analyzer

A calculator suite for mutual fund investors — built for **MorningCoffee | Sip & Read**.

## Calculators

### Phase 1 — Core calculators
- **SIP / Step-up SIP / Missed Installments** — month-by-month simulation engine that handles start-of-month vs end-of-month investing, annual step-ups (by % or ₹), skipped/paused months, and ad-hoc additional lumpsum purchases.
- **Goal-Based SIP** — tell it your target amount and goal horizon; it shows the required monthly SIP if you start today, next month, after 2–6 months, or after 1–5 years.
- **Lumpsum & CAGR** — forecast a lumpsum's future value, or back-solve CAGR from present/future values.
- **STP Calculator** — daily/weekly/monthly transfers (fixed amount or % of corpus) from a source fund to a target fund, with both legs compounding at their own annual return during the transfer period.
- **SWP Calculator** — systematic withdrawals with corpus-exhaustion detection, fixed-amount or % mode, and configurable frequency.

### Phase 2 — New features
- **Stamp duty (0.005%) on every purchase** — SEBI-mandated stamp duty is applied to every SIP installment, additional lumpsum top-up, STP transfer (target-leg), and lumpsum principal. Each affected calculator shows a dedicated Stamp Duty summary card and per-row stamp duty in the schedule tables. An **"Advanced"** toggle lets you turn it off to model "what-if no stamp duty" scenarios.
- **Retirement Planning tab** — modeled on a reference Google Sheet:
  - All 10 sheet inputs (current age, retirement age, life expectancy, monthly expense, inflation, post-ret return, pre-ret return, existing investments, EPF/NPS, estate to leave)
  - Hero card showing required monthly SIP (or "over-funded" surplus)
  - 5 summary cards (post-ret expense, corpus required, existing FV, EPF/NPS, gap)
  - **3-bucket strategy** — Bucket 1 (36 months expense in arbitrage fund), Bucket 2 (debt, shows "Will Last" years), Bucket 3 (20% equity, shows "Will Become" future value)
  - Year-by-year timeline chart with retirement reference line + data table
- **PDF / Excel export of retirement projection** — multi-section PDF report (jsPDF + autoTable) and a 3-sheet Excel workbook (SheetJS) covering inputs, derived numbers, bucket strategy, and the year-by-year timeline.
- **Scenario comparison** — modal triggered from the Retirement tab that compares retiring at different ages (defaults to retireAge−5, retireAge, retireAge+5; up to 6 custom ages). Includes a "lowest total out-of-pocket" winner card, side-by-side table with 10 metrics, multi-line corpus trajectory chart, and its own PDF/Excel export.

All math lives in `src/lib/finance.js` — a single, unit-tested module so every calculator stays consistent and accurate. True compounding is used throughout (annual rates are converted to effective per-period rates via `(1+r)^(1/n)-1`, not a flat division).

## Tech stack
- **React 19** + **Vite 8**
- **Recharts 3** for visualizations
- **jsPDF + jspdf-autotable** for PDF export
- **SheetJS (xlsx)** for Excel export
- Plain CSS (no framework dependency)

## Local development

```bash
npm install
npm run dev
```

Dev server runs at `http://localhost:5173/`.

## Build

```bash
npm run build
```

Outputs static files to `dist/`.

## Deploying

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Wealth Analyzer: SIP/Goal/Lumpsum/STP/SWP + Retirement planning + stamp duty + exports + scenario comparison"
git branch -M main
git remote add origin https://github.com/<your-username>/wealth-analyzer.git
git push -u origin main
```

### 2. Deploy on Netlify
1. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project**.
2. Connect your GitHub account and select the `wealth-analyzer` repo.
3. Build settings are auto-detected from `netlify.toml`:
   - Build command: `npm run build`
   - Publish directory: `dist`
4. Click **Deploy site**. Netlify will give you a `*.netlify.app` URL; you can later attach a custom domain.

Every future `git push` to `main` will auto-redeploy.

### Alternative: drag-and-drop deploy
If you don't want to connect GitHub:
1. Run `npm run build` locally.
2. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
3. Drag the `dist/` folder onto the page. Done.

## Project structure

```
src/
├── App.jsx                          Tab shell (6 tabs)
├── App.css                          All styles (dark theme)
├── main.jsx                         React entry point
├── lib/
│   ├── finance.js                   All money math (pure functions, unit-tested)
│   ├── format.js                    INR / number formatters
│   └── export.js                    PDF / Excel export utilities
└── components/
    ├── SipCalculator.jsx            SIP + step-up + missed + top-ups
    ├── GoalSipCalculator.jsx        Required-SIP for a target corpus
    ├── LumpsumCalculator.jsx        FV + CAGR
    ├── StpCalculator.jsx            Systematic Transfer Plan
    ├── SwpCalculator.jsx            Systematic Withdrawal Plan
    ├── RetirementCalculator.jsx     Full retirement projection
    └── RetirementScenarioCompare.jsx  Side-by-side age comparison modal
```

## Roadmap (not yet built)
- Bank/broker statement upload & parsing (PDF/CSV) for portfolio insights
- XIRR for irregular cashflows
- Tax (LTCG/STCG, indexation) calculators
- Portfolio X-ray / overlap analysis
