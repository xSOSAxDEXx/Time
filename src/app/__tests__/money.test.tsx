import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { useEntries } from '@/store/entries';
import { DEFAULT_FINANCE, useSettings } from '@/store/settings';
import { useSpending } from '@/store/spending';
import { emptyEntry, type Entry } from '@/timecard/types';

import MoneyScreen from '../(tabs)/money';
import SettingsScreen from '../(tabs)/settings';
import TabsLayout from '../(tabs)/_layout';
import DayScreen from '../day/[date]';
import PaySummaryScreen from '../pay-summary';
import SavingsScreen from '../savings';
import SpendingScreen from '../spending';

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/money': MoneyScreen,
  '(tabs)/settings': SettingsScreen,
  'day/[date]': DayScreen,
  'pay-summary': PaySummaryScreen,
  savings: SavingsScreen,
  spending: SpendingScreen,
};
const files = jest.requireMock('expo-file-system') as {
  __setNextPick: (text: string | null) => void;
};

// Made-up days, rates, places and bills. "Today" is Friday 11 Jan 2030.
const day = (date: string, f: Partial<Entry>): Entry => ({ ...emptyEntry(date), ...f });
const shift = (date: string, f: Partial<Entry> = {}) =>
  day(date, { start: '08:00', end: '16:00', ...f });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2030, 0, 11, 18, 0) });
  useSettings.getState().replaceAll({
    holidays: [],
    hourlyRate: 20,
    finance: {
      ...DEFAULT_FINANCE,
      federalPct: 10,
      bills: [{ id: 'r', name: 'Rent', amount: 1000, per: 'month' }],
    },
    driving: {
      mpg: 25,
      gasPrice: 3.2,
      reimbursePerMile: 0.7,
      routes: [{ from: 'Main office', to: 'Client site', miles: 20 }],
    },
  });
  // Mon–Thu, 8 h each at $20: $640 gross.
  useEntries.setState({
    entries: Object.fromEntries(
      [
        shift('2030-01-07'),
        shift('2030-01-08', { trips: [{ from: 'Main office', to: 'Client site' }] }),
        shift('2030-01-09'),
        shift('2030-01-10'),
      ].map((d) => [d.date, d]),
    ),
  });
});
afterEach(() => jest.useRealTimers());
beforeEach(() => useSpending.setState({ purchases: [] }));

