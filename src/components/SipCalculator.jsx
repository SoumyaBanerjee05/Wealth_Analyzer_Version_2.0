import { useMemo, useState } from 'react';
import { simulateSIP, STAMP_DUTY_PCT_DISPLAY } from '../lib/finance';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { formatINR } from '../lib/format';

export default function SipCalculator() {
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('');
  const [years, setYears] = useState('');
  const [extraMonths, setExtraMonths] = useState('');
  const [timing, setTiming] = useState('end'); // 'start' | 'end'

  const [stepUpEnabled, setStepUpEnabled] = useState(false);
  const [stepUpMode, setStepUpMode] = useState('percentage'); // 'percentage' | 'amount'
  const [stepUpPct, setStepUpPct] = useState('');
  const [stepUpAmount, setStepUpAmount] = useState('');
  const [stepUpEveryMonths, setStepUpEveryMonths] = useState('');

  const [missedEnabled, setMissedEnabled] = useState(false);
  const [missedMonthsText, setMissedMonthsText] = useState('');

  const [additionalPurchases, setAdditionalPurchases] = useState([]); // {month, amount}
  const [applyStampDutyFlag, setApplyStampDutyFlag] = useState(true);

  const months = (Number(years) || 0) * 12 + Number(extraMonths || 0);

  const missedMonths = useMemo(() => {
    if (!missedEnabled || !missedMonthsText.trim()) return [];
    return missedMonthsText
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0);
  }, [missedEnabled, missedMonthsText]);

  const result = useMemo(() => {
    return simulateSIP({
      monthlyAmount: Number(monthlyAmount) || 0,
      annualReturnPct: Number(annualReturnPct) || 0,
      months: Math.max(months, 1),
      timing,
      stepUpPct: stepUpEnabled && stepUpMode === 'percentage' ? Number(stepUpPct) || 0 : 0,
      stepUpAmount: stepUpEnabled && stepUpMode === 'amount' ? Number(stepUpAmount) || 0 : 0,
      stepUpEveryMonths: Number(stepUpEveryMonths) || 12,
      missedMonths,
      additionalPurchases: additionalPurchases.filter((a) => a.month && a.amount),
      applyStampDutyFlag,
    });
  }, [monthlyAmount, annualReturnPct, months, timing, stepUpEnabled, stepUpMode, stepUpPct, stepUpAmount, stepUpEveryMonths, missedMonths, additionalPurchases, applyStampDutyFlag]);

  const totalAdditionalPurchases = useMemo(() => {
    return result.schedule.reduce((sum, row) => sum + (Number(row.additionalPurchase) || 0), 0);
  }, [result]);

  const chartData = useMemo(() => {
    // Sample yearly points to keep chart readable for long durations
    return result.schedule
      .filter((row) => row.month % 12 === 0 || row.month === result.schedule.length)
      .map((row) => ({
        label: `Y${Math.ceil(row.month / 12)}`,
        Invested: row.totalInvested,
        Corpus: row.corpusValue,
      }));
  }, [result]);

  function addPurchaseRow() {
    setAdditionalPurchases((prev) => [...prev, { month: '', amount: '' }]);
  }
  function updatePurchaseRow(idx, key, value) {
    setAdditionalPurchases((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: value } : row)));
  }
  function removePurchaseRow(idx) {
    setAdditionalPurchases((prev) => prev.filter((_, i) => i !== idx));
  }

  return (
    <div className="calc-grid">
      <div className="panel">
        <h2>SIP / Step-up SIP / Missed Installments</h2>

        <div className="field">
          <label>Monthly SIP Amount (₹)</label>
          <input type="number" value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value)} />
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

        <div className="field">
          <label>+ Extra months</label>
          <input type="number" value={extraMonths} onChange={(e) => setExtraMonths(e.target.value)} />
        </div>

        <h3>Installment Timing</h3>
        <div className="toggle-row">
          <button className={timing === 'start' ? 'active' : ''} onClick={() => setTiming('start')}>
            Start of month
          </button>
          <button className={timing === 'end' ? 'active' : ''} onClick={() => setTiming('end')}>
            End of month
          </button>
        </div>
        <p className="note">
          Start-of-month installments grow for the full month; end-of-month installments are
          invested after that month's growth — so results differ even with identical inputs.
          Stamp duty of {STAMP_DUTY_PCT_DISPLAY} is applied to every SIP installment and additional
          purchase (per SEBI norms); only the net amount actually compounds.
        </p>

        <h3>Step-up SIP</h3>
        <label className="checkbox-row">
          <input type="checkbox" checked={stepUpEnabled} onChange={(e) => setStepUpEnabled(e.target.checked)} />
          Enable annual step-up
        </label>
        {stepUpEnabled && (
          <>
            <div className="toggle-row">
              <button className={stepUpMode === 'percentage' ? 'active' : ''} onClick={() => setStepUpMode('percentage')}>
                Step-up by %
              </button>
              <button className={stepUpMode === 'amount' ? 'active' : ''} onClick={() => setStepUpMode('amount')}>
                Step-up by Amount
              </button>
            </div>
            <div className="field-row">
              {stepUpMode === 'percentage' ? (
                <div className="field">
                  <label>Step-up (%)</label>
                  <input type="number" value={stepUpPct} onChange={(e) => setStepUpPct(e.target.value)} />
                </div>
              ) : (
                <div className="field">
                  <label>Step-up Amount (₹)</label>
                  <input type="number" value={stepUpAmount} onChange={(e) => setStepUpAmount(e.target.value)} />
                </div>
              )}
              <div className="field">
                <label>Every (months)</label>
                <input type="number" value={stepUpEveryMonths} onChange={(e) => setStepUpEveryMonths(e.target.value)} />
              </div>
            </div>
          </>
        )}

        <h3>Missed Installments / Pause</h3>
        <label className="checkbox-row">
          <input type="checkbox" checked={missedEnabled} onChange={(e) => setMissedEnabled(e.target.checked)} />
          Mark specific months as missed
        </label>
        {missedEnabled && (
          <div className="field">
            <label>Missed month numbers (comma separated, e.g. 5,6,13)</label>
            <input type="text" value={missedMonthsText} onChange={(e) => setMissedMonthsText(e.target.value)} placeholder="5,6,13" />
          </div>
        )}

        <h3>Additional Purchases (lumpsum top-ups)</h3>
        <div className="list-editor">
          {additionalPurchases.map((row, idx) => (
            <div className="row" key={idx}>
              <input
                type="number"
                placeholder="Month #"
                value={row.month}
                onChange={(e) => updatePurchaseRow(idx, 'month', e.target.value)}
              />
              <input
                type="number"
                placeholder="Amount ₹"
                value={row.amount}
                onChange={(e) => updatePurchaseRow(idx, 'amount', e.target.value)}
              />
              <button className="btn-small" onClick={() => removePurchaseRow(idx)}>✕</button>
            </div>
          ))}
          <button className="btn-link" onClick={addPurchaseRow}>+ Add additional purchase</button>
        </div>

        <h3>Advanced</h3>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={applyStampDutyFlag}
            onChange={(e) => setApplyStampDutyFlag(e.target.checked)}
          />
          Apply stamp duty ({STAMP_DUTY_PCT_DISPLAY} on each purchase)
        </label>
        <p className="note">
          SEBI mandates a {STAMP_DUTY_PCT_DISPLAY} stamp duty on every mutual-fund purchase.
          Toggle off to model a hypothetical "no stamp duty" scenario — useful for
          comparing frictional costs across long horizons.
        </p>
      </div>

      <div className="results-panel">
        <div className="summary-cards">
          <div className="summary-card">
            <div className="label">Total Invested</div>
            <div className="value">{formatINR(result.summary.totalInvested)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Stamp Duty ({STAMP_DUTY_PCT_DISPLAY})</div>
            <div className="value" style={{ color: 'var(--danger)', fontSize: 18 }}>{formatINR(result.summary.totalStampDuty)}</div>
          </div>
          <div className="summary-card accent">
            <div className="label">Final Corpus</div>
            <div className="value">{formatINR(result.summary.finalCorpus)}</div>
          </div>
          <div className="summary-card gain">
            <div className="label">Total Gains</div>
            <div className="value">{formatINR(result.summary.totalGains)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Absolute Return</div>
            <div className="value">{result.summary.absoluteReturnPct}%</div>
          </div>
          <div className="summary-card">
            <div className="label">Additional Purchases</div>
            <div className="value">{formatINR(totalAdditionalPurchases)}</div>
          </div>
        </div>

        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a3142" />
              <XAxis dataKey="label" stroke="#93a0b4" fontSize={12} />
              <YAxis stroke="#93a0b4" fontSize={12} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
              <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ background: '#1c2230', border: '1px solid #2a3142' }} />
              <Legend />
              <Area type="monotone" dataKey="Invested" stackId="1" stroke="#93a0b4" fill="#2a3142" />
              <Area type="monotone" dataKey="Corpus" stackId="2" stroke="#d4a24c" fill="#d4a24c33" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Month-by-month schedule</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Installment</th>
                  <th>Stamp Duty</th>
                  <th>Extra</th>
                  <th>Total Invested</th>
                  <th>Corpus Value</th>
                  <th>Gains</th>
                </tr>
              </thead>
              <tbody>
                {result.schedule.map((row) => (
                  <tr key={row.month} className={row.missed ? 'missed-row' : ''}>
                    <td>{row.month}{row.missed ? ' (missed)' : ''}</td>
                    <td>{formatINR(row.installment)}</td>
                    <td className="extra-cell">{formatINR(row.stampDuty)}</td>
                    <td className={row.additionalPurchase ? 'extra-cell' : ''}>{formatINR(row.additionalPurchase)}</td>
                    <td>{formatINR(row.totalInvested)}</td>
                    <td>{formatINR(row.corpusValue)}</td>
                    <td>{formatINR(row.gains)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
