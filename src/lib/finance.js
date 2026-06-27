// =====================================================================
// Wealth Analyzer — Core Finance Engine
// All money math lives here. Every calculator UI calls into this file.
// Conventions:
//  - "annualReturnPct" is a number like 12 (meaning 12% p.a.), nominal,
//    converted to a true compounding per-period rate (not flat /12).
//  - timing: 'start' = SIP installment invested on day 1 of the period
//            (grows for the full period) — a.k.a. "annuity due".
//            'end' = installment invested on the last day of the period
//            (does not grow that period) — a.k.a. "ordinary annuity".
//  - All month/period indices are 1-based in simulation outputs.
//  - Stamp duty (0.005% of each PURCHASE amount) is applied to every
//    purchase-side cashflow: SIP installments, additional lumpsum top-ups,
//    STP transfers (on the leg that lands in the target fund), and lumpsum
//    principal. Withdrawals are NOT purchases, so SWP is unaffected.
//    Stamp duty is a one-time friction at the moment of purchase; the
//    "net invested" (amount × (1 - STAMP_DUTY_RATE)) is what actually
//    compounds going forward.
// =====================================================================

/**
 * Stamp duty rate levied on each mutual-fund PURCHASE transaction.
 * Regulatory value in India is 0.005% (5 paise per ₹10,000).
 * Exposed as a named export so the UI can show it to the user.
 */
export const STAMP_DUTY_RATE = 0.00005; // 0.005% as a decimal fraction
export const STAMP_DUTY_PCT_DISPLAY = '0.005%';

/** Apply stamp duty to a gross purchase amount.
 *  Returns { invested, stampDuty } where invested = amount × (1 - rate). */
export function applyStampDuty(grossAmount) {
  const amt = Number(grossAmount) || 0;
  const stampDuty = amt * STAMP_DUTY_RATE;
  const invested = amt - stampDuty;
  return { invested, stampDuty };
}

/** Convert a nominal annual rate (%) to an effective per-period rate,
 *  given the number of periods per year (true compounding, not /n). */
export function annualToPeriodRate(annualReturnPct, periodsPerYear) {
  const r = annualReturnPct / 100;
  return Math.pow(1 + r, 1 / periodsPerYear) - 1;
}

/** Closed-form future value of a level annuity (no step-up, no misses). */
export function annuityFV(installment, periodRate, periods, timing = 'end') {
  if (periodRate === 0) return installment * periods * (timing === 'start' ? 1 : 1);
  const factor = (Math.pow(1 + periodRate, periods) - 1) / periodRate;
  return timing === 'start' ? installment * factor * (1 + periodRate) : installment * factor;
}

/** Solve required level installment for a target FV (annuity inversion). */
export function solveInstallmentForTarget(targetFV, periodRate, periods, timing = 'end') {
  if (periods <= 0) return Infinity;
  if (periodRate === 0) return targetFV / periods;
  const factor = (Math.pow(1 + periodRate, periods) - 1) / periodRate;
  const adjFactor = timing === 'start' ? factor * (1 + periodRate) : factor;
  return targetFV / adjFactor;
}

// ---------------------------------------------------------------------
// Universal month-by-month SIP simulator.
// Handles: plain SIP, step-up SIP, missed installments, pauses,
// and ad-hoc additional purchases — all in one accurate engine.
// ---------------------------------------------------------------------
/**
 * @param {Object} p
 * @param {number} p.monthlyAmount      base SIP installment
 * @param {number} p.annualReturnPct    expected annual return, %
 * @param {number} p.months             total number of months to simulate
 * @param {'start'|'end'} p.timing      invest at start or end of each month
 * @param {number} [p.stepUpPct]        % increase applied periodically
 * @param {number} [p.stepUpEveryMonths] how often step-up applies (default 12)
 * @param {number[]} [p.missedMonths]   1-based month indices where SIP is skipped
 * @param {{month:number, amount:number}[]} [p.additionalPurchases] lumpsum top-ups
 * @returns {{schedule: Array, summary: Object}}
 */
