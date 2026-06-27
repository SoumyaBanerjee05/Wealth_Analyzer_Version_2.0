import { useMemo, useState, useEffect } from 'react';
import { retirementScenarios, STAMP_DUTY_PCT_DISPLAY } from '../lib/finance';
import { exportScenariosToPDF, exportScenariosToExcel } from '../lib/export';
import { formatINR } from '../lib/format';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';

const COLORS = ['#d4a24c', '#5cc8a8', '#6b9bd1', '#e2685f', '#c084fc'];

export default function RetirementScenarioCompare({
  baseInputs,
  defaultAges = [55, 60, 65],
  currentRetirementAge,
  onClose,
}) {
  const [agesText, setAgesText] = useState(defaultAges.join(', '));
  const [exportStatus, setExportStatus] = useState('');

  const ages = useMemo(() => {
    return agesText
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > (baseInputs.currentAge || 0))
      .sort((a, b) => a - b)
      .slice(0, 6); // cap at 6 scenarios for readability
  }, [agesText, baseInputs.currentAge]);

  const scenarios = useMemo(() => {
    if (ages.length === 0) return [];
    return retirementScenarios(baseInputs, ages);
  }, [baseInputs, ages]);

  // Build a per-year corpus comparison chart
  // Each scenario has its own timeline; align by age and sample at year boundaries
  const comparisonChartData = useMemo(() => {
    if (scenarios.length === 0) return [];
    // For each scenario, build a map age -> corpus
    const scenarioMaps = scenarios.map((s) => {
      // Re-run timeline per scenario using its own sipRequired
      // (we can't import retirementTimeline here cleanly without circular ref, so
      //  we re-implement a minimal version inline)
      const timeline = buildTimelineLocal({ ...baseInputs, retirementAge: s.retirementAge }, s.derived.sipRequired);
      return { retirementAge: s.retirementAge, map: new Map(timeline.map((r) => [Math.round(r.age), r.corpusValue])) };
    });
    // Find common age range
    const minAge = Math.min(...scenarioMaps.map((s) => Math.min(...s.map.keys())));
    const maxAge = Math.max(...scenarioMaps.map((s) => Math.max(...s.map.keys())));
    const rows = [];
    for (let age = minAge; age <= maxAge; age++) {
      const row = { age: `Age ${age}` };
      scenarioMaps.forEach((s, idx) => {
        row[`Retire@${s.retirementAge}`] = s.map.has(age) ? s.map.get(age) : null;
      });
      rows.push(row);
    }
    return rows;
  }, [scenarios, baseInputs]);

  // Determine the "winner" — scenario with lowest total out-of-pocket (SIP × months)
  const winner = useMemo(() => {
    if (scenarios.length === 0) return null;
    const candidates = scenarios
      .filter((s) => s.derived.feasible && s.derived.sipRequired > 0)
      .map((s) => ({
        ...s,
        totalOutOfPocket: s.derived.sipRequired * s.derived.monthsToRetire,
      }));
    if (candidates.length === 0) return null;
    return candidates.reduce((min, s) => (s.totalOutOfPocket < min.totalOutOfPocket ? s : min));
  }, [scenarios]);

  // Close on ESC
  useEffect(() => {
    function handler(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  function handleExportPDF() {
    try {
      const fn = exportScenariosToPDF({ scenarios, baseInputs });
      setExportStatus(`Saved ${fn}`);
    } catch (e) {
      setExportStatus(`PDF export failed: ${e.message}`);
    }
    setTimeout(() => setExportStatus(''), 6000);
  }

  function handleExportExcel() {
    try {
      const fn = exportScenariosToExcel({ scenarios, baseInputs });
      setExportStatus(`Saved ${fn}`);
    } catch (e) {
      setExportStatus(`Excel export failed: ${e.message}`);
    }
    setTimeout(() => setExportStatus(''), 6000);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content scenario-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Retirement Age Scenario Comparison</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="modal-body">
          <p className="note" style={{ marginBottom: 14 }}>
            Compare how retiring at different ages changes the corpus required, the monthly SIP
            needed, and the total out-of-pocket. All other inputs are held constant from your
            retirement form. The current scenario (retire at {currentRetirementAge}) is included
            by default — adjust the ages below to compare other points.
          </p>

          <div className="field">
            <label>Retirement ages to compare (comma-separated, max 6)</label>
            <input
              type="text"
              value={agesText}
              onChange={(e) => setAgesText(e.target.value)}
              placeholder="55, 60, 65"
            />
          </div>

          {scenarios.length === 0 ? (
            <p className="note" style={{ color: 'var(--danger)' }}>
              Please enter at least one valid retirement age greater than current age ({baseInputs.currentAge}).
            </p>
          ) : (
            <>
              {winner && (
                <div className="winner-card">
                  <div className="winner-label">Lowest total out-of-pocket</div>
                  <div className="winner-value">Retire at {winner.retirementAge}</div>
                  <div className="winner-meta">
                    SIP {formatINR(winner.derived.sipRequired)}/mo × {winner.derived.monthsToRetire} months
                    {' '}= <strong>{formatINR(winner.totalOutOfPocket)}</strong> total contributions.
                    {' '}Corpus target: {formatINR(winner.derived.corpusRequired)}.
                  </div>
                </div>
              )}

              <div className="table-scroll" style={{ maxHeight: 380, marginTop: 14 }}>
                <table className="data-table scenario-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      {scenarios.map((s, idx) => (
                        <th
                          key={s.retirementAge}
                          style={{
                            color: s.retirementAge === currentRetirementAge ? COLORS[idx % COLORS.length] : undefined,
                            borderBottom: s.retirementAge === currentRetirementAge ? `2px solid ${COLORS[idx % COLORS.length]}` : undefined,
                          }}
                        >
                          Retire @ {s.retirementAge}
                          {s.retirementAge === currentRetirementAge && ' (current)'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Years to retire</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{s.derived.yearsToRetire}y</td>)}
                    </tr>
                    <tr>
                      <td>Years post-retire</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{s.derived.yearsPostRet}y</td>)}
                    </tr>
                    <tr>
                      <td>Post-ret monthly expense</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(s.derived.postRetMonthlyExpense)}</td>)}
                    </tr>
                    <tr>
                      <td>Corpus required</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(s.derived.corpusRequired)}</td>)}
                    </tr>
                    <tr>
                      <td>Existing FV</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(s.derived.existingFV)}</td>)}
                    </tr>
                    <tr>
                      <td>EPF / NPS</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(s.derived.epfFV)}</td>)}
                    </tr>
                    <tr>
                      <td>Gap to fill</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(Math.max(s.derived.gap, 0))}</td>)}
                    </tr>
                    <tr className="highlight-row">
                      <td>Required monthly SIP</td>
                      {scenarios.map((s) => (
                        <td key={s.retirementAge}>
                          {s.derived.feasible && s.derived.sipRequired > 0
                            ? formatINR(s.derived.sipRequired)
                            : 'Over-funded'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Total out-of-pocket</td>
                      {scenarios.map((s) => (
                        <td key={s.retirementAge}>
                          {s.derived.feasible && s.derived.sipRequired > 0
                            ? formatINR(s.derived.sipRequired * s.derived.monthsToRetire)
                            : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Stamp duty paid</td>
                      {scenarios.map((s) => <td key={s.retirementAge}>{formatINR(s.derived.totalStampDuty)}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="chart-box" style={{ height: 320, marginTop: 14 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={comparisonChartData}>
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
                    {scenarios.map((s, idx) => (
                      <Line
                        key={s.retirementAge}
                        type="monotone"
                        dataKey={`Retire@${s.retirementAge}`}
                        stroke={COLORS[idx % COLORS.length]}
                        strokeWidth={s.retirementAge === currentRetirementAge ? 3 : 2}
                        dot={false}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="action-row" style={{ marginTop: 14 }}>
                <button className="action-btn" onClick={handleExportPDF}>⬇ Export PDF</button>
                <button className="action-btn" onClick={handleExportExcel}>⬇ Export Excel</button>
              </div>
              {exportStatus && (
                <p className="note" style={{ color: 'var(--accent-2)' }}>{exportStatus}</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Local minimal timeline re-implementation (avoids importing retirementTimeline
// from finance.js which would create a duplicate computation but keeps this
// component self-contained for the comparison chart).
// NOTE: This MUST match the algorithm in retirementTimeline.
function buildTimelineLocal(inputs, sipRequired) {
  const {
    currentAge, retirementAge, lifeExpectancy, monthlyExpenseToday,
    inflationPct = 6, postRetReturnPct = 2, preRetReturnPct = 10,
    existingInvestments = 0, epfGratuityNps = 0, applyStampDutyFlag = true,
  } = inputs;

  const rows = [];
  const yearsToRetire = Math.max(Number(retirementAge) - Number(currentAge), 0);
  const yearsPostRet = Math.max(Number(lifeExpectancy) - Number(retirementAge), 0);
  const iPre = (1 + Number(preRetReturnPct) / 100) ** (1 / 12) - 1;
  const iPost = (1 + Number(postRetReturnPct) / 100) ** (1 / 12) - 1;
  const sip = Number(sipRequired) || 0;

  let corpus = Number(existingInvestments) || 0;
  let totalInvested = Number(existingInvestments) || 0;

  rows.push({
    age: Number(currentAge),
    corpusValue: Math.round(corpus * 100) / 100,
    invested: Math.round(totalInvested * 100) / 100,
    withdrawn: 0,
    phase: 'accumulation',
  });

  for (let m = 1; m <= yearsToRetire * 12; m++) {
    corpus *= 1 + iPre;
    const sipNet = applyStampDutyFlag ? sip * (1 - 0.00005) : sip;
    corpus += sipNet;
    totalInvested += sip;
    if (m % 12 === 0) {
      rows.push({
        age: Number(currentAge) + m / 12,
        corpusValue: Math.round(corpus * 100) / 100,
        invested: Math.round(totalInvested * 100) / 100,
        withdrawn: 0,
        phase: 'accumulation',
      });
    }
  }
  corpus += Number(epfGratuityNps) || 0;
  rows.push({
    age: Number(retirementAge),
    corpusValue: Math.round(corpus * 100) / 100,
    invested: Math.round(totalInvested * 100) / 100,
    withdrawn: 0,
    phase: 'retirement',
  });

  const monthlyExpense = Number(monthlyExpenseToday) * (1 + Number(inflationPct) / 100) ** yearsToRetire;
  let totalWithdrawn = 0;
  for (let m = 1; m <= yearsPostRet * 12; m++) {
    corpus *= 1 + iPost;
    const withdrawn = Math.min(monthlyExpense, corpus);
    corpus -= withdrawn;
    totalWithdrawn += withdrawn;
    if (m % 12 === 0) {
      rows.push({
        age: Number(retirementAge) + m / 12,
        corpusValue: Math.round(Math.max(corpus, 0) * 100) / 100,
        invested: Math.round(totalInvested * 100) / 100,
        withdrawn: Math.round(totalWithdrawn * 100) / 100,
        phase: 'depletion',
      });
    }
    if (corpus <= 0) break;
  }
  return rows;
}
