import { useMemo, useState } from 'react';
import { lumpsumFutureValue, calculateCAGR, STAMP_DUTY_PCT_DISPLAY } from '../lib/finance';
import { formatINR, formatNumber } from '../lib/format';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';

export default function LumpsumCalculator() {
  const [mode, setMode] = useState('forecast'); // 'forecast' | 'cagr'

  // Forecast mode
  const [principal, setPrincipal] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('');
  const [years, setYears] = useState('');

  // CAGR mode
  const [presentValue, setPresentValue] = useState('');
  const [futureValueInput, setFutureValueInput] = useState('');
  const [cagrYears, setCagrYears] = useState('');

  // Advanced
  const [applyStampDutyFlag, setApplyStampDutyFlag] = useState(true);

  const forecast = useMemo(
    () => lumpsumFutureValue({ principal: Number(principal) || 0, annualReturnPct: Number(annualReturnPct) || 0, years: Number(years) || 0, applyStampDutyFlag }),
    [principal, annualReturnPct, years, applyStampDutyFlag]
  );

  const cagrResult = useMemo(
    () => calculateCAGR({ presentValue: Number(presentValue) || 0, futureValue: Number(futureValueInput) || 0, years: Number(cagrYears) || 0 }),
    [presentValue, futureValueInput, cagrYears]
  );

  const chartData = useMemo(() => {
    const data = [];
    const n = Math.max(Number(years) || 0, 1);
    for (let y = 0; y <= n; y++) {
      data.push({
        year: `Y${y}`,
        Value: Math.round(Number(principal) * Math.pow(1 + Number(annualReturnPct) / 100, y)),
      });
    }
    return data;
  }, [principal, annualReturnPct, years]);

  return (
    <div className="calc-grid">
      <div className="panel">
        <h2>Lumpsum &amp; CAGR Calculator</h2>
        <div className="toggle-row">
          <button className={mode === 'forecast' ? 'active' : ''} onClick={() => setMode('forecast')}>
            Forecast Future Value
          </button>
          <button className={mode === 'cagr' ? 'active' : ''} onClick={() => setMode('cagr')}>
            Calculate CAGR
          </button>
        </div>

        {mode === 'forecast' ? (
          <>
            <div className="field">
              <label>Principal Amount (₹)</label>
              <input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
            </div>
            <div className="field-row">
              <div className="field">
                <label>Expected Annual Return (%)</label>
                <input type="number" step="0.1" value={annualReturnPct} onChange={(e) => setAnnualReturnPct(e.target.value)} />
              </div>
              <div className="field">
                <label>Duration (Years)</label>
                <input type="number" value={years} onChange={(e) => setYears(e.target.value)} />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="field">
              <label>Present Value / Invested Amount (₹)</label>
              <input type="number" value={presentValue} onChange={(e) => setPresentValue(e.target.value)} />
            </div>
            <div className="field">
              <label>Current / Future Value (₹)</label>
              <input type="number" value={futureValueInput} onChange={(e) => setFutureValueInput(e.target.value)} />
            </div>
            <div className="field">
              <label>Holding Period (Years)</label>
              <input type="number" step="0.1" value={cagrYears} onChange={(e) => setCagrYears(e.target.value)} />
            </div>
          </>
        )}

        <h3>Advanced</h3>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={applyStampDutyFlag}
            onChange={(e) => setApplyStampDutyFlag(e.target.checked)}
            disabled={mode !== 'forecast'}
          />
          Apply stamp duty ({STAMP_DUTY_PCT_DISPLAY} on principal)
        </label>
        <p className="note">
          {mode === 'forecast'
            ? `SEBI mandates ${STAMP_DUTY_PCT_DISPLAY} stamp duty on lumpsum purchases. Toggle off to model a hypothetical "no stamp duty" scenario.`
            : 'Stamp duty is only relevant when forecasting a future purchase. CAGR back-solve ignores this toggle.'}
        </p>
      </div>

      <div className="results-panel">
        {mode === 'forecast' ? (
          <>
            <div className="summary-cards">
              <div className="summary-card">
                <div className="label">Invested Amount</div>
                <div className="value">{formatINR(principal)}</div>
              </div>
              <div className="summary-card">
                <div className="label">Stamp Duty ({STAMP_DUTY_PCT_DISPLAY})</div>
                <div className="value" style={{ color: 'var(--danger)', fontSize: 18 }}>{formatINR(forecast.stampDuty)}</div>
              </div>
              <div className="summary-card accent">
                <div className="label">Future Value</div>
                <div className="value">{formatINR(forecast.futureValue)}</div>
              </div>
              <div className="summary-card gain">
                <div className="label">Total Gains</div>
                <div className="value">{formatINR(forecast.totalGains)}</div>
              </div>
            </div>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a3142" />
                  <XAxis dataKey="year" stroke="#93a0b4" fontSize={12} />
                  <YAxis stroke="#93a0b4" fontSize={12} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
                  <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ background: '#1c2230', border: '1px solid #2a3142' }} />
                  <Line type="monotone" dataKey="Value" stroke="#d4a24c" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <div className="summary-cards">
            <div className="summary-card accent">
              <div className="label">CAGR</div>
              <div className="value">{cagrResult === null ? '—' : `${formatNumber(cagrResult)}%`}</div>
            </div>
            <div className="summary-card gain">
              <div className="label">Total Growth Multiple</div>
              <div className="value">
                {presentValue > 0 ? `${formatNumber(Number(futureValueInput) / Number(presentValue))}x` : '—'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