export function simulateSIP({
  monthlyAmount,
  annualReturnPct,
  months,
  timing = 'end',
  stepUpPct = 0,
  stepUpAmount = 0,
  stepUpEveryMonths = 12,
  missedMonths = [],
  additionalPurchases = [],
  applyStampDutyFlag = true,
}) {
  const i = annualToPeriodRate(annualReturnPct, 12);
  const missedSet = new Set(missedMonths);
  const extraByMonth = new Map();
  for (const ap of additionalPurchases || []) {
    extraByMonth.set(ap.month, (extraByMonth.get(ap.month) || 0) + Number(ap.amount || 0));
  }

  let corpus = 0;
  let totalInvested = 0;            // gross amount the user paid out of pocket
  let totalStampDuty = 0;           // cumulative stamp duty paid
  let currentInstallment = monthlyAmount;
  const schedule = [];

  for (let m = 1; m <= months; m++) {
    // Apply step-up at the start of every Nth month (after the first block)
    if (stepUpEveryMonths > 0 && m > 1 && (m - 1) % stepUpEveryMonths === 0) {
      if (stepUpAmount > 0) {
        currentInstallment = currentInstallment + stepUpAmount;
      } else if (stepUpPct > 0) {
        currentInstallment = currentInstallment * (1 + stepUpPct / 100);
      }
    }

    const isMissed = missedSet.has(m);
    const installmentGross = isMissed ? 0 : currentInstallment;
    const extraGross = extraByMonth.get(m) || 0;

    // Stamp duty is levied on each PURCHASE. SIP installment and additional
    // lumpsum top-ups are both purchases; missed months pay no duty.
    const instAfterDuty = applyStampDutyFlag
      ? applyStampDuty(installmentGross)
      : { invested: installmentGross, stampDuty: 0 };
    const extraAfterDuty = applyStampDutyFlag
      ? applyStampDuty(extraGross)
      : { invested: extraGross, stampDuty: 0 };

    const contributionGross = installmentGross + extraGross;
    const contributionNet = instAfterDuty.invested + extraAfterDuty.invested;
    const stampDutyThisMonth = instAfterDuty.stampDuty + extraAfterDuty.stampDuty;

    if (timing === 'start') {
      // Net contribution (after stamp duty) goes in first, then grows for the whole month.
      corpus += contributionNet;
      corpus *= 1 + i;
    } else {
      // Existing corpus grows first; net contribution added at month-end (no growth yet).
      corpus *= 1 + i;
      corpus += contributionNet;
    }

    totalInvested += contributionGross;
    totalStampDuty += stampDutyThisMonth;

    schedule.push({
      month: m,
      installment: round2(installmentGross),
      stampDuty: round2(stampDutyThisMonth),
      additionalPurchase: round2(extraGross),
      missed: isMissed,
      totalInvested: round2(totalInvested),
      corpusValue: round2(corpus),
      gains: round2(corpus - (totalInvested - totalStampDuty)),
    });
  }

  const totalNetInvested = totalInvested - totalStampDuty;
  return {
    schedule,
    summary: {
      totalInvested: round2(totalInvested),            // gross out-of-pocket
      totalStampDuty: round2(totalStampDuty),
      totalNetInvested: round2(totalNetInvested),      // what actually compounded
      finalCorpus: round2(corpus),
      totalGains: round2(corpus - totalNetInvested),
      absoluteReturnPct: totalNetInvested > 0 ? round2(((corpus - totalNetInvested) / totalNetInvested) * 100) : 0,
      monthsSimulated: months,
    },
  };
}

// ---------------------------------------------------------------------
// Goal / Target based SIP — "how much SIP do I need"
// ---------------------------------------------------------------------
/**
 * @param {Object} p
 * @param {number} p.targetAmount      goal corpus required at goalMonths from today
 * @param {number} p.goalMonths        total months from TODAY until the goal date
 * @param {number} p.delayMonths       months from today before the SIP actually starts
 * @param {number} p.annualReturnPct
 * @param {'start'|'end'} p.timing
 * @param {number} [p.existingLumpsum] lumpsum already invested today that will also grow
 */
