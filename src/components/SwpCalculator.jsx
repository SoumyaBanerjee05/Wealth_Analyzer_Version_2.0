import { useMemo, useState } from 'react';
import { simulateSWP } from '../lib/finance';
import { formatINR } from '../lib/format';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';

export default function SwpCalculator() {
  const [frequency, setFrequency] = useState('monthly');
  const [mode, setMode] = useState('fixed');
  const [initialCorpus, setInitialCorpus] = useState('');
  const [withdrawalAmount, setWithdrawalAmount] = useState('');
  const [withdrawalPct, setWithdrawalPct] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('');
  const [periodValue, setPeriodValue] = useState('');
  const [periodUnit, setPeriodUnit] = useState('years');
  const [withdrawalTiming, setWithdrawalTiming] = useState('growth-then-withdrawal');

  const periodCount = useMemo(() => {
    const val = Number(periodValue) || 0;
    const daysTotal = { months: val * 30, years: val * 365 }[periodUnit];
    const perEventDays = { monthly: 30, quarterly: 91.25, yearly: 365 }[frequency];
    return Math.max(Math.round(daysTotal / perEventDays), 1);
  }, [periodValue, periodUnit, frequency]);

  const result = useMemo(() => {
    return simulateSWP({
      initialCorpus: Number(initialCorpus) || 0,
      annualReturnPct: Number(annualReturnPct) || 0,
      frequency,
      mode,
      withdrawalAmount: Number(withdrawalAmount) || 0,
      withdrawalPct: Number(withdrawalPct) || 0,
      periodCount,
      withdrawalTiming,
    });
  }, [initialCorpus, annualReturnPct, frequency, mode, withdrawalAmount, withdrawalPct, periodCount, withdrawalTiming]);

  const chartData = useMemo(() => {
    const step = Math.max(Math.ceil(result.schedule.length / 60), 1);
    return result.schedule
      .filter((row, idx) => idx % step === 0 || idx === result.schedule.length - 1)
      .map((row) => ({
        label: `P${row.period}`,
        Corpus: row.corpusBalance,
        Withdrawn: row.totalWithdrawn,
      }));
  }, [result]);

  return (
    <div className="calc-grid">
      <div className="panel">
        <h2>SWP Calculator</h2>

        <h3>Withdrawal Frequency</h3>
        <div className="toggle-row">
          {['monthly', 'quarterly', 'yearly'].map((f) => (
            <button key={f} className={frequency === f ? 'active' : ''} onClick={() => setFrequency(f)}>
              {f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <h3>Withdrawal Mode</h3>
        <div className="toggle-row">
          <button className={mode === 'fixed' ? 'active' : ''} onClick={() => setMode('fixed')}>
            Fixed Amount
          </button>
          <button className={mode === 'percentage' ? 'active' : ''} onClick={() => setMode('percentage')}>
            % of Corpus
          </button>
        </div>

        <div className="field">
          <label>Initial Corpus (₹)</label>
          <input type="number" value={initialCorpus} onChange={(e) => setInitialCorpus(e.target.value)} />
        </div>

        {mode === 'fixed' ? (
          <div className="field">
            <label>Withdrawal Amount per period (₹)</label>
            <input type="number" value={withdrawalAmount} onChange={(e) => setWithdrawalAmount(e.target.value)} />
          </div>
        ) : (
          <div className="field">
            <label>Withdrawal % of current corpus, per period</label>
            <input type="number" step="0.1" value={withdrawalPct} onChange={(e) => setWithdrawalPct(e.target.value)} />
          </div>
        )}

        <div className="field">
          <label>Expected Annual Return (%)</label>
          <input type="number" step="0.1" value={annualReturnPct} onChange={(e) => setAnnualReturnPct(e.target.value)} />
        </div>

        <h3>SWP Period</h3>
        <div className="field-row">
          <div className="field">
            <label>Value</label>
            <input type="number" value={periodValue} onChange={(e) => setPeriodValue(e.target.value)} />
          </div>
          <div className="field">
            <label>Unit</label>
            <select value={periodUnit} onChange={(e) => setPeriodUnit(e.target.value)}>
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          </div>
        </div>
        <p className="note">≈ {periodCount} {frequency} withdrawal events at the chosen frequency.</p>

        <h3>Withdrawal Timing within each period</h3>
        <div className="toggle-row">
          <button
            className={withdrawalTiming === 'growth-then-withdrawal' ? 'active' : ''}
            onClick={() => setWithdrawalTiming('growth-then-withdrawal')}
          >
            Growth, then Withdrawal
          </button>
          <button
            className={withdrawalTiming === 'withdrawal-then-growth' ? 'active' : ''}
            onClick={() => setWithdrawalTiming('withdrawal-then-growth')}
          >
            Withdrawal, then Growth
          </button>
        </div>
      </div>

      <div className="results-panel">
        <div className="summary-cards">
          <div className="summary-card accent">
            <div className="label">Final Corpus</div>
            <div className="value">{formatINR(result.summary.finalCorpus)}</div>
          </div>
          <div className="summary-card gain">
            <div className="label">Total Withdrawn</div>
            <div className="value">{formatINR(result.summary.totalWithdrawn)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Total Growth</div>
            <div className="value">{formatINR(result.summary.totalGrowth)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Corpus Status</div>
            <div className="value">{result.summary.exhaustedAtPeriod ? `Exhausted P${result.summary.exhaustedAtPeriod}` : 'Active'}</div>
          </div>
        </div>

        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a3142" />
              <XAxis dataKey="label" stroke="#93a0b4" fontSize={11} />
              <YAxis stroke="#93a0b4" fontSize={12} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
              <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ background: '#1c2230', border: '1px solid #2a3142' }} />
              <Legend />
              <Area type="monotone" dataKey="Corpus" stackId="1" stroke="#d4a24c" fill="#d4a24c33" />
              <Area type="monotone" dataKey="Withdrawn" stackId="2" stroke="#5cc8a8" fill="#5cc8a833" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Period-by-period schedule</h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Withdrawn</th>
                  <th>Total Withdrawn</th>
                  <th>Corpus Balance</th>
                  <th>Growth</th>
                </tr>
              </thead>
              <tbody>
                {result.schedule.map((row) => (
                  <tr key={row.period}>
                    <td>{row.period}</td>
                    <td>{formatINR(row.withdrawn)}</td>
                    <td>{formatINR(row.totalWithdrawn)}</td>
                    <td>{formatINR(row.corpusBalance)}</td>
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