describe('Money tab', () => {
  it('lists where the pay went, line by line, for the month', async () => {
    await renderRouter(routes, { initialUrl: '/money' });
    expect(
      screen.getByText(
        'January 2030 so far · 5 of 31 days counted, so bills and fixed amounts are that share',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Gross pay: $640.00, 32 hours paid at $20.00 an hour'),
    ).toBeOnTheScreen();
    // Taxes: 10% federal ($64) + 7.65% Social Security and Medicare ($48.96).
    expect(screen.getByLabelText('Taxes: minus $112.96')).toBeOnTheScreen();
    expect(screen.getByLabelText('Federal income tax: $64.00')).toBeOnTheScreen();
    expect(screen.getByLabelText('Social Security + Medicare: $48.96')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        /^Take-home pay: \$527\.04, About \$1,508\.\d\d a paycheck \(every 2 weeks\) · \$16\.47 for each hour paid$/,
      ),
    ).toBeOnTheScreen();
    // Rent for Jan 7–11 (5 of 31 days) is $161.29; gas for 20 mi is $2.56.
    expect(screen.getByLabelText('Rent: $161.29')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        'Estimated from miles: $2.56, 20 mi at your MPG and gas price. Import a card statement to use what you really spent.',
      ),
    ).toBeOnTheScreen();
    // The work part, from the miles.
    expect(screen.getByLabelText('Work drives: $2.56, 20 mi in 1 logged drive')).toBeOnTheScreen();
    expect(screen.getByLabelText('Work driving: $2.56')).toBeOnTheScreen();
    // What isn't set up says so.
    expect(screen.getByText('None set up (401(k), health insurance…).')).toBeOnTheScreen();
    expect(screen.getByText('No savings or investment accounts.')).toBeOnTheScreen();
    expect(screen.getByText('No purchases logged.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Left over: $363.19')).toBeOnTheScreen();
    // Reimbursement is shown apart, not counted.
    expect(screen.getByLabelText('Mileage reimbursement: $14.00')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('January: take-home $527, saved $0, left over $363'),
    ).toBeOnTheScreen();
    // The month's column has the exact breakdown.
    await act(async () =>
      fireEvent(screen.getByTestId('chart: 2030 by month'), 'layout', {
        nativeEvent: { layout: { width: 600, height: 240, x: 0, y: 0 } },
      }),
    );
    expect(
      screen.getByLabelText(
        'January 2030 (part). Gross pay $640.00. Taxes $112.96. Deductions $0.00. Saved $0.00. Bills and gas $163.85. Spending $0.00. Left over $363.19',
      ),
    ).toBeOnTheScreen();

    // The year view; nothing is counted before the first logged day.
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Year' })));
    expect(screen.getByText('2030 so far')).toBeOnTheScreen();
    expect(screen.getByLabelText('Left over: $363.19')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Previous year' })));
    expect(screen.getByText(/^Nothing to count in this year/)).toBeOnTheScreen();
  });

  it('adds a partner and the daily commute', async () => {
    const s = useSettings.getState();
    s.update({
      driving: { ...s.driving, commuteMiles: 14 },
      partner: {
        enabled: true,
        name: 'Sam',
        takeHome: 1240,
        paySchedule: 'monthly',
        bills: [{ id: 'g', name: 'Gym', amount: 310, per: 'month' }],
      },
    });
    await renderRouter(routes, { initialUrl: '/money' });
    // Jan 7–11 is 5 of 31 days: $200 of Sam's take-home, $50 of their bills.
    expect(screen.getByLabelText("Sam's take-home: plus $200.00")).toBeOnTheScreen();
    expect(screen.getByLabelText('Gym (Sam): $50.00')).toBeOnTheScreen();
    // Commute: 4 days clocked in × 14 mi = 56 mi, plus the 20 mi drive; gas $9.73.
    expect(
      screen.getByLabelText('Daily commute: $7.17, 56 mi on 4 days clocked in'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Work driving: $9.73')).toBeOnTheScreen();
    // 527.04 + 200 − 161.29 − 50 − 9.73.
    expect(screen.getByLabelText('Left over with Sam: $506.02')).toBeOnTheScreen();

    // Turned off: just yours again.
    await act(async () =>
      useSettings
        .getState()
        .update({ partner: { ...useSettings.getState().partner, enabled: false } }),
    );
    expect(screen.queryByLabelText(/Sam's take-home/)).toBeNull();
    expect(screen.getByLabelText('Left over: $356.02')).toBeOnTheScreen();
  });

  it('takes savings accounts off take-home and keeps an estimated balance', async () => {
    const f = useSettings.getState().finance;
    useSettings.getState().update({
      finance: {
        ...f,
        savings: [
          {
            id: 'e',
            name: 'Emergency fund',
            balance: 1000,
            asOf: '2030-01-06',
            amount: 50,
            unit: 'paycheck',
            saved: true,
          },
        ],
      },
    });
    await renderRouter(routes, { initialUrl: '/money' });
    // $50 × 26 paychecks ÷ 12 months × 5 of 31 days.
    expect(screen.getByLabelText('Emergency fund: $17.47, $50.00 a paycheck')).toBeOnTheScreen();
    expect(screen.getByLabelText('Left over: $345.72')).toBeOnTheScreen();
    // Balance: $1,000 plus about $17.80 for Jan 7–11.
    expect(screen.getByLabelText('Emergency fund: about $1,017.80')).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Edit' })));
    expect(await screen.findByRole('header', { name: 'Money accounts' })).toBeOnTheScreen();
    const balance = screen.getByLabelText('Emergency fund balance, in dollars');
    await act(async () => fireEvent.changeText(balance, '1200'));
    await act(async () => fireEvent(balance, 'blur'));
    // A new balance is as of today.
    expect(useSettings.getState().finance.savings[0]).toMatchObject({
      balance: 1200,
      asOf: '2030-01-11',
    });
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Add Bills account' })),
    );
    const rest = screen.getAllByRole('radio', { name: 'The rest' })[1];
    await act(async () => fireEvent.press(rest));
    expect(useSettings.getState().finance.savings[1]).toMatchObject({
      name: 'Bills account',
      unit: 'rest',
      amount: 0,
    });
    expect(useSettings.getState().finance.savings[1].saved).toBeUndefined();
    expect(screen.getByText(/Gets whatever's left of each paycheck/)).toBeOnTheScreen();
    // The card is paid from it.
    await act(async () =>
      fireEvent.press(
        within(screen.getByLabelText('Card purchases paid from')).getByRole('radio', {
          name: 'Bills account',
        }),
      ),
    );
    expect(useSettings.getState().finance.cardFrom).toBe(
      useSettings.getState().finance.savings[1].id,
    );
  });

  it('takes a bill paid from an account off that account, not off left over twice', async () => {
    const f = useSettings.getState().finance;
    useSettings.getState().update({
      finance: {
        ...f,
        savings: [
          {
            id: 'e',
            name: 'Emergency fund',
            balance: 1000,
            asOf: '2030-01-06',
            amount: 50,
            unit: 'paycheck',
          },
        ],
      },
    });
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () =>
      fireEvent.press(screen.getByRole('radio', { name: 'Emergency fund', checked: false })),
    );
    expect(useSettings.getState().finance.bills[0].from).toBe('e');

    await act(async () => router.push('/money'));
    // $1,000 + about $17.80 from pay − about $164.27 of rent for Jan 7–11.
    expect(await screen.findByLabelText('Emergency fund: about $853.52')).toBeOnTheScreen();
    // Not a savings account: what goes in is still to be spent, so left over keeps it.
    expect(screen.getByLabelText('Left over: $363.19')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Into Emergency fund: $17.47, $50.00 a paycheck'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Rent: $161.29, paid from Emergency fund')).toBeOnTheScreen();

    // Removing the account pays the bill from pay again.
    await act(async () => router.push('/savings'));
    await act(async () =>
      fireEvent.press(await screen.findByRole('button', { name: 'Remove Emergency fund' })),
    );
    expect(useSettings.getState().finance.bills[0].from).toBeUndefined();
  });

  it('counts a bill on the card only for days after the last statement', async () => {
    useSpending.setState({
      purchases: [
        {
          id: 'x',
          date: '2030-01-10',
          amount: 40,
          description: 'GROCER',
          category: 'Groceries',
          source: 'statement',
        },
      ],
    });
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () =>
      fireEvent.press(
        within(screen.getByLabelText('Rent: paid from')).getByRole('radio', {
          name: 'On my card',
        }),
      ),
    );
    expect(useSettings.getState().finance.bills[0]).toMatchObject({ card: true });
    expect(
      screen.getByText(/so it's only counted for days after the last statement/),
    ).toBeOnTheScreen();

    await act(async () => router.push('/money'));
    // Jan 7–11 counted; the statement runs to the 10th, so only the 11th: $1,000 ÷ 31.
    expect(
      await screen.findByLabelText(
        'Rent: $32.26, on your card: $129.03 in your spending below, this until the next statement',
      ),
    ).toBeOnTheScreen();
  });

  it('adds purchases by hand and from a card statement', async () => {
    await renderRouter(routes, { initialUrl: '/money' });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add or import' })));
    expect(await screen.findByRole('header', { name: 'Spending' })).toBeOnTheScreen();

    const amount = screen.getByLabelText('Purchase amount, in dollars');
    await act(async () => fireEvent.changeText(amount, '45'));
    await act(async () => fireEvent(amount, 'blur'));
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Groceries' })));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add purchase' })));
    expect(useSpending.getState().purchases).toMatchObject([
      { date: '2030-01-11', amount: 45, category: 'Groceries', source: 'hand' },
    ]);

    files.__setNextPick(
      [
        'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
        '01/09/2030,01/10/2030,PIZZA PLACE,Food & Drink,Sale,-23.10,',
        '01/10/2030,01/10/2030,SHOE STORE,Shopping,Sale,-60.00,',
        '01/10/2030,01/10/2030,SHELL OIL 55,Gas,Sale,-30.00,',
        '01/10/2030,01/10/2030,Payment Thank You,,Payment,300.00,',
      ].join('\n'),
    );
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Import a statement (CSV)' })),
    );
    expect(
      await screen.findByText('Added 3 purchases. Left out 1 card payment.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Spent $158.10')).toBeOnTheScreen();

    // The same statement again adds nothing.
    files.__setNextPick(
      [
        'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
        '01/09/2030,01/10/2030,PIZZA PLACE,Food & Drink,Sale,-23.10,',
      ].join('\n'),
    );
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Import a statement (CSV)' })),
    );
    expect(await screen.findByText('Nothing new to add. 1 was already here.')).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
    expect(await screen.findByLabelText('Other spending: minus $128.10')).toBeOnTheScreen();
    expect(screen.getByLabelText('Shopping: $60.00')).toBeOnTheScreen();
    // Gas comes from the card now, with the work part broken out.
    expect(
      screen.getByLabelText('On your card: $30.00, Gas purchases on your statements'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Work driving: $2.56')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Rest of your card gas: $27.44, Personal driving'),
    ).toBeOnTheScreen();
    // 363.19 + 2.56 (the estimate) − 30 (card gas) − 128.10.
    expect(screen.getByLabelText('Left over: $207.65')).toBeOnTheScreen();
  });

  it("adds a statement's own categories to the list, and people can add their own", async () => {
    await renderRouter(routes, { initialUrl: '/spending' });
    files.__setNextPick(
      [
        'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
        '2030-01-03,2030-01-04,1001,AMAZON MKTPL*ZZ99,Merchandise,32.18,',
        '2030-01-04,2030-01-05,1001,PHONE COMPANY,Phone/Cable,80.00,',
      ].join('\n'),
    );
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Import a statement (CSV)' })),
    );
    expect(
      await screen.findByText('Added 2 purchases. New category from the statement: Phone/Cable.'),
    ).toBeOnTheScreen();
    expect(useSettings.getState().spendingCategories).toEqual(
      expect.arrayContaining(['Amazon', 'Subscriptions', 'Phone/Cable']),
    );
    expect(
      useSpending
        .getState()
        .purchases.map((p) => p.category)
        .sort(),
    ).toEqual(['Amazon', 'Phone/Cable']);
  });

  it('asks for an hourly rate first', async () => {
    useSettings.getState().update({ hourlyRate: null });
    await renderRouter(routes, { initialUrl: '/money' });
    expect(screen.getByText('Add your hourly rate')).toBeOnTheScreen();
  });
});