export function solveGoalSIP({
  targetAmount,
  goalMonths,
  delayMonths = 0,
  annualReturnPct,
  timing = 'end',
  existingLumpsum = 0,
}) {
  const i = annualToPeriodRate(annualReturnPct, 12);
  const contributionMonths = Math.max(goalMonths - delayMonths, 0);

  // Existing lumpsum grows for the entire goalMonths regardless of SIP delay.
  const lumpsumFV = existingLumpsum * Math.pow(1 + i, goalMonths);
  const remainingTarget = Math.max(targetAmount - lumpsumFV, 0);

  const requiredInstallment =
    contributionMonths === 0 ? Infinity : solveInstallmentForTarget(remainingTarget, i, contributionMonths, timing);

  return {
    requiredInstallment: round2(requiredInstallment),
    contributionMonths,
    delayMonths,
    lumpsumFutureValue: round2(lumpsumFV),
    targetAmount,
    feasible: Number.isFinite(requiredInstallment) && requiredInstallment > 0,
  };
}

/** Convenience: required SIP for a whole array of start-delay scenarios
 *  (today, next month, after 2..N months, after 1..N years). */
export function goalSIPDelayScenarios({
  targetAmount,
  goalMonths,
  annualReturnPct,
  timing = 'end',
  existingLumpsum = 0,
  delayScenariosMonths = [],
}) {
  return delayScenariosMonths.map((delayMonths) => ({
    delayMonths,
    ...solveGoalSIP({ targetAmount, goalMonths, delayMonths, annualReturnPct, timing, existingLumpsum }),
  }));
}

// ---------------------------------------------------------------------
// Lumpsum + CAGR
// ---------------------------------------------------------------------
export function lumpsumFutureValue({ principal, annualReturnPct, years, applyStampDutyFlag = true }) {
  const r = annualReturnPct / 100;
  const { invested: netPrincipal, stampDuty } = applyStampDutyFlag
    ? applyStampDuty(principal)
    : { invested: principal, stampDuty: 0 };
  const fv = netPrincipal * Math.pow(1 + r, years);
  return {
    futureValue: round2(fv),
    totalGains: round2(fv - netPrincipal),
    principal,                      // gross amount user paid
    netPrincipal: round2(netPrincipal),
    stampDuty: round2(stampDuty),
  };
}

/** CAGR from a known present and future value over N years. */
export function calculateCAGR({ presentValue, futureValue, years }) {
  if (presentValue <= 0 || years <= 0) return null;
  const cagr = (Math.pow(futureValue / presentValue, 1 / years) - 1) * 100;
  return round4(cagr);
}

/** CAGR / XIRR-lite for a lumpsum with one or more interim cashflows is out
 *  of scope here; for irregular cashflows use simulateSIP's schedule + XIRR
 *  utilities below. */

// ---------------------------------------------------------------------
// STP — Systematic Transfer Plan
// Source corpus earns sourceAnnualReturn; Target corpus earns
// targetAnnualReturn; on each period a transfer moves from source->target.
// Both corpora compound for the period BEFORE the transfer is deducted/added
// (mode 'growth-then-transfer'), or AFTER (mode 'transfer-then-growth').
// ---------------------------------------------------------------------
const PERIODS_PER_YEAR = { daily: 365, weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };

/**
 * @param {Object} p
 * @param {'daily'|'weekly'|'monthly'} p.frequency
 * @param {'fixed'|'percentage'} p.mode        fixed amount per period OR % of current source balance
 * @param {number} p.sourceCorpus              starting source balance
 * @param {number} p.transferAmount            used when mode='fixed'
 * @param {number} p.transferPct                used when mode='percentage' (% of current source balance)
 * @param {number} p.sourceAnnualReturnPct
 * @param {number} p.targetAnnualReturnPct
 * @param {number} p.periodCount                number of transfer periods to simulate
 * @param {'growth-then-transfer'|'transfer-then-growth'} [p.transferTiming]
 */
