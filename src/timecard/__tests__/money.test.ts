import {
  DEFAULT_DRIVING,
  DEFAULT_FINANCE,
  DEFAULT_PARTNER,
  type Driving,
  type Finance,
  type Partner,
} from '@/store/settings';

import {
  accountsNow,
  drivingTotals,
  expectedBetween,
  expectedSpending,
  financeFromSummary,
  ratesFromSummary,
  summaryGrossBetween,
  summaryTotals,
  findRoute,
  formatMiles,
  moneyFrom,
  perMonth,
  perPaycheck,
  totalMoney,
  tripMiles,
  yearMoney,
} from '../money';
import type { PayRule } from '../pay';
import type { Purchase } from '../spending';
import { emptyEntry, type Entries, type Entry } from '../types';

// Made-up rates, places and days only (CLAUDE.md §7).
const day = (date: string, f: Partial<Entry> = {}): Entry => ({ ...emptyEntry(date), ...f });
const of = (...days: Entry[]): Entries => Object.fromEntries(days.map((d) => [d.date, d]));

const finance: Finance = {
  ...DEFAULT_FINANCE,
  paySchedule: 'biweekly',
  federalPct: 10,
  statePct: 5,
  localPct: 0,
  ficaPct: 7.65,
  deductions: [
    { id: 'a', name: '401(k)', kind: 'retirement', amount: 5, unit: 'percent', pretax: true },
    { id: 'b', name: 'Health insurance', kind: 'health', amount: 100, unit: 'month', pretax: true },
    { id: 'c', name: 'Roth 401(k)', kind: 'retirement', amount: 2, unit: 'percent', pretax: false },
  ],
  bills: [{ id: 'r', name: 'Rent', amount: 1000, per: 'month' }],
};

const driving: Driving = {
  mpg: 25,
  gasPrice: 3.2,
  reimbursePerMile: 0.7,
  routes: [{ from: 'Main office', to: 'Client site', miles: 20 }],
};

describe('amounts per month', () => {
  it('spreads per-paycheck, weekly and yearly amounts over 12 months', () => {
    expect(perMonth(100, 'paycheck', 'biweekly')).toBeCloseTo((100 * 26) / 12);
    expect(perMonth(100, 'paycheck', 'semimonthly')).toBeCloseTo(200);
    expect(perMonth(50, 'week', 'biweekly')).toBeCloseTo((50 * 52) / 12);
    expect(perMonth(1200, 'year', 'biweekly')).toBeCloseTo(100);
    expect(perMonth(5, 'percent', 'biweekly')).toBe(0);
  });
});

describe('take-home and left over', () => {
  it('before-tax deductions lower income tax; health ones lower Social Security + Medicare too', () => {
    const m = moneyFrom(4000, finance);
    // 401(k) 200 + health 100 + Roth 80.
    expect(m.deductions).toBeCloseTo(380);
    // Income tax on 4000 − 200 − 100 = 3700.
    expect(m.federal).toBeCloseTo(370);
    expect(m.state).toBeCloseTo(185);
    // Social Security + Medicare on 4000 − 100 (401(k) doesn't lower it).
    expect(m.fica).toBeCloseTo(3900 * 0.0765);
    expect(m.taxes).toBeCloseTo(370 + 185 + 298.35);
    expect(m.takeHome).toBeCloseTo(4000 - 853.35 - 380);
    expect(m.bills).toBeCloseTo(1000);
    expect(m.leftOver).toBeCloseTo(m.takeHome - 1000);
  });

  it('a tax can be dollars per paycheck or per month instead of a %', () => {
    const m = moneyFrom(
      4000,
      {
        ...finance,
        federalPct: 150,
        statePct: 60,
        taxUnits: { federal: 'paycheck', state: 'month' },
      },
      0.5,
    );
    // 150 a paycheck, 26 a year, over 12 months; half a month counted.
    expect(m.federal).toBeCloseTo(((150 * 26) / 12) * 0.5);
    expect(m.state).toBeCloseTo(30);
    // The rest are still percentages (health is 100 a month, half counted).
    expect(m.fica).toBeCloseTo(3950 * 0.0765);
  });

  it('a part month gets that share of fixed amounts; gas comes off what is left', () => {
    const m = moneyFrom(2000, finance, 0.5, 12.8);
    expect(m.deductions).toBeCloseTo(100 + 50 + 40);
    expect(m.bills).toBeCloseTo(500);
    expect(m.gas).toBe(12.8);
    expect(m.leftOver).toBeCloseTo(m.takeHome - 500 - 12.8);
  });

  it('left over can go below zero', () => {
    expect(moneyFrom(0, finance).leftOver).toBeLessThan(0);
  });

  it('with nothing set up, only Social Security + Medicare comes off', () => {
    const m = moneyFrom(1000, DEFAULT_FINANCE);
    expect(m.taxes).toBeCloseTo(76.5);
    expect(m.takeHome).toBeCloseTo(923.5);
    expect(m.leftOver).toBeCloseTo(923.5);
  });
});

