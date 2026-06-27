import { useState } from 'react';
import SipCalculator from './components/SipCalculator';
import GoalSipCalculator from './components/GoalSipCalculator';
import LumpsumCalculator from './components/LumpsumCalculator';
import StpCalculator from './components/StpCalculator';
import SwpCalculator from './components/SwpCalculator';
import RetirementCalculator from './components/RetirementCalculator';
import './App.css';

const TABS = [
  { id: 'sip', label: 'SIP / Step-up / Missed' },
  { id: 'goal', label: 'Goal-Based SIP' },
  { id: 'lumpsum', label: 'Lumpsum & CAGR' },
  { id: 'stp', label: 'STP Calculator' },
  { id: 'swp', label: 'SWP Calculator' },
  { id: 'retirement', label: 'Retirement Planning' },
];

export default function App() {
  const [tab, setTab] = useState('sip');

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">☕</span>
          <div>
            <h1>Morning Coffee Wealth Analyzer</h1>
            <p className="tagline">Soumya Banerjee · ARN-351495</p>
          </div>
        </div>
      </header>

      <nav className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="tab-content">
        {tab === 'sip' && <SipCalculator />}
        {tab === 'goal' && <GoalSipCalculator />}
        {tab === 'lumpsum' && <LumpsumCalculator />}
        {tab === 'stp' && <StpCalculator />}
        {tab === 'swp' && <SwpCalculator />}
        {tab === 'retirement' && <RetirementCalculator />}
      </main>

      <footer className="app-footer">
        <p>
          Wealth Analyzer is an educational calculator. Mutual fund investments are subject to
          market risk. Past performance is not indicative of future returns. Please read all
          scheme-related documents carefully.
        </p>
      </footer>
    </div>
  );
}