describe('Settings: finance and driving', () => {
  it('adds a 401(k) and a bill from the shortcuts', async () => {
    useSettings.getState().update({ finance: DEFAULT_FINANCE });
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add 401(k)' })));
    const field = screen.getByLabelText('401(k) amount, in percent');
    await act(async () => fireEvent.changeText(field, '6'));
    await act(async () => fireEvent(field, 'blur'));
    expect(useSettings.getState().finance.deductions).toMatchObject([
      { name: '401(k)', kind: 'retirement', unit: 'percent', amount: 6, pretax: true },
    ]);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add Phone' })));
    expect(useSettings.getState().finance.bills).toMatchObject([
      { name: 'Phone', per: 'month', amount: 0 },
    ]);
  });
});

describe('Money tab: expected spending and the 401(k) match', () => {
  it('counts your usual spending for the days no statement covers yet', async () => {
    // Statements for November and December: $300 of groceries and $100 of gas a month.
    const buy = (id: string, date: string, amount: number, category: string) => ({
      id,
      date,
      amount,
      description: category,
      category,
      source: 'statement' as const,
    });
    useSpending.setState({
      purchases: [
        buy('a', '2029-11-01', 300, 'Groceries'),
        buy('b', '2029-11-15', 100, 'Gas'),
        buy('c', '2029-12-02', 300, 'Groceries'),
        buy('d', '2029-12-31', 100, 'Gas'),
      ],
    });
    await renderRouter(routes, { initialUrl: '/money' });
    // January 7 to 11 is 5 of 31 days: 5/31 of each month's usual amount.
    expect(screen.getByLabelText('Groceries: $48.39, $48.39 expected')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Expected: $16.13, Your usual gas, for days not on a statement yet'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/Includes \$64\.52 of expected spending for the days after Dec 31/),
    ).toBeOnTheScreen();
    // 363.19 + 2.56 (the gas estimate it replaces) − 16.13 − 48.39.
    expect(screen.getByLabelText('Left over: $301.23')).toBeOnTheScreen();
  });

  it('shows the company match apart from take-home', async () => {
    useSettings.getState().update({
      finance: {
        ...useSettings.getState().finance,
        deductions: [
          { id: 'k', name: '401(k)', kind: 'retirement', amount: 5, unit: 'percent', pretax: true },
        ],
        match: 4,
        matchUnit: 'percent',
      },
    });
    await renderRouter(routes, { initialUrl: '/money' });
    expect(
      screen.getByLabelText(
        'Company 401(k) match: $25.60, Goes into your 401(k), not your paycheck',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Into your 401(k): $57.60, $32.00 from your pay + the match'),
    ).toBeOnTheScreen();
  });

  it('a pay summary fills in the rates and shows in the Year view', async () => {
    useSettings.getState().update({ finance: DEFAULT_FINANCE });
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Enter pay summary' })),
    );
    expect(await screen.findByRole('header', { name: 'Pay summary' })).toBeOnTheScreen();
    const type = async (label: string, value: string) => {
      const field = screen.getByLabelText(label);
      await act(async () => fireEvent.changeText(field, value));
      await act(async () => fireEvent(field, 'blur'));
    };
    await type('Gross pay, in dollars', '50000');
    await type('Regular pay, in dollars', '48000');
    await type('Regular hours, in hours', '960');
    await type('Federal income tax, in dollars', '4000');
    await type('Social Security, in dollars', '3100');
    await type('Medicare, in dollars', '725');
    await type('Your 401(k), in dollars', '2500');
    await type('Other before-tax, in dollars', '500');
    await type('Company 401(k) match, in dollars', '2000');
    expect(screen.getByLabelText('Take-home pay: $39,175.00')).toBeOnTheScreen();
    expect(screen.getByLabelText('Federal income tax: 8.51%')).toBeOnTheScreen();
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Save and fill in my settings' })),
    );
    const s = useSettings.getState();
    expect(s.hourlyRate).toBe(50);
    expect(s.finance).toMatchObject({
      federalPct: 8.51,
      ficaPct: 7.73,
      match: 4,
      matchUnit: 'percent',
      deductions: [{ name: '401(k)', amount: 5, unit: 'percent', pretax: true }],
      paySummary: { asOf: '2030-01-11', gross: 50000, match: 2000 },
    });

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
    await act(async () => router.navigate('/money'));
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Year' })));
    expect(await screen.findByRole('header', { name: 'Your pay summary' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Take-home pay: $39,175.00')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Into your 401(k): $4,500.00 ($2,500.00 from your pay + $2,000.00 company match).',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Pay summary: importing pay statements', () => {
  it('adds up a CSV of paychecks in one tap, and the latest pay rate fills in', async () => {
    useSettings.getState().update({ finance: DEFAULT_FINANCE });
    await renderRouter(routes, { initialUrl: '/pay-summary' });
    files.__setNextPick(
      [
        'Pay Date,Pay Rate,Gross Pay,Federal Tax,Social Security,Medicare,401(k),Company Match,Net Pay',
        '2030-01-04,20.00,1600.00,150,99.20,23.20,80,64,1247.60',
        '2030-01-18,22.50,1800.00,170,111.60,26.10,90,72,1402.30',
      ].join('\n'),
    );
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Import pay statements (CSV)' })),
    );
    expect(
      await screen.findByText(
        'Read 2 paychecks, Jan 4, 2030 to Jan 18, 2030, and saved the totals. Their net pay adds up to $2,649.90, which matches. Your pay rate changed once: $20.00 until Jan 17, 2030, then $22.50. Tap "Save and fill in my settings" to use the rates.',
      ),
    ).toBeOnTheScreen();
    expect(useSettings.getState().finance.paySummary).toMatchObject({
      asOf: '2030-01-18',
      gross: 3400,
      rate: 22.5,
    });
    expect(screen.getByLabelText('Gross pay, in dollars')).toHaveDisplayValue('3400');
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Save and fill in my settings' })),
    );
    expect(useSettings.getState().hourlyRate).toBe(22.5);
    expect(useSettings.getState().earlierRates).toEqual([{ until: '2030-01-17', rate: 20 }]);

    files.__setNextPick('Name,Phone\nA,1');
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Import pay statements (CSV)' })),
    );
    expect(await screen.findByText(/doesn't look like a pay statements file/)).toBeOnTheScreen();
  });
});

describe('Settings: earlier pay rates', () => {
  it('pays the days before a raise at the rate paid then', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: '+ Add an earlier rate' })),
    );
    // Starts as the rate now, up to yesterday.
    expect(useSettings.getState().earlierRates).toEqual([{ until: '2030-01-10', rate: 20 }]);
    const field = screen.getByLabelText('Pay rate until Jan 10, 2030, in dollars');
    await act(async () => fireEvent.changeText(field, '18'));
    await act(async () => fireEvent(field, 'blur'));
    expect(useSettings.getState().earlierRates).toEqual([{ until: '2030-01-10', rate: 18 }]);

    await act(async () => router.navigate('/money'));
    // Mon–Thu (32 h) were all on or before Jan 10.
    expect(
      await screen.findByLabelText(
        'Gross pay: $576.00, 32 hours paid at $18.00, then $20.00 an hour',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Settings: spouse or partner', () => {
  it('turns on, names them, and adds their pay and a bill', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () =>
      fireEvent(screen.getByRole('switch', { name: 'Include in Money' }), 'valueChange', true),
    );
    const name = screen.getByLabelText("Spouse or partner's name");
    await act(async () => fireEvent.changeText(name, 'Sam'));
    await act(async () => fireEvent(name, 'blur'));
    const pay = screen.getByLabelText("Sam's take-home pay per paycheck, in dollars");
    await act(async () => fireEvent.changeText(pay, '1500'));
    await act(async () => fireEvent(pay, 'blur'));
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: "Add Phone (Sam's)" })),
    );
    expect(useSettings.getState().partner).toMatchObject({
      enabled: true,
      name: 'Sam',
      takeHome: 1500,
      paySchedule: 'biweekly',
      bills: [{ name: 'Phone', amount: 0, per: 'month' }],
    });
    // Your own bills are separate.
    expect(useSettings.getState().finance.bills).toHaveLength(1);
  });
});