describe('a spouse or partner', () => {
  const partner: Partner = {
    ...DEFAULT_PARTNER,
    enabled: true,
    name: 'Sam',
    takeHome: 1200,
    paySchedule: 'semimonthly',
    bills: [{ id: 'g', name: 'Gym', amount: 600, per: 'month' }],
  };

  it('adds their take-home and bills to left over, for the share of the month', () => {
    // Half a month: their 2400 a month take-home is 1200, their bills 300.
    const m = moneyFrom(1000, DEFAULT_FINANCE, 0.5, 0, partner);
    expect(m.partnerTakeHome).toBeCloseTo(1200);
    expect(m.partnerBills).toBeCloseTo(300);
    // Yours stays yours.
    expect(m.takeHome).toBeCloseTo(923.5);
    expect(m.leftOver).toBeCloseTo(923.5 + 1200 - 300);
  });

  it('counts nothing of theirs while turned off', () => {
    const m = moneyFrom(1000, DEFAULT_FINANCE, 1, 0, { ...partner, enabled: false });
    expect([m.partnerTakeHome, m.partnerBills]).toEqual([0, 0]);
    expect(m.leftOver).toBeCloseTo(923.5);
  });
});

describe('driving', () => {
  it('finds a route either way round, and a trip can set its own miles', () => {
    expect(findRoute(driving.routes, 'Client site', 'Main office')?.miles).toBe(20);
    expect(tripMiles({ from: 'Client site', to: 'Main office' }, driving.routes)).toBe(20);
    expect(tripMiles({ from: 'Main office', to: 'Client site', miles: 23 }, driving.routes)).toBe(
      23,
    );
    expect(tripMiles({ from: 'Main office', to: 'Vendor' }, driving.routes)).toBeNull();
  });

  it('totals miles, gas and reimbursement for the dates asked', () => {
    const entries = of(
      day('2030-01-07', {
        trips: [
          { from: 'Main office', to: 'Client site' },
          { from: 'Client site', to: 'Main office' },
        ],
      }),
      day('2030-01-08', { trips: [{ from: 'Main office', to: 'Vendor' }] }),
      day('2030-02-01', { trips: [{ from: 'Main office', to: 'Client site' }] }),
    );
    const t = drivingTotals(entries, '2030-01-01', '2030-01-31', driving);
    expect(t).toMatchObject({ trips: 3, miles: 40, unknownTrips: 1 });
    expect(t.gas).toBeCloseTo((40 / 25) * 3.2);
    expect(t.reimbursement).toBeCloseTo(28);
    // No MPG or rate set: no gas or reimbursement.
    expect(drivingTotals(entries, '2030-01-01', '2030-01-31', DEFAULT_DRIVING)).toMatchObject({
      gas: null,
      reimbursement: null,
    });
  });

  it('counts the daily commute on days clocked in, for gas but not reimbursement', () => {
    const entries = of(
      day('2030-01-07', { start: '08:00', end: '16:00' }),
      day('2030-01-08', { start: '08:00' }),
      // Remote, time off and a day outside the dates: no commute.
      day('2030-01-09', { remoteHours: 8 }),
      day('2030-01-10', { timeOffHours: 8, timeOffType: 'PTO' }),
      day('2030-01-20', { start: '08:00', end: '16:00' }),
    );
    const t = drivingTotals(entries, '2030-01-01', '2030-01-14', {
      ...driving,
      commuteMiles: 150,
    });
    expect(t.commuteDays).toBe(2);
    expect(t.commuteMiles).toBeCloseTo(300);
    expect(t.miles).toBe(0);
    expect(t.gas).toBeCloseTo((300 / 25) * 3.2);
    expect(t.reimbursement).toBe(0);
  });

  it('formats miles', () => {
    expect(formatMiles(1234.56)).toBe('1,234.6 mi');
    expect(formatMiles(20)).toBe('20 mi');
  });
});

