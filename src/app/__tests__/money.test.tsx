import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { useEntries } from '@/store/entries';
import { DEFAULT_FINANCE, useSettings } from '@/store/settings';
import { useSpending } from '@/store/spending';
import { emptyEntry, type Entry } from '@/timecard/types';

import MoneyScreen from '../(tabs)/money';
import SettingsScreen from '../(tabs)/settings';
import TabsLayout from '../(tabs)/_layout';
import DayScreen from '../day/[date]';
import SavingsScreen from '../savings';
import SpendingScreen from '../spending';

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/money': MoneyScreen,
  '(tabs)/settings': SettingsScreen,
  'day/[date]': DayScreen,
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
    expect(screen.getByText('No savings accounts.')).toBeOnTheScreen();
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

  it('takes savings off take-home and keeps an estimated balance', async () => {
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
    await renderRouter(routes, { initialUrl: '/money' });
    // $50 × 26 paychecks ÷ 12 months × 5 of 31 days.
    expect(screen.getByLabelText('Emergency fund: $17.47, $50.00 a paycheck')).toBeOnTheScreen();
    expect(screen.getByLabelText('Left over: $345.72')).toBeOnTheScreen();
    // Balance: $1,000 plus about $17.80 for Jan 7–11.
    expect(screen.getByLabelText('Emergency fund: about $1,017.80')).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Edit' })));
    expect(await screen.findByRole('header', { name: 'Savings accounts' })).toBeOnTheScreen();
    const balance = screen.getByLabelText('Emergency fund balance, in dollars');
    await act(async () => fireEvent.changeText(balance, '1200'));
    await act(async () => fireEvent(balance, 'blur'));
    // A new balance is as of today.
    expect(useSettings.getState().finance.savings[0]).toMatchObject({
      balance: 1200,
      asOf: '2030-01-11',
    });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Add Vacation' })));
    const pct = screen.getAllByRole('radio', { name: '% of take-home' })[1];
    await act(async () => fireEvent.press(pct));
    expect(useSettings.getState().finance.savings[1]).toMatchObject({
      name: 'Vacation',
      unit: 'percent',
      amount: 0,
    });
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
