import { useMemo, useState } from 'react';
import { simulateSTP, STAMP_DUTY_PCT_DISPLAY } from '../lib/finance';
import { formatINR } from '../lib/format';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';

const PERIOD_UNIT_TO_MULTIPLIER = { days: 1, weeks: 1, months: 1, years: 1 };

export default function StpCalculator() {
  const [frequency, setFrequency] = useState('monthly'); // daily | weekly | monthly
  const [mode, setMode] = useState('fixed'); // fixed | percentage
  const [sourceCorpus, setSourceCorpus] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferPct, setTransferPct] = useState('');
  const [sourceAnnualReturnPct, setSourceAnnualReturnPct] = useState('');
  const [targetAnnualReturnPct, setTargetAnnualReturnPct] = useState('');
  const [periodValue, setPeriodValue] = useState('');
  const [periodUnit, setPeriodUnit] = useState('months'); // days | weeks | months | years
  const [transferTiming, setTransferTiming] = useState('growth-then-transfer');

  // Advanced
  const [applyStampDutyFlag, setApplyStampDutyFlag] = useState(true);

  // Convert the chosen "period" (days/weeks/months/years) into the number of
  // transfer events, given the chosen STP frequency.
  const periodCount = useMemo(() => {
    const val = Number(periodValue) || 0;
    const daysTotal = { days: val, weeks: val * 7, months: val * 30, years: val * 365 }[periodUnit];
    const perEventDays = { daily: 1, weekly: 7, monthly: 30 }[frequency];
    return Math.max(Math.round(daysTotal / perEventDays), 1);
  }, [periodValue, periodUnit, frequency]);

  const result = useMemo(() => {
    return simulateSTP({
      frequency,
      mode,
      sourceCorpus: Number(sourceCorpus) || 0,
      transferAmount: Number(transferAmount) || 0,
      transferPct: Number(transferPct) || 0,
      sourceAnnualReturnPct: Number(sourceAnnualReturnPct) || 0,
      targetAnnualReturnPct: Number(targetAnnualReturnPct) || 0,
      periodCount,
      transferTiming,
      applyStampDutyFlag,
    });
  }, [frequency, mode, sourceCorpus, transferAmount, transferPct, sourceAnnualReturnPct, targetAnnualReturnPct, periodCount, transferTiming, applyStampDutyFlag]);

  const chartData = useMemo(() => {
    const step = Math.max(Math.ceil(result.schedule.length / 60), 1); // keep chart light for daily/long runs
    return result.schedule
      .filter((row, idx) => idx % step === 0 || idx === result.schedule.length - 1)
      .map((row) => ({
        label: `P${row.period}`,
        Source: row.sourceBalance,
        Target: row.targetBalance,
      }));
  }, [result]);

  return (
    <div className="calc-grid">
      <div className="panel">
        <h2>STP Calculator</h2>

        <h3>Frequency</h3>
        <div className="toggle-row">
          {['daily', 'weekly', 'monthly'].map((f) => (
            <button key={f} className={frequency === f ? 'active' : ''} onClick={() => setFrequency(f)}>
              {f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <h3>Transfer Mode</h3>
        <div className="toggle-row">
          <button className={mode === 'fixed' ? 'active' : ''} onClick={() => setMode('fixed')}>
            Fixed Amount
          </button>
          <button className={mode === 'percentage' ? 'active' : ''} onClick={() => setMode('percentage')}>
            % of Source Corpus
          </button>
        </div>

        <div className="field">
          <label>Source Corpus (₹)</label>
          <input type="number" value={sourceCorpus} onChange={(e) => setSourceCorpus(e.target.value)} />
        </div>

        {mode === 'fixed' ? (
          <div className="field">
            <label>Transfer Amount per period (₹)</label>
            <input type="number" value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} />
          </div>
        ) : (
          <div className="field">
            <label>Transfer % of current source balance, per period</label>
            <input type="number" step="0.1" value={transferPct} onChange={(e) => setTransferPct(e.target.value)} />
          </div>
        )}

        <div className="field-row">
          <div className="field">
            <label>Source Fund Annual Return (%)</label>
            <input type="number" step="0.1" value={sourceAnnualReturnPct} onChange={(e) => setSourceAnnualReturnPct(e.target.value)} />
          </div>
          <div className="field">
            <label>Target Fund Annual Return (%)</label>
            <input type="number" step="0.1" value={targetAnnualReturnPct} onChange={(e) => setTargetAnnualReturnPct(e.target.value)} />
          </div>
        </div>

        <h3>STP Period</h3>
        <div className="field-row">
          <div className="field">
            <label>Value</label>
            <input type="number" value={periodValue} onChange={(e) => setPeriodValue(e.target.value)} />
          </div>
          <div className="field">
            <label>Unit</label>
            <select value={periodUnit} onChange={(e) => setPeriodUnit(e.target.value)}>
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          </div>
        </div>
        <p className="note">≈ {periodCount} {frequency} transfer events at the chosen frequency.</p>

        <h3>Transfer Timing within each period</h3>
        <div className="toggle-row">
          <button
            className={transferTiming === 'growth-then-transfer' ? 'active' : ''}
            onClick={() => setTransferTiming('growth-then-transfer')}
          >
            Growth, then Transfer
          </button>
          <button
            className={transferTiming === 'transfer-then-growth' ? 'active' : ''}
            onClick={() => setTransferTiming('transfer-then-growth')}
          >
            Transfer, then Growth
          </button>
        </div>
        <p className="note">
          Both the source and target corpus earn returns every period. This toggle controls whether
          that period's growth is applied before or after the transfer leaves/lands. Stamp duty of
          {STAMP_DUTY_PCT_DISPLAY} is applied to each transfer (purchase into the target fund);
          only the net amount lands in the target fund.
        </p>

        <h3>Advanced</h3>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={applyStampDutyFlag}
            onChange={(e) => setApplyStampDutyFlag(e.target.checked)}
          />
          Apply stamp duty ({STAMP_DUTY_PCT_DISPLAY} on each transfer into target)
        </label>
        <p className="note">
          Toggle off to model a hypothetical "no stamp duty" scenario — useful for comparing
          frictional costs across high-frequency or long-duration STPs.
        </p>
      </div>

      <div className="results-panel">
        <div className="summary-cards">
          <div className="summary-card">
            <div className="label">Final Source Balance</div>
            <div className="value">{formatINR(result.summary.finalSourceBalance)}</div>
          </div>
          <div className="summary-card accent">
            <div className="label">Final Target Balance</div>
            <div className="value">{formatINR(result.summary.finalTargetBalance)}</div>
          </div>
          <div className="summary-card gain">
            <div className="label">Total Corpus</div>
            <div className="value">{formatINR(result.summary.totalCorpus)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Total Transferred</div>
            <div className="value">{formatINR(result.summary.totalTransferred)}</div>
          </div>
          <div className="summary-card">
            <div className="label">Stamp Duty ({STAMP_DUTY_PCT_DISPLAY})</div>
            <div className="value" style={{ color: 'var(--danger)', fontSize: 18 }}>{formatINR(result.summary.totalStampDuty)}</div>
          </div>
        </div>

        {result.summary.sourceExhaustedAtPeriod && (
          <div className="panel">
            <p className="note" style={{ color: '#e2685f' }}>
              Source corpus was exhausted at period {result.summary.sourceExhaustedAtPeriod}. No further transfers
              occurred after this point — remaining periods only show target fund growth.
            </p>
          </div>
        )}

        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a3142" />
              <XAxis dataKey="label" stroke="#93a0b4" fontSize={11} />
              <YAxis stroke="#93a0b4" fontSize={12} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
              <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ background: '#1c2230', border: '1px solid #2a3142' }} />
              <Legend />
              <Area type="monotone" dataKey="Source" stackId="1" stroke="#93a0b4" fill="#2a314266" />
              <Area type="monotone" dataKey="Target" stackId="2" stroke="#5cc8a8" fill="#5cc8a833" />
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
                  <th>Transferred</th>
                  <th>Stamp Duty</th>
                  <th>Source Balance</th>
                  <th>Target Balance</th>
                </tr>
              </thead>
              <tbody>
                {result.schedule.map((row) => (
                  <tr key={row.period}>
                    <td>{row.period}</td>
                    <td>{formatINR(row.transferred)}</td>
                    <td className="extra-cell">{formatINR(row.stampDuty)}</td>
                    <td>{formatINR(row.sourceBalance)}</td>
                    <td>{formatINR(row.targetBalance)}</td>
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