describe('a year by month', () => {
  const rule: PayRule = { hourlyRate: 20, overtime: { kind: 'none' }, timeOffPay: {} };
  const entries = of(
    day('2030-01-07', { start: '08:00', end: '16:00' }),
    day('2030-01-08', {
      start: '08:00',
      end: '16:00',
      trips: [{ from: 'Main office', to: 'Client site' }],
    }),
  );

  it('counts from the first logged day to today, with that share of the fixed amounts', () => {
    const months = yearMoney(entries, 2030, '2030-01-15', rule, finance, driving);
    expect(months).toHaveLength(12);
    const jan = months[0];
    expect(jan.month).toBe('2030-01');
    // Jan 7–15: 9 of 31 days.
    expect(jan.share).toBeCloseTo(9 / 31);
    expect(jan.money!.gross).toBeCloseTo(320);
    expect(jan.money!.bills).toBeCloseTo((1000 * 9) / 31);
    expect(jan.money!.gas).toBeCloseTo((20 / 25) * 3.2);
    expect(jan.driving).toMatchObject({ trips: 1, miles: 20 });
    // Still to come.
    expect(months[1].money).toBeNull();

    const year = totalMoney(months);
    expect(year.money.gross).toBeCloseTo(320);
    expect(year.driving.miles).toBe(20);
    expect(year.driving.reimbursement).toBeCloseTo(14);
  });

  it('a year before anything was logged has nothing to count', () => {
    expect(
      yearMoney(entries, 2029, '2030-01-15', rule, finance, driving).every((m) => !m.money),
    ).toBe(true);
  });
});