describe('Settings: taxes', () => {
  it('a tax can be dollars per paycheck instead of a %', async () => {
    useSettings.getState().update({ finance: { ...DEFAULT_FINANCE, federalPct: 12 } });
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(screen.getByLabelText('Federal income tax amount, in percent')).toBeOnTheScreen();
    const [perPaycheck] = screen.getAllByRole('radio', { name: '$ per paycheck' });
    await act(async () => fireEvent.press(perPaycheck));
    // A % doesn't turn into dollars, so it starts again at 0.
    expect(useSettings.getState().finance).toMatchObject({
      federalPct: 0,
      taxUnits: { federal: 'paycheck' },
    });
    const field = screen.getByLabelText('Federal income tax amount, in dollars');
    await act(async () => fireEvent.changeText(field, '145.5'));
    await act(async () => fireEvent(field, 'blur'));
    expect(useSettings.getState().finance.federalPct).toBe(145.5);
  });
});

describe('Day editor: drives', () => {
  it('adds a drive, and typing its miles saves the route for next time', async () => {
    useSettings.getState().update({
      driving: { mpg: null, gasPrice: null, reimbursePerMile: null, routes: [] },
    });
    await renderRouter(routes, { initialUrl: '/day/2030-01-09' });
    await screen.findByRole('header', { name: /2030/ });
    const from = within(screen.getByLabelText('Drive from'));
    await act(async () => fireEvent.press(from.getByRole('radio', { name: 'Main office' })));
    const to = within(screen.getByLabelText('Drive to'));
    await act(async () => fireEvent.press(to.getByRole('radio', { name: 'Vendor' })));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add drive' })));
    expect(useEntries.getState().entries['2030-01-09']).toMatchObject({
      travel: 'Yes',
      trips: [{ from: 'Main office', to: 'Vendor' }],
    });

    const miles = screen.getByLabelText('Miles from Main office to Vendor, in miles');
    await act(async () => fireEvent.changeText(miles, '12.5'));
    await act(async () => fireEvent(miles, 'blur'));
    expect(useSettings.getState().driving.routes).toEqual([
      { from: 'Main office', to: 'Vendor', miles: 12.5 },
    ]);
    expect(screen.getByText('12.5 mi')).toBeOnTheScreen();
  });
});