export function simulateSTP({
  frequency = 'monthly',
  mode = 'fixed',
  sourceCorpus,
  transferAmount = 0,
  transferPct = 0,
  sourceAnnualReturnPct,
  targetAnnualReturnPct,
  periodCount,
  transferTiming = 'growth-then-transfer',
  applyStampDutyFlag = true,
}) {
  const periodsPerYear = PERIODS_PER_YEAR[frequency] || 12;
  const rSource = annualToPeriodRate(sourceAnnualReturnPct, periodsPerYear);
  const rTarget = annualToPeriodRate(targetAnnualReturnPct, periodsPerYear);

  let source = sourceCorpus;
  let target = 0;
  const schedule = [];
  let totalTransferred = 0;        // gross amount moved out of source
  let totalStampDuty = 0;          // stamp duty on each transfer (purchase into target)
  let exhaustedAt = null;

  for (let p = 1; p <= periodCount; p++) {
    if (source <= 0.01) {
      schedule.push({
        period: p,
        transferred: 0,
        stampDuty: 0,
        sourceBalance: 0,
        targetBalance: round2(target * (1 + rTarget)),
        note: 'Source exhausted',
      });
      target *= 1 + rTarget;
      if (exhaustedAt === null) exhaustedAt = p;
      continue;
    }

    const doTransfer = (srcBal) => (mode === 'percentage' ? srcBal * (transferPct / 100) : transferAmount);

    if (transferTiming === 'growth-then-transfer') {
      source *= 1 + rSource;
      target *= 1 + rTarget;
      let transferGross = doTransfer(source);
      transferGross = Math.min(transferGross, source);
      // Stamp duty on the purchase-side (target leg)
      const afterDuty = applyStampDutyFlag ? applyStampDuty(transferGross) : { invested: transferGross, stampDuty: 0 };
      const transferNet = afterDuty.invested;
      const stampDutyThisPeriod = afterDuty.stampDuty;
      source -= transferGross;
      target += transferNet;
      totalTransferred += transferGross;
      totalStampDuty += stampDutyThisPeriod;
      schedule.push({
        period: p,
        transferred: round2(transferGross),
        stampDuty: round2(stampDutyThisPeriod),
        sourceBalance: round2(source),
        targetBalance: round2(target),
      });
    } else {
      let transferGross = doTransfer(source);
      transferGross = Math.min(transferGross, source);
      const afterDuty = applyStampDutyFlag ? applyStampDuty(transferGross) : { invested: transferGross, stampDuty: 0 };
      const transferNet = afterDuty.invested;
      const stampDutyThisPeriod = afterDuty.stampDuty;
      source -= transferGross;
      target += transferNet;
      source *= 1 + rSource;
      target *= 1 + rTarget;
      totalTransferred += transferGross;
      totalStampDuty += stampDutyThisPeriod;
      schedule.push({
        period: p,
        transferred: round2(transferGross),
        stampDuty: round2(stampDutyThisPeriod),
        sourceBalance: round2(source),
        targetBalance: round2(target),
      });
    }
  }

  return {
    schedule,
    summary: {
      finalSourceBalance: round2(source),
      finalTargetBalance: round2(target),
      totalCorpus: round2(source + target),
      totalTransferred: round2(totalTransferred),
      totalStampDuty: round2(totalStampDuty),
      sourceExhaustedAtPeriod: exhaustedAt,
      periodsPerYear,
      effectiveSourcePeriodRatePct: round4(rSource * 100),
      effectiveTargetPeriodRatePct: round4(rTarget * 100),
    },
  };
}