describe('savings and spending', () => {
  const saving: Finance = {
    ...DEFAULT_FINANCE,
    ficaPct: 0,
    paySchedule: 'biweekly',
    bills: [{ id: 'r', name: 'Rent', amount: 500, per: 'month' }],
    savings: [
      {
        id: 'e',
        name: 'Emergency',
        balance: 1000,
        asOf: '2030-01-06',
        amount: 50,
        unit: 'paycheck',
        saved: true,
      },
      {
        id: 'v',
        name: 'Vacation',
        balance: 0,
        asOf: '2030-01-06',
        amount: 10,
        unit: 'percent',
        saved: true,
      },
    ],
  };

  it('takes savings (dollars per paycheck or % of take-home) and spending off left over', () => {
    const m = moneyFrom(2000, saving, 1, 20, undefined, {
      total: 130,
      count: 3,
      byCategory: [
        ['Groceries', 100],
        ['Dining', 30],
      ],
    });
    // $50 × 26 paychecks ÷ 12, and 10% of $2,000 take-home.
    expect(m.items['save:e']).toBeCloseTo((50 * 26) / 12);
    expect(m.items['save:v']).toBeCloseTo(200);
    expect(m.saved).toBeCloseTo((50 * 26) / 12 + 200);
    expect(m.items['bill:r']).toBe(500);
    expect(m.items['spend:Groceries']).toBe(100);
    expect(m.spending).toBe(130);
    expect(m.leftOver).toBeCloseTo(2000 - m.saved - 500 - 20 - 130);
    // A month is 26 ÷ 12 paychecks.
    expect(perPaycheck(m, 'biweekly')).toBeCloseTo(2000 / (26 / 12));
  });

  it('a year adds up its lines, and counts spending only for the days counted', () => {
    const rule: PayRule = { hourlyRate: 20, overtime: { kind: 'none' }, timeOffPay: {} };
    const entries = of(day('2030-01-07', { start: '08:00', end: '16:00' }));
    const buy = (date: string, amount: number) => ({
      id: date,
      date,
      amount,
      description: 'Store',
      category: 'Shopping',
      source: 'hand' as const,
    });
    const months = yearMoney(
      entries,
      2030,
      '2030-02-10',
      rule,
      saving,
      driving,
      undefined,
      undefined,
      [
        buy('2030-01-02', 99), // before the first logged day
        buy('2030-01-20', 40),
        buy('2030-02-03', 25),
      ],
    );
    expect(months[0].money!.spending).toBe(40);
    expect(months[1].money!.spending).toBe(25);
    expect(months[0].money!.paidHours).toBe(8);
    const year = totalMoney(months).money;
    expect(year.items['spend:Shopping']).toBe(65);
    expect(year.months).toBeCloseTo(25 / 31 + 10 / 28);
  });

  it("estimates each account's balance from the pay logged since it was entered", () => {
    const rule: PayRule = { hourlyRate: 25, overtime: { kind: 'none' }, timeOffPay: {} };
    const entries = of(
      day('2030-01-06', { start: '08:00', end: '16:00' }), // the balance day: already in it
      day('2030-01-07', { start: '08:00', end: '16:00' }),
    );
    const [e, v] = accountsNow(saving.savings, entries, '2030-01-12', rule, saving);
    // Jan 7–12: 6 days of $50 a paycheck, spread evenly.
    expect(e.added).toBeCloseTo(((50 * 26) / 12) * ((6 * 12) / 365.25));
    expect(e.balance).toBeCloseTo(1000 + e.added);
    // 10% of $200 take-home.
    expect(v.added).toBeCloseTo(20);
    expect(accountsNow(saving.savings, entries, '2030-01-06', rule, saving)[0].added).toBe(0);
  });

  it('splits take-home between accounts, and only takes savings ones off left over', () => {
    const split: Finance = {
      ...saving,
      bills: [],
      savings: [
        {
          id: 'c',
          name: 'Checking',
          balance: 0,
          asOf: '2030-01-06',
          amount: 100,
          unit: 'paycheck',
        },
        { id: 'b', name: 'Bills', balance: 0, asOf: '2030-01-06', amount: 0, unit: 'rest' },
        {
          id: 's',
          name: 'Savings',
          balance: 0,
          asOf: '2030-01-06',
          amount: 10,
          unit: 'percent',
          saved: true,
        },
      ],
    };
    const m = moneyFrom(3000, split);
    // No taxes: take-home $3,000. Checking $100 × 26 ÷ 12, savings 10%, the rest to bills.
    const checking = (100 * 26) / 12;
    expect(m.items['save:c']).toBeCloseTo(checking);
    expect(m.items['save:s']).toBeCloseTo(300);
    expect(m.items['save:b']).toBeCloseTo(3000 - checking - 300);
    expect(m.saved).toBeCloseTo(300);
    expect(m.leftOver).toBeCloseTo(2700);
  });

  it('takes the card purchases off the account the card is paid from', () => {
    const rule: PayRule = { hourlyRate: 25, overtime: { kind: 'none' }, timeOffPay: {} };
    const paying: Finance = { ...saving, cardFrom: 'v' };
    const card = (date: string, amount: number): Purchase => ({
      id: date,
      date,
      amount,
      description: 'Store',
      category: 'Shopping',
      source: 'statement',
    });
    const [e, v] = accountsNow(paying.savings, {}, '2030-01-12', rule, paying, [
      card('2030-01-06', 99), // the balance day: already in it
      card('2030-01-08', 40),
      card('2030-01-09', -15),
    ]);
    expect(e.cardPaid).toBe(0);
    expect(v.cardPaid).toBeCloseTo(25);
    expect(v.balance).toBeCloseTo(v.added - 25);
  });

  it('pays the days before the first logged one from the pay summary', () => {
    const rule: PayRule = { hourlyRate: 20, overtime: { kind: 'none' }, timeOffPay: {} };
    // $3,650 through Feb 4, 2030: 35 days, $104.29 a day.
    const summary = {
      asOf: '2030-02-04',
      gross: 3650,
      hours: 0,
      regularPay: 0,
      rate: 0,
      federal: 0,
      state: 0,
      local: 0,
      socialSecurity: 0,
      medicare: 0,
      retirement: 0,
      otherPretax: 0,
      afterTax: 0,
      match: 0,
    };
    const withSummary: Finance = { ...saving, bills: [], savings: [], paySummary: summary };
    const entries = of(day('2030-02-04', { start: '08:00', end: '16:00' }));
    const months = yearMoney(entries, 2030, '2030-02-10', rule, withSummary, driving);
    const perDay = 3650 / 35;
    expect(months[0].money!.gross).toBeCloseTo(perDay * 31);
    expect(months[0].money!.summaryGross).toBeCloseTo(perDay * 31);
    expect(months[0].share).toBe(1);
    // Feb 1–3 from the summary; Feb 4 is logged ($160), so it isn't counted twice.
    expect(months[1].money!.gross).toBeCloseTo(perDay * 3 + 160);
    expect(summaryGrossBetween(summary, '2029-12-01', '2030-01-10', undefined)).toBeCloseTo(
      perDay * 10,
    );
    // Without a summary, January isn't counted.
    expect(yearMoney(entries, 2030, '2030-02-10', rule, saving, driving)[0].money).toBeNull();
  });

  it('takes the bills paid from an account off its balance', () => {
    const rule: PayRule = { hourlyRate: 25, overtime: { kind: 'none' }, timeOffPay: {} };
    const paying: Finance = {
      ...saving,
      bills: [
        { id: 'r', name: 'Rent', amount: 500, per: 'month', from: 'e' },
        { id: 'p', name: 'Phone', amount: 60, per: 'month' },
      ],
    };
    const [e, v] = accountsNow(paying.savings, {}, '2030-01-12', rule, paying);
    // Jan 7–12: 6 days of $500 a month, spread evenly, as the deposits are.
    const share = (6 * 12) / 365.25;
    expect(e.paid).toBeCloseTo(500 * share);
    expect(e.added).toBeCloseTo(((50 * 26) / 12) * share);
    expect(e.balance).toBeCloseTo(1000 + e.added - e.paid);
    expect(v.paid).toBe(0);
    // Left over is the same either way: the bill still comes out of pay.
    expect(moneyFrom(2000, paying).leftOver).toBeCloseTo(moneyFrom(2000, saving).leftOver - 60);
  });
});

