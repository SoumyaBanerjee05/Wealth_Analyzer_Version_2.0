import { useMemo, useState } from 'react';
import {
  simulateRetirement,
  calculateBucketStrategy,
  retirementTimeline,
  retirementScenarios,
  STAMP_DUTY_PCT_DISPLAY,
} from '../lib/finance';
import {
  exportRetirementToPDF,
  exportRetirementToExcel,
} from '../lib/export';
import { formatINR, formatNumber } from '../lib/format';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  ReferenceLine,
} from 'recharts';
import RetirementScenarioCompare from './RetirementScenarioCompare';

export default function RetirementCalculator() {
  // Inputs matching the reference Google Sheet
  const [currentAge, setCurrentAge] = useState('35');
  const [retirementAge, setRetirementAge] = useState('60');
  const [lifeExpectancy, setLifeExpectancy] = useState('85');
  const [monthlyExpenseToday, setMonthlyExpenseToday] = useState('50000');
  const [inflationPct, setInflationPct] = useState('6');
  const [postRetReturnPct, setPostRetReturnPct] = useState('2');
  const [preRetReturnPct, setPreRetReturnPct] = useState('10');
  const [existingInvestments, setExistingInvestments] = useState('1500000');
  const [epfGratuityNps, setEpfGratuityNps] = useState('5000000');
  const [estateToLeave, setEstateToLeave] = useState('');

  // Advanced bucket-strategy knobs (collapsible)
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [bucket1Months, setBucket1Months] = useState('36');
  const [bucket3Pct, setBucket3Pct] = useState('20');
  const [bucket3GrowthPct, setBucket3GrowthPct] = useState('7');
  const [bucket2ReturnPct, setBucket2ReturnPct] = useState('2');

  // Stamp-duty override + scenario comparison + export status
  const [applyStampDutyFlag, setApplyStampDutyFlag] = useState(true);
  const [showScenarios, setShowScenarios] = useState(false);
  const [exportStatus, setExportStatus] = useState('');

  const result = useMemo(
    () =>
      simulateRetirement({
        currentAge: Number(currentAge) || 0,
        retirementAge: Number(retirementAge) || 0,
        lifeExpectancy: Number(lifeExpectancy) || 0,
        monthlyExpenseToday: Number(monthlyExpenseToday) || 0,
        inflationPct: Number(inflationPct) || 0,
        postRetReturnPct: Number(postRetReturnPct) || 0,
        preRetReturnPct: Number(preRetReturnPct) || 0,
        existingInvestments: Number(existingInvestments) || 0,
        epfGratuityNps: Number(epfGratuityNps) || 0,
        estateToLeave: Number(estateToLeave) || 0,
        applyStampDutyFlag,
      }),
    [currentAge, retirementAge, lifeExpectancy, monthlyExpenseToday, inflationPct,
     postRetReturnPct, preRetReturnPct, existingInvestments, epfGratuityNps, estateToLeave, applyStampDutyFlag]
  );

  const bucket = useMemo(
    () =>
      calculateBucketStrategy({
        corpusRequired: result.derived.corpusRequired,
        postRetMonthlyExpense: result.derived.postRetMonthlyExpense,
        yearsPostRet: result.derived.yearsPostRet,
        bucket1Months: Number(bucket1Months) || 36,
        bucket3Pct: Number(bucket3Pct) || 20,
        bucket3GrowthPct: Number(bucket3GrowthPct) || 7,
        bucket2ReturnPct: Number(bucket2ReturnPct) || 0,
      }),
    [result, bucket1Months, bucket3Pct, bucket3GrowthPct, bucket2ReturnPct]
  );

  const timeline = useMemo(
    () =>
      retirementTimeline({
        currentAge: Number(currentAge) || 0,
        retirementAge: Number(retirementAge) || 0,
        lifeExpectancy: Number(lifeExpectancy) || 0,
        monthlyExpenseToday: Number(monthlyExpenseToday) || 0,
        inflationPct: Number(inflationPct) || 0,
        postRetReturnPct: Number(postRetReturnPct) || 0,
        preRetReturnPct: Number(preRetReturnPct) || 0,
        existingInvestments: Number(existingInvestments) || 0,
        epfGratuityNps: Number(epfGratuityNps) || 0,
        sipRequired: result.derived.sipRequired,
        applyStampDutyFlag,
      }),
    [currentAge, retirementAge, lifeExpectancy, monthlyExpenseToday, inflationPct,
     postRetReturnPct, preRetReturnPct, existingInvestments, epfGratuityNps, result, applyStampDutyFlag]
  );

  const chartData = useMemo(
    () =>
      timeline.map((row) => ({
        age: `Age ${Math.round(row.age)}`,
        Corpus: row.corpusValue,
        Invested: row.phase === 'accumulation' ? row.invested : null,
        Withdrawn: row.phase === 'depletion' ? row.withdrawn : null,
      })),
    [timeline]
  );

  const feasible = result.derived.feasible && result.derived.sipRequired > 0;

  // Build the base-inputs object once for the scenario comparison
  const baseInputsForScenarios = useMemo(() => ({
    currentAge: Number(currentAge) || 0,
    lifeExpectancy: Number(lifeExpectancy) || 0,
    monthlyExpenseToday: Number(monthlyExpenseToday) || 0,
    inflationPct: Number(inflationPct) || 0,
    postRetReturnPct: Number(postRetReturnPct) || 0,
    preRetReturnPct: Number(preRetReturnPct) || 0,
    existingInvestments: Number(existingInvestments) || 0,
    epfGratuityNps: Number(epfGratuityNps) || 0,
    estateToLeave: Number(estateToLeave) || 0,
    applyStampDutyFlag,
  }), [currentAge, lifeExpectancy, monthlyExpenseToday, inflationPct, postRetReturnPct,
       preRetReturnPct, existingInvestments, epfGratuityNps, estateToLeave, applyStampDutyFlag]);

  // Default scenarios: 5y before, current, 5y after the chosen retirement age
  const defaultScenarioAges = useMemo(() => {
    const base = Number(retirementAge) || 60;
    return [base - 5, base, base + 5].filter((a) => a > (Number(currentAge) || 0));
  }, [retirementAge, currentAge]);

  function handleExportPDF() {
    try {
      const fn = exportRetirementToPDF({
        inputs: result.inputs,
        derived: result.derived,
        bucket,
        timeline,
      });
      setExportStatus(`Saved ${fn}`);
    } catch (e) {
      setExportStatus(`PDF export failed: ${e.message}`);
    }
    setTimeout(() => setExportStatus(''), 6000);
  }

  function handleExportExcel() {
    try {
      const fn = exportRetirementToExcel({
        inputs: result.inputs,
        derived: result.derived,
        bucket,
        timeline,
      });
      setExportStatus(`Saved ${fn}`);
    } catch (e) {
      setExportStatus(`Excel export failed: ${e.message}`);
    }
    setTimeout(() => setExportStatus(''), 6000);
  }

  return (
    <div className="calc-grid">
      {/* ------------------------------------------------------------------ */}
      {/* INPUT PANEL                                                       */}
      {/* ------------------------------------------------------------------ */}
      <div className="panel">
        <h2>Retirement Planning</h2>
        <p className="note" style={{ marginBottom: 14 }}>
          Modeled on the reference sheet: project corpus required at retirement,
          solve for the monthly SIP needed to get there, and visualise a
          three-bucket post-retirement allocation strategy.
        </p>

        <h3>Your Profile</h3>
        <div className="field-row">
          <div className="field">
            <label>Current Age</label>
            <input type="number" value={currentAge} onChange={(e) => setCurrentAge(e.target.value)} />
          </div>
          <div className="field">
            <label>Retirement Age</label>
            <input type="number" value={retirementAge} onChange={(e) => setRetirementAge(e.target.value)} />
          </div>
          <div className="field">
            <label>Life Expectancy</label>
            <input type="number" value={lifeExpectancy} onChange={(e) => setLifeExpectancy(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>Monthly Expenses Today (₹, excluding EMI)</label>
          <input type="number" value={monthlyExpenseToday} onChange={(e) => setMonthlyExpenseToday(e.target.value)} />
        </div>

        <h3>Assumptions</h3>
        <div className="field-row">
          <div className="field">
            <label>Inflation Rate (%)</label>
            <input type="number" step="0.1" value={inflationPct} onChange={(e) => setInflationPct(e.target.value)} />
          </div>
          <div className="field">
            <label>Post-Ret Return (%)</label>
            <input type="number" step="0.1" value={postRetReturnPct} onChange={(e) => setPostRetReturnPct(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Pre-Ret Return (%) — accumulation phase</label>
          <input type="number" step="0.1" value={preRetReturnPct} onChange={(e) => setPreRetReturnPct(e.target.value)} />
        </div>
        <p className="note">
          Post-ret return is assumed low (2%) because rates typically fall over
          time and a retired portfolio skews fixed-income. Pre-ret return is your
          accumulating portfolio's expected CAGR (10% if equity-heavy).
        </p>

        <h3>Existing Resources</h3>
        <div className="field-row">
          <div className="field">
            <label>Existing Investments (₹)</label>
            <input type="number" value={existingInvestments} onChange={(e) => setExistingInvestments(e.target.value)} />
          </div>
          <div className="field">
            <label>EPF / Gratuity / NPS expected at retirement (₹)</label>
            <input type="number" value={epfGratuityNps} onChange={(e) => setEpfGratuityNps(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>Estate to leave behind (₹, optional)</label>
          <input type="number" value={estateToLeave} onChange={(e) => setEstateToLeave(e.target.value)} placeholder="0" />
        </div>

        <h3>Bucket Strategy Tuning (optional)</h3>
        <label className="checkbox-row">
          <input type="checkbox" checked={showAdvanced} onChange={(e) => setShowAdvanced(e.target.checked)} />
          Customize bucket allocation
        </label>
        {showAdvanced && (
          <div className="field-row" style={{ flexWrap: 'wrap' }}>
            <div className="field">
              <label>Bucket 1 — months of expense</label>
              <input type="number" value={bucket1Months} onChange={(e) => setBucket1Months(e.target.value)} />
            </div>
            <div className="field">
              <label>Bucket 3 — % of corpus</label>
              <input type="number" value={bucket3Pct} onChange={(e) => setBucket3Pct(e.target.value)} />
            </div>
            <div className="field">
              <label>Bucket 3 growth (% p.a.)</label>
              <input type="number" step="0.1" value={bucket3GrowthPct} onChange={(e) => setBucket3GrowthPct(e.target.value)} />
            </div>
            <div className="field">
              <label>Bucket 2 return (% p.a.)</label>
              <input type="number" step="0.1" value={bucket2ReturnPct} onChange={(e) => setBucket2ReturnPct(e.target.value)} />
            </div>
          </div>
        )}

        <h3>Advanced</h3>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={applyStampDutyFlag}
            onChange={(e) => setApplyStampDutyFlag(e.target.checked)}
          />
          Apply stamp duty ({STAMP_DUTY_PCT_DISPLAY} on each SIP installment)
        </label>
        <p className="note">
          SEBI mandates {STAMP_DUTY_PCT_DISPLAY} stamp duty on every mutual-fund purchase.
          Toggle off to model a hypothetical "no stamp duty" scenario. With stamp
          duty on, the required SIP is grossed up so the net-of-duty amount still
          hits the corpus target.
        </p>

        <h3>Export & Compare</h3>
        <div className="action-row">
          <button className="action-btn" onClick={handleExportPDF}>
            ⬇ Export PDF
          </button>
          <button className="action-btn" onClick={handleExportExcel}>
            ⬇ Export Excel
          </button>
          <button
            className="action-btn accent"
            onClick={() => setShowScenarios(true)}
          >
            ⚖ Compare Retirement Ages
          </button>
        </div>
        {exportStatus && (
          <p className="note" style={{ color: 'var(--accent-2)' }}>{exportStatus}</p>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* RESULTS PANEL                                                     */}
      {/* ------------------------------------------------------------------ */}
      <div className="results-panel">
        {/* Hero summary card */}
        <div className={`retirement-hero ${feasible ? '' : 'surplus'}`}>
          <div className="hero-label">
            {feasible ? 'Required Monthly SIP' : 'You are over-funded'}
          </div>
          <div className="hero-value">
            {feasible
              ? formatINR(result.derived.sipRequired)
              : `Surplus ${formatINR(result.derived.surplus)} at retirement`}
          </div>
          <div className="hero-sub">
            {feasible ? (
              <>
                for next <strong>{result.derived.yearsToRetire} years</strong> ({result.derived.monthsToRetire} months)
                {' '}at <strong>{preRetReturnPct}%</strong> p.a. — including {STAMP_DUTY_PCT_DISPLAY} stamp duty on every SIP installment.
              </>
            ) : (
              <>Your existing investments + EPF/NPS already exceed the corpus required. No additional SIP needed.</>
            )}
          </div>
        </div>

        {/* Top-line summary cards */}
        <div className="summary-cards">
          <div className="summary-card">
            <div className="label">Post-Ret Monthly Expense</div>
            <div className="value">{formatINR(result.derived.postRetMonthlyExpense)}</div>
            <div className="sub-note">today's ₹{formatNumber(monthlyExpenseToday || 0, 0)} inflated at {inflationPct}% for {result.derived.yearsToRetire}y</div>
          </div>
          <div className="summary-card accent">
            <div className="label">Corpus Required</div>
            <div className="value">{formatINR(result.derived.corpusRequired)}</div>
            <div className="sub-note">at age {retirementAge}, to last till age {lifeExpectancy}</div>
          </div>
          <div className="summary-card">
            <div className="label">Existing FV at retirement</div>
            <div className="value">{formatINR(result.derived.existingFV)}</div>
            <div className="sub-note">{formatINR(existingInvestments)} grown at {preRetReturnPct}% for {result.derived.yearsToRetire}y</div>
          </div>
          <div className="summary-card">
            <div className="label">EPF / Gratuity / NPS</div>
            <div className="value">{formatINR(result.derived.epfFV)}</div>
            <div className="sub-note">lump sum expected at retirement</div>
          </div>
          <div className="summary-card gain">
            <div className="label">Gap to fill via SIP</div>
            <div className="value">{formatINR(Math.max(result.derived.gap, 0))}</div>
            <div className="sub-note">corpus − existing FV − EPF/NPS</div>
          </div>
        </div>

        {/* Bucket strategy */}
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Bucket Strategy at Retirement</h3>
          <p className="note" style={{ marginBottom: 14 }}>
            Split the corpus into three buckets so the first few years of expense
            are insulated from market volatility, while a long-horizon equity
            bucket keeps compounding.
          </p>
          <div className="bucket-grid">
            <div className="bucket-card bucket-1">
              <div className="bucket-label">Bucket 1</div>
              <div className="bucket-amount">{formatINR(bucket.bucket1)}</div>
              <div className="bucket-meta">
                {bucket1Months} months of expense · Arbitrage fund
              </div>
              <div className="bucket-note">Cash cushion — no market risk, no growth assumption</div>
            </div>
            <div className="bucket-card bucket-2">
              <div className="bucket-label">Bucket 2</div>
              <div className="bucket-amount">{formatINR(bucket.bucket2)}</div>
              <div className="bucket-meta">
                Will last <strong>{Number.isFinite(bucket.bucket2WillLastYears) ? `${bucket.bucket2WillLastYears} yrs` : 'forever'}</strong> · Debt/Balanced
              </div>
              <div className="bucket-note">
                Withdraws the monthly expense at {bucket.bucket2ReturnPct}% p.a. — depletes in ~{bucket.bucket2WillLastYears.toFixed(1)} years
              </div>
            </div>
            <div className="bucket-card bucket-3">
              <div className="bucket-label">Bucket 3</div>
              <div className="bucket-amount">{formatINR(bucket.bucket3)}</div>
              <div className="bucket-meta">
                Will become <strong>{formatINR(bucket.bucket3FV)}</strong> · Equity growth
              </div>
              <div className="bucket-note">
                {bucket3Pct}% of corpus, untouched, compounded at {bucket3GrowthPct}% for {result.derived.yearsPostRet}y
              </div>
            </div>
          </div>
        </div>

        {/* Timeline chart */}
        <div className="chart-box" style={{ height: 380 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a3142" />
              <XAxis dataKey="age" stroke="#93a0b4" fontSize={11} />
              <YAxis
                stroke="#93a0b4"
                fontSize={11}
                tickFormatter={(v) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : `${(v / 1e5).toFixed(0)}L`)}
              />
              <Tooltip
                formatter={(v) => (v == null ? '—' : formatINR(v))}
                contentStyle={{ background: '#1c2230', border: '1px solid #2a3142' }}
              />
              <Legend />
              <ReferenceLine
                x={`Age ${Number(retirementAge)}`}
                stroke="#d4a24c"
                strokeDasharray="4 4"
                label={{ value: 'Retire', position: 'top', fill: '#d4a24c', fontSize: 11 }}
              />
              <Area type="monotone" dataKey="Corpus" stackId="1" stroke="#d4a24c" fill="#d4a24c33" name="Corpus Value" />
              <Area type="monotone" dataKey="Invested" stackId="2" stroke="#93a0b4" fill="#2a314266" name="Total Invested" />
              <Area type="monotone" dataKey="Withdrawn" stackId="3" stroke="#5cc8a8" fill="#5cc8a833" name="Total Withdrawn" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Timeline table */}
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Year-by-year projection</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Age</th>
                  <th>Phase</th>
                  <th>Corpus</th>
                  <th>Invested</th>
                  <th>Withdrawn</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((row, idx) => (
                  <tr
                    key={idx}
                    className={row.phase === 'retirement' ? 'extra-cell' : ''}
                  >
                    <td>{Math.round(row.age)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{row.phase}</td>
                    <td>{formatINR(row.corpusValue)}</td>
                    <td>{row.invested > 0 ? formatINR(row.invested) : '—'}</td>
                    <td>{row.withdrawn > 0 ? formatINR(row.withdrawn) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Scenario comparison modal */}
      {showScenarios && (
        <RetirementScenarioCompare
          baseInputs={baseInputsForScenarios}
          defaultAges={defaultScenarioAges}
          currentRetirementAge={Number(retirementAge) || 60}
          onClose={() => setShowScenarios(false)}
        />
      )}
    </div>
  );
}