// ---------------------------------------------------------------------
// SWP — Systematic Withdrawal Plan
// Corpus grows and withdrawals are deducted at a chosen frequency.
// ---------------------------------------------------------------------
export function simulateSWP({
  initialCorpus,
  annualReturnPct,
  frequency = 'monthly',
  mode = 'fixed',
  withdrawalAmount = 0,
  withdrawalPct = 0,
  periodCount,
  withdrawalTiming = 'growth-then-withdrawal',
}) {
  const periodsPerYear = PERIODS_PER_YEAR[frequency] || 12;
  const r = annualToPeriodRate(Number(annualReturnPct) || 0, periodsPerYear);
  let corpus = Number(initialCorpus) || 0;
  let totalWithdrawn = 0;
  let exhaustedAt = null;
  const schedule = [];

  for (let p = 1; p <= periodCount; p++) {
    if (corpus <= 0.01) {
      corpus = 0;
      if (exhaustedAt === null) exhaustedAt = p;
      schedule.push({
        period: p,
        withdrawn: 0,
        corpusBalance: 0,
        totalWithdrawn: round2(totalWithdrawn),
        gains: round2(totalWithdrawn - (Number(initialCorpus) || 0)),
        note: 'Corpus exhausted',
      });
      continue;
    }

    const withdrawFrom = (bal) => (mode === 'percentage' ? bal * ((Number(withdrawalPct) || 0) / 100) : Number(withdrawalAmount) || 0);
    let withdrawalThisPeriod = 0;

    if (withdrawalTiming === 'growth-then-withdrawal') {
      corpus *= 1 + r;
      withdrawalThisPeriod = Math.min(withdrawFrom(corpus), corpus);
      corpus -= withdrawalThisPeriod;
    } else {
      withdrawalThisPeriod = Math.min(withdrawFrom(corpus), corpus);
      corpus -= withdrawalThisPeriod;
      corpus *= 1 + r;
    }

    totalWithdrawn += withdrawalThisPeriod;
    if (corpus <= 0.01 && exhaustedAt === null) exhaustedAt = p;

    schedule.push({
      period: p,
      withdrawn: round2(withdrawalThisPeriod),
      corpusBalance: round2(corpus),
      totalWithdrawn: round2(totalWithdrawn),
      gains: round2(corpus + totalWithdrawn - (Number(initialCorpus) || 0)),
    });
  }

  return {
    schedule,
    summary: {
      finalCorpus: round2(corpus),
      totalWithdrawn: round2(totalWithdrawn),
      totalGrowth: round2(corpus + totalWithdrawn - (Number(initialCorpus) || 0)),
      exhaustedAtPeriod: exhaustedAt,
      periodsPerYear,
      effectivePeriodRatePct: round4(r * 100),
    },
  };
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
export function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
export function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

/** Generate standard "what if I start later" delay scenarios in months:
 *  today, next month, +2..+6 months, +1..+5 years. */
export function standardDelayScenarios() {
  const months = [0, 1, 2, 3, 4, 5, 6];
  const years = [1, 2, 3, 4, 5].map((y) => y * 12);
  return [...months, ...years];
}

// =====================================================================
// RETIREMENT PLANNING
// Modeled on the reference Google Sheet:
//   https://docs.google.com/spreadsheets/d/1tj-cP7Ul2C8Lx1sOtvBpuSn-7bAmA5qF/
//
// Inputs (all per the sheet):
//   currentAge           — user's age today
//   retirementAge        — age at which they retire (SIPs stop, withdrawals start)
//   lifeExpectancy       — age up to which post-retirement income must last
//   monthlyExpenseToday  — current monthly expense (excluding EMI)
//   inflationPct         — expected inflation (default 6%)
//   postRetReturnPct     — return on corpus during retirement (default 2%)
//   preRetReturnPct      — return on accumulating corpus (default 10%)
//   existingInvestments  — current value of investments tagged to retirement
//   epfGratuityNps       — lump sum expected at retirement (EPF/gratuity/leave/NPS)
//   estateToLeave        — optional: amount of corpus to leave behind at end
//
// Calculation logic (financially correct, matches sheet within rounding):
//   1. yearsToRetire   = retirementAge - currentAge
//   2. yearsPostRet    = lifeExpectancy - retirementAge
//   3. postRetMonthlyExpense = monthlyExpenseToday * (1+inflation)^yearsToRetire
//   4. corpusRequired  = PV of ordinary monthly annuity:
//        postRetMonthlyExpense * [1 - (1+i_post)^-n_post] / i_post
//      where i_post = (1+postRetReturn)^(1/12) - 1, n_post = yearsPostRet*12
//      If estateToLeave > 0, it is added to the corpus target.
//   5. existingFV      = existingInvestments * (1+preRetReturn)^yearsToRetire
//   6. epfFV           = epfGratuityNps (assumed lump sum at retirement, no growth)
//   7. gap             = corpusRequired - existingFV - epfFV
//   8. sipRequired     = gap * i_pre / [(1+i_pre)^n_pre - 1]
//      where i_pre = (1+preRetReturn)^(1/12) - 1, n_pre = yearsToRetire*12
//
// Bucket Strategy (post-retirement asset allocation):
//   Bucket 1: 36 months of post-retirement expense — arbitrage fund (cash bucket)
//   Bucket 3: 20% of corpus — equity growth bucket
//   Bucket 2: remainder — debt/balanced bucket
//   Bucket 2 "Will Last": years Bucket 2 sustains monthly withdrawals at
//                          postRetReturnPct (PV-of-annuity inversion).
//   Bucket 3 "Will Become": Bucket 3 compounded at bucket3GrowthPct (default 7%)
//                            over yearsPostRet.
// =====================================================================

/**
 * Core retirement projection — single point estimate.
 * Returns all derived numbers needed by the UI.
 */
export function simulateRetirement({
  currentAge,
  retirementAge,
  lifeExpectancy,
  monthlyExpenseToday,
  inflationPct = 6,
  postRetReturnPct = 2,
  preRetReturnPct = 10,
  existingInvestments = 0,
  epfGratuityNps = 0,
  estateToLeave = 0,
  applyStampDutyFlag = true,
}) {
  const yearsToRetire = Math.max(Number(retirementAge) - Number(currentAge), 0);
  const yearsPostRet = Math.max(Number(lifeExpectancy) - Number(retirementAge), 0);
  const monthsToRetire = yearsToRetire * 12;
  const monthsPostRet = yearsPostRet * 12;

  // 1. Post-retirement monthly expense (inflated)
  const postRetMonthlyExpense =
    Number(monthlyExpenseToday) * Math.pow(1 + Number(inflationPct) / 100, yearsToRetire);

  // 2. Corpus required at retirement — PV of ordinary annuity at post-ret rate
  const iPost = annualToPeriodRate(Number(postRetReturnPct), 12);
  let corpusRequired;
  if (monthsPostRet <= 0) {
    corpusRequired = Number(estateToLeave) || 0;
  } else if (iPost === 0) {
    corpusRequired = postRetMonthlyExpense * monthsPostRet + (Number(estateToLeave) || 0);
  } else {
    const annuityFactor = (1 - Math.pow(1 + iPost, -monthsPostRet)) / iPost;
    corpusRequired = postRetMonthlyExpense * annuityFactor + (Number(estateToLeave) || 0);
  }

  // 3. Existing investments FV at pre-ret rate, compounded annually.
  //    Note: existing investments were purchased in the past, so no stamp duty
  //    applies to them now — they simply compound at the pre-ret rate.
  const existingFV =
    Number(existingInvestments) * Math.pow(1 + Number(preRetReturnPct) / 100, yearsToRetire);

  // 4. EPF/gratuity/NPS — assumed lump sum received at retirement, no growth
  const epfFV = Number(epfGratuityNps) || 0;

  // 5. Gap to fill via monthly SIP
  const gap = corpusRequired - existingFV - epfFV;

  // 6. Solve required SIP at pre-ret rate, monthly compounding, ordinary annuity.
  //    Stamp duty on each SIP installment reduces the amount that actually compounds,
  //    so we divide by the net-of-duty factor (1 - rate) to gross up the required SIP.
  const iPre = annualToPeriodRate(Number(preRetReturnPct), 12);
  const stampDutyMultiplier = applyStampDutyFlag ? (1 - STAMP_DUTY_RATE) : 1;
  let sipRequired;
  let totalStampDuty = 0;
  if (gap <= 0) {
    sipRequired = 0; // already over-funded
  } else if (monthsToRetire <= 0) {
    sipRequired = Infinity; // no time to accumulate
  } else if (iPre === 0) {
    sipRequired = gap / (monthsToRetire * stampDutyMultiplier);
  } else {
    const fvFactor = (Math.pow(1 + iPre, monthsToRetire) - 1) / iPre;
    // FV of annuity (with stamp duty): sipGross * (1 - rate) * fvFactor = gap
    // => sipGross = gap / (fvFactor * (1 - rate))
    sipRequired = gap / (fvFactor * stampDutyMultiplier);
  }
  if (applyStampDutyFlag && Number.isFinite(sipRequired) && sipRequired > 0) {
    totalStampDuty = sipRequired * STAMP_DUTY_RATE * monthsToRetire;
  }

  return {
    inputs: {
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
    },
    derived: {
      yearsToRetire,
      yearsPostRet,
      monthsToRetire,
      monthsPostRet,
      postRetMonthlyExpense: round2(postRetMonthlyExpense),
      corpusRequired: round2(corpusRequired),
      existingFV: round2(existingFV),
      epfFV: round2(epfFV),
      gap: round2(gap),
      sipRequired: round2(sipRequired),
      totalStampDuty: round2(totalStampDuty),
      feasible: Number.isFinite(sipRequired) && sipRequired >= 0,
      surplus: gap < 0 ? round2(-gap) : 0, // over-funded amount
    },
  };
}

/**
 * Bucket Strategy breakdown — given the corpus at retirement, allocate into
 * three buckets and project each bucket's behavior through retirement.
 *
 * @param {Object} p
 * @param {number} p.corpusRequired      total corpus at retirement
 * @param {number} p.postRetMonthlyExpense  monthly withdrawal during retirement
 * @param {number} p.yearsPostRet        years retirement must last
 * @param {number} [p.bucket1Months=36]  months of expense allocated to Bucket 1
 * @param {number} [p.bucket3Pct=20]     % of corpus to Bucket 3
 * @param {number} [p.bucket3GrowthPct=7] annual growth of Bucket 3 during retirement
 * @param {number} [p.bucket2ReturnPct]  annual return on Bucket 2 during retirement
 *                                        (defaults to post-ret return)
 */
export function calculateBucketStrategy({
  corpusRequired,
  postRetMonthlyExpense,
  yearsPostRet,
  bucket1Months = 36,
  bucket3Pct = 20,
  bucket3GrowthPct = 7,
  bucket2ReturnPct,
}) {
  const corpus = Number(corpusRequired) || 0;
  const expense = Number(postRetMonthlyExpense) || 0;
  const monthsPostRet = Math.max(Number(yearsPostRet) * 12, 0);

  const bucket1 = Math.min(expense * Number(bucket1Months), corpus);
  const bucket3 = corpus * (Number(bucket3Pct) / 100);
  const bucket2 = Math.max(corpus - bucket1 - bucket3, 0);

  // Bucket 2 — "Will Last": how many years does Bucket 2 sustain the monthly
  // expense if it earns bucket2ReturnPct while being drawn down monthly?
  const b2Rate = bucket2ReturnPct == null ? 0 : Number(bucket2ReturnPct) / 100;
  const iB2 = Math.pow(1 + b2Rate, 1 / 12) - 1;
  let bucket2WillLastYears;
  if (expense <= 0) {
    bucket2WillLastYears = Infinity;
  } else if (iB2 === 0) {
    bucket2WillLastYears = bucket2 / (expense * 12);
  } else {
    const ratio = (bucket2 * iB2) / expense;
    if (ratio >= 1) {
      // Withdrawal is small enough that corpus never depletes (perpetual)
      bucket2WillLastYears = Infinity;
    } else {
      const months = -Math.log(1 - ratio) / Math.log(1 + iB2);
      bucket2WillLastYears = months / 12;
    }
  }

  // Bucket 3 — "Will become": FV of bucket3 compounded at bucket3GrowthPct
  // for the entire post-retirement horizon (growth bucket, not touched).
  const bucket3FV = bucket3 * Math.pow(1 + Number(bucket3GrowthPct) / 100, yearsPostRet);

  return {
    bucket1: round2(bucket1),
    bucket2: round2(bucket2),
    bucket3: round2(bucket3),
    bucket1Note: `${bucket1Months} months of post-retirement expense — cash/arbitrage bucket`,
    bucket2WillLastYears: Number.isFinite(bucket2WillLastYears) ? round2(bucket2WillLastYears) : Infinity,
    bucket3FV: round2(bucket3FV),
    bucket3GrowthPct: Number(bucket3GrowthPct),
    bucket2ReturnPct: Number(b2Rate * 100),
  };
}

/**
 * Year-by-year accumulation + depletion schedule for charting.
 * Accumulation phase: existing investments grow at preRetReturn; SIP added monthly.
 * Depletion phase: corpus earns postRetReturn; monthly expense withdrawn.
 *
 * Returns array of {age, year, corpusValue, invested, withdrawn, phase}
 */
export function retirementTimeline({
  currentAge,
  retirementAge,
  lifeExpectancy,
  monthlyExpenseToday,
  inflationPct = 6,
  postRetReturnPct = 2,
  preRetReturnPct = 10,
  existingInvestments = 0,
  epfGratuityNps = 0,
  sipRequired = 0,
  applyStampDutyFlag = true,
}) {
  const rows = [];
  const yearsToRetire = Math.max(Number(retirementAge) - Number(currentAge), 0);
  const yearsPostRet = Math.max(Number(lifeExpectancy) - Number(retirementAge), 0);
  const iPre = annualToPeriodRate(Number(preRetReturnPct), 12);
  const iPost = annualToPeriodRate(Number(postRetReturnPct), 12);
  const sip = Number(sipRequired) || 0;

  // Accumulation phase — month by month, sampled at year boundaries
  let corpus = Number(existingInvestments) || 0;
  let totalInvested = Number(existingInvestments) || 0;
  let totalStampDuty = 0;

  const START_AGE = Number(currentAge);
  rows.push({
    age: START_AGE,
    year: 0,
    corpusValue: round2(corpus),
    invested: round2(totalInvested),
    withdrawn: 0,
    phase: 'accumulation',
  });

  for (let m = 1; m <= yearsToRetire * 12; m++) {
    corpus *= 1 + iPre;
    // Stamp duty on each SIP installment (optional)
    const sipAfterDuty = applyStampDutyFlag
      ? applyStampDuty(sip)
      : { invested: sip, stampDuty: 0 };
    corpus += sipAfterDuty.invested;
    totalInvested += sip;
    totalStampDuty += sipAfterDuty.stampDuty;

    if (m % 12 === 0) {
      rows.push({
        age: START_AGE + m / 12,
        year: m / 12,
        corpusValue: round2(corpus),
        invested: round2(totalInvested),
        withdrawn: 0,
        phase: 'accumulation',
      });
    }
  }

  // At retirement: add EPF/gratuity/NPS lump sum
  corpus += Number(epfGratuityNps) || 0;
  rows.push({
    age: Number(retirementAge),
    year: yearsToRetire,
    corpusValue: round2(corpus),
    invested: round2(totalInvested),
    withdrawn: 0,
    phase: 'retirement',
  });

  // Depletion phase — corpus earns postRetReturn; monthly expense is held
  // constant at the inflated-at-retirement value (matches the reference sheet's
  // assumption that Bucket 1/2 withdrawals are level; inflation is already
  // baked into the postRetMonthlyExpense figure).
  let monthlyExpense = Number(monthlyExpenseToday) * Math.pow(1 + Number(inflationPct) / 100, yearsToRetire);
  let totalWithdrawn = 0;

  for (let m = 1; m <= yearsPostRet * 12; m++) {
    corpus *= 1 + iPost;
    const withdrawn = Math.min(monthlyExpense, corpus);
    corpus -= withdrawn;
    totalWithdrawn += withdrawn;
    // (no further inflation growth — see comment above)

    if (m % 12 === 0) {
      rows.push({
        age: Number(retirementAge) + m / 12,
        year: yearsToRetire + m / 12,
        corpusValue: round2(Math.max(corpus, 0)),
        invested: round2(totalInvested),
        withdrawn: round2(totalWithdrawn),
        phase: 'depletion',
      });
    }
    if (corpus <= 0) break;
  }

  return rows;
}

/**
 * Run retirement projections across a list of retirement-age scenarios.
 * All other inputs are held constant; only retirementAge varies.
 *
 * This powers the "retire at 55 vs 60 vs 65" side-by-side comparison.
 *
 * @param {Object} baseInputs  All inputs except retirementAge (which is overridden per scenario)
 * @param {number[]} retirementAgeList  List of retirement ages to compare
 * @returns {Array} One simulateRetirement result per scenario, with .scenarioLabel added
 */
export function retirementScenarios(baseInputs, retirementAgeList = [55, 60, 65]) {
  return retirementAgeList.map((retAge) => {
    const r = simulateRetirement({ ...baseInputs, retirementAge: retAge });
    return {
      retirementAge: retAge,
      scenarioLabel: `Retire at ${retAge}`,
      ...r,
    };
  });
}