describe('gas: the card total and the work part', () => {
  const rule: PayRule = { hourlyRate: 20, overtime: { kind: 'none' }, timeOffPay: {} };
  const commuting: Driving = { ...driving, commuteMiles: 25 };
  const entries = of(
    day('2030-01-07', { start: '08:00', end: '16:00' }),
    day('2030-01-08', {
      start: '08:00',
      end: '16:00',
      trips: [{ from: 'Main office', to: 'Client site' }],
    }),
  );
  const buy = (date: string, amount: number, category: string) => ({
    id: date + category,
    date,
    amount,
    description: category,
    category,
    source: 'statement' as const,
  });

  it('with no card gas, the estimate from miles comes off', () => {
    const [jan] = yearMoney(entries, 2030, '2030-01-31', rule, finance, commuting);
    // 50 mi commute + 20 mi drive at 25 mpg and $3.20.
    expect(jan.money!.commuteGas).toBeCloseTo((50 / 25) * 3.2);
    expect(jan.money!.tripGas).toBeCloseTo((20 / 25) * 3.2);
    expect(jan.money!.gasEstimate).toBeCloseTo((70 / 25) * 3.2);
    expect(jan.money!.gas).toBeCloseTo((70 / 25) * 3.2);
    expect(jan.money!.cardGas).toBe(0);
  });

  it("with card gas, the card's total comes off and the work part is still worked out", () => {
    const [jan] = yearMoney(
      entries,
      2030,
      '2030-01-31',
      rule,
      finance,
      commuting,
      undefined,
      undefined,
      [buy('2030-01-09', 40, 'Gas'), buy('2030-01-10', 25, 'Gas'), buy('2030-01-10', 30, 'Dining')],
    );
    const m = jan.money!;
    expect(m.cardGas).toBe(65);
    expect(m.gas).toBe(65);
    expect(m.commuteGas + m.tripGas).toBeCloseTo((70 / 25) * 3.2);
    // Gas isn't counted again with the other spending.
    expect(m.spending).toBe(30);
    expect(m.items['spend:Gas']).toBeUndefined();
    expect(m.leftOver).toBeCloseTo(m.takeHome - m.bills - 65 - 30);
  });
});

