import { useMemo, useState } from 'react';
import { goalSIPDelayScenarios, standardDelayScenarios } from '../lib/finance';
import { formatINR } from '../lib/format';

export default function GoalSipCalculator() {
  const [targetAmount, setTargetAmount] = useState('');
  const [goalYears, setGoalYears] = useState('');
  const [goalExtraMonths, setGoalExtraMonths] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('');
  const [timing, setTiming] = useState('end');
  const [existingLumpsum, setExistingLumpsum] = useState('');
  const [customDelay, setCustomDelay] = useState('');

  const goalMonths = (Number(goalYears) || 0) * 12 + Number(goalExtraMonths || 0);

  const delayList = useMemo(() => {
    const base = standardDelayScenarios();
    const custom = parseInt(customDelay, 10);
    if (Number.isFinite(custom) && custom > 0 && !base.includes(custom)) {
      return [...base, custom].sort((a, b) => a - b);
    }
    return base;
  }, [customDelay]);

  const scenarios = useMemo(() => {
    return goalSIPDelayScenarios({
      targetAmount: Number(targetAmount) || 0,
      goalMonths,
      annualReturnPct: Number(annualReturnPct) || 0,
      timing,
      existingLumpsum: Number(existingLumpsum) || 0,
      delayScenariosMonths: delayList,
    });
  }, [targetAmount, goalMonths, annualReturnPct, timing, existingLumpsum, delayList]);

  function delayLabel(m) {
    if (m === 0) return 'Start today';
    if (m === 1) return 'Start next month';
    if (m < 12) return `Start after ${m} months`;
    const y = m / 12;
    return `Start after ${y} year${y > 1 ? 's' : ''}`;
  }

  return (
    <div className="calc-grid">
      <div className="panel">
        <h2>Goal-Based SIP Calculator</h2>

        <div className="field">
          <label>Target Amount (₹)</label>
          <input type="number" value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} />
        </div>

        <div className="field-row">
          <div className="field">
            <label>Goal Horizon (Years, from today)</label>
            <input type="number" value={goalYears} onChange={(e) => setGoalYears(e.target.value)} />
          </div>
          <div className="field">
            <label>+ Extra months</label>
            <input type="number" value={goalExtraMonths} onChange={(e) => setGoalExtraMonths(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>Expected Annual Return (%)</label>
          <input type="number" step="0.1" value={annualReturnPct} onChange={(e) => setAnnualReturnPct(e.target.value)} />
        </div>

        <div className="field">
          <label>Existing Lumpsum already invested today (₹, optional)</label>
          <input type="number" value={existingLumpsum} onChange={(e) => setExistingLumpsum(e.target.value)} />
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

        <div className="field">
          <label>Add a custom delay (months from today, optional)</label>
          <input type="number" value={customDelay} onChange={(e) => setCustomDelay(e.target.value)} placeholder="e.g. 9" />
        </div>

        <p className="note">
          The goal date stays fixed at {goalYears} years{goalExtraMonths ? ` ${goalExtraMonths} months` : ''} from today.
          Starting later means fewer SIP months before the goal date, so the required monthly amount rises.
        </p>
      </div>

      <div className="results-panel">
        <div className="panel scenario-table-wrap">
          <h3 style={{ marginTop: 0 }}>Required SIP by start date</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>SIP Months</th>
                <th>Required Monthly SIP</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s) => (
                <tr key={s.delayMonths}>
                  <td>{delayLabel(s.delayMonths)}</td>
                  <td>{s.contributionMonths}</td>
                  <td>{s.feasible ? formatINR(s.requiredInstallment) : 'Not feasible'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {existingLumpsum > 0 && (
          <div className="panel">
            <h3 style={{ marginTop: 0 }}>Existing lumpsum contribution</h3>
            <p className="note">
              Your existing {formatINR(existingLumpsum)} lumpsum, growing at {annualReturnPct}% p.a. for the full
              goal horizon, is projected to reach{' '}
              <strong>{formatINR(scenarios[0]?.lumpsumFutureValue)}</strong> on its own — reducing how much your SIP
              needs to cover.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