describe('expected spending for days no statement covers yet', () => {
  const rule: PayRule = { hourlyRate: 20, overtime: { kind: 'none' }, timeOffPay: {} };
  let n = 0;
  const buy = (date: string, amount: number, category: string, hand = false): Purchase => ({
    id: String(++n),
    date,
    amount,
    description: category,
    category,
    source: hand ? 'hand' : 'statement',
  });
  // Statements from Jan 2 to Apr 12: Feb and Mar are whole months; Jan
  // counts too (it starts within 5 days); April is only partly covered.
  const purchases = [
    buy('2030-01-02', 300, 'Groceries'),
    buy('2030-01-20', 90, 'Gas'),
    buy('2030-02-05', 400, 'Groceries'),
    buy('2030-02-10', 60, 'Gas'),
    buy('2030-02-11', -20, 'Groceries'),
    buy('2030-03-03', 260, 'Groceries'),
    buy('2030-03-15', 60, 'Dining', true),
    buy('2030-04-12', 999, 'Shopping'),
  ];

  it('averages the last whole months the statements cover, by category', () => {
    const e = expectedSpending(purchases)!;
    expect(e.through).toBe('2030-04-12');
    expect(e.months).toBe(3);
    expect(e.perMonth).toEqual({ Groceries: 940 / 3, Gas: 50, Dining: 20 });
  });

  it('needs a statement and a whole month', () => {
    expect(expectedSpending([buy('2030-01-05', 10, 'Dining', true)])).toBeNull();
    expect(expectedSpending([buy('2030-01-10', 10, 'Dining')])).toBeNull();
    // Statements starting partway through a month leave that month out.
    const late = [buy('2030-01-10', 10, 'Dining'), buy('2030-02-15', 30, 'Dining')];
    expect(expectedSpending([...late, buy('2030-03-01', 5, 'Dining')])).toEqual({
      through: '2030-03-01',
      months: 1,
      perMonth: { Dining: 30 },
    });
  });

  it('counts the average for the days after the last statement day', () => {
    const e = expectedSpending(purchases)!;
    // April has 30 days; the 13th to the 27th is 15 of them.
    const april = expectedBetween(e, '2030-04-01', '2030-04-27');
    expect(april.Gas).toBeCloseTo(25);
    expect(april.Groceries).toBeCloseTo(940 / 6);
    // A month the statements cover gets none.
    expect(expectedBetween(e, '2030-03-01', '2030-03-31')).toEqual({});
    expect(expectedBetween(null, '2030-04-01', '2030-04-27')).toEqual({});
  });

  it('takes the expected amounts off left over, gas under Gas', () => {
    const m = moneyFrom(
      1000,
      { ...DEFAULT_FINANCE, ficaPct: 0 },
      1,
      40,
      undefined,
      {
        total: 110,
        count: 2,
        byCategory: [
          ['Groceries', 80],
          ['Gas', 30],
        ],
      },
      { Groceries: 100, Gas: 20 },
    );
    expect([m.spending, m.expected, m.gas, m.expectedGas, m.cardGas]).toEqual([
      180, 100, 50, 20, 30,
    ]);
    expect(m.items['expect:Groceries']).toBe(100);
    expect(m.leftOver).toBe(1000 - 180 - 50);
  });

  it('a bill on the card counts only for days no statement covers, out of the expected', () => {
    const phone: Finance = {
      ...DEFAULT_FINANCE,
      ficaPct: 0,
      bills: [{ id: 'p', name: 'Phone', amount: 60, per: 'month', card: true }],
    };
    // Half the month after the last statement day.
    const m = moneyFrom(1000, phone, 1, 0, undefined, undefined, { Groceries: 100, Gas: 20 }, 0.5);
    expect([m.bills, m.cardBills, m.expectedLess, m.expected]).toEqual([30, 30, 30, 70]);
    expect(m.items['oncard:p']).toBe(30);
    expect(m.items['expect:Groceries']).toBe(70);
    expect(m.items['expect:Gas']).toBe(20);
    expect(m.leftOver).toBe(1000 - 30 - 20 - 70);
    // With no statement at all it counts in full, like any bill.
    expect(moneyFrom(1000, phone).bills).toBe(60);
    // Never below nothing: expected smaller than the bill.
    const small = moneyFrom(1000, phone, 1, 0, undefined, undefined, { Dining: 10 }, 1);
    expect([small.bills, small.expectedLess, small.expected]).toEqual([60, 10, 0]);
  });

  it('a year counts a card bill only after the last statement day', () => {
    const months = yearMoney(
      of(day('2030-01-02', { start: '09:00', end: '17:00' })),
      2030,
      '2030-04-27',
      rule,
      {
        ...DEFAULT_FINANCE,
        ficaPct: 0,
        bills: [{ id: 'p', name: 'Phone', amount: 60, per: 'month', card: true }],
      },
      DEFAULT_DRIVING,
      undefined,
      undefined,
      purchases,
    );
    expect(months[2].money!.bills).toBe(0);
    expect(months[2].money!.items['oncard:p']).toBeCloseTo(60);
    // April 13–27: 15 of 30 days.
    expect(months[3].money!.bills).toBeCloseTo(30);
    expect(months[3].money!.expected).toBeCloseTo((940 / 3 + 20) / 2 - 30);
  });

  it('a year counts it in the month still to come on a statement', () => {
    const months = yearMoney(
      of(day('2030-01-02', { start: '09:00', end: '17:00' })),
      2030,
      '2030-04-27',
      rule,
      { ...DEFAULT_FINANCE, ficaPct: 0 },
      DEFAULT_DRIVING,
      undefined,
      undefined,
      purchases,
    );
    expect(months[2].money!.expected).toBe(0);
    expect(months[3].money!.expected).toBeCloseTo((940 / 3 + 20) / 2);
  });
});

describe('a pay summary and the company match', () => {
  const summary = {
    asOf: '2030-06-30',
    gross: 50_000,
    hours: 960,
    regularPay: 48_000,
    rate: 0,
    federal: 4_000,
    state: 1_000,
    local: 0,
    socialSecurity: 3_100,
    medicare: 725,
    retirement: 2_500,
    otherPretax: 500,
    afterTax: 100,
    match: 2_000,
  };

  it('works out the rates in Settings', () => {
    expect(ratesFromSummary(summary)).toEqual({
      hourlyRate: 50,
      federalPct: 8.51, // 4,000 of 47,000 after before-tax deductions
      statePct: 2.13,
      localPct: 0,
      ficaPct: 7.73, // 3,825 of 49,500 (retirement doesn't lower it)
      retirementPct: 5,
      matchPct: 4,
    });
    expect(
      ratesFromSummary({ ...summary, hours: 0, socialSecurity: 0, medicare: 0 }),
    ).toMatchObject({ hourlyRate: null, ficaPct: null });
  });

  it('fills in the rates in Settings, keeping the other deductions', () => {
    const f = financeFromSummary(
      { ...finance, taxUnits: { federal: 'paycheck' } },
      summary,
      () => 'new',
    );
    expect(f).toMatchObject({ federalPct: 8.51, statePct: 2.13, ficaPct: 7.73, taxUnits: {} });
    // The before-tax 401(k) is set; health and the Roth stay as they were.
    expect(f.deductions.map((d) => [d.name, d.amount, d.unit])).toEqual([
      ['401(k)', 5, 'percent'],
      ['Health insurance', 100, 'month'],
      ['Roth 401(k)', 2, 'percent'],
    ]);
    expect([f.match, f.matchUnit, f.paySummary]).toEqual([4, 'percent', summary]);
    // No 401(k) yet: one is added. No match on the summary: the setting stays.
    const g = financeFromSummary(
      { ...DEFAULT_FINANCE, match: 3 },
      { ...summary, match: 0 },
      () => 'new',
    );
    expect(g.deductions).toEqual([
      { id: 'new', name: '401(k)', kind: 'retirement', pretax: true, amount: 5, unit: 'percent' },
    ]);
    expect(g.match).toBe(3);
  });

  it('adds up take-home and what went into the 401(k)', () => {
    expect(summaryTotals(summary)).toEqual({
      taxes: 8_825,
      deductions: 3_100,
      takeHome: 38_075,
      into401k: 4_500,
    });
  });

  it('shows the match apart from take-home', () => {
    const f = { ...finance, match: 4, matchUnit: 'percent' as const };
    const m = moneyFrom(2000, f);
    expect(m.match).toBe(80);
    expect(m.takeHome).toBe(moneyFrom(2000, finance).takeHome);
    expect(m.retirement).toBe(140);
    expect(moneyFrom(2000, { ...f, match: 50, matchUnit: 'paycheck' }, 0.5).match).toBeCloseTo(
      (50 * 26) / 12 / 2,
    );
  });
});
