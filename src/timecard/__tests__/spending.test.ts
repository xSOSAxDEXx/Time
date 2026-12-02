import {
  categorize,
  mergePurchases,
  parseStatement,
  readStatementDate,
  spendingBetween,
  type Purchase,
} from '../spending';

// Made-up statements in the layouts common US cards download.

const ok = (text: string) => {
  const r = parseStatement(text);
  if (!r.ok) throw new Error(r.message);
  return r;
};

describe('parseStatement', () => {
  it('reads a statement where purchases are negative and payments positive', () => {
    const r = ok(
      [
        'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
        '01/05/2030,01/06/2030,CORNER GROCERY,Groceries,Sale,-54.20,',
        '01/06/2030,01/07/2030,"PIZZA PLACE, MAIN ST",Food & Drink,Sale,-23.10,',
        '01/07/2030,01/07/2030,Payment Thank You-Mobile,,Payment,500.00,',
        '01/08/2030,01/09/2030,SHOE STORE,Shopping,Return,15.00,',
      ].join('\n'),
    );
    expect(r.purchases).toEqual([
      {
        date: '2030-01-05',
        amount: 54.2,
        description: 'CORNER GROCERY',
        category: 'Groceries',
        source: 'statement',
      },
      {
        date: '2030-01-06',
        amount: 23.1,
        description: 'PIZZA PLACE, MAIN ST',
        category: 'Dining',
        source: 'statement',
      },
      {
        date: '2030-01-08',
        amount: -15,
        description: 'SHOE STORE',
        category: 'Shopping',
        source: 'statement',
      },
    ]);
    expect(r.paymentsSkipped).toBe(1);
  });

  it('reads a statement where purchases are positive', () => {
    const r = ok(
      [
        'Date,Description,Card Member,Account #,Amount',
        '1/5/30,FUEL STOP 123,A PERSON,-1001,40.00',
        '1/6/30,STREAMING SERVICE,A PERSON,-1001,15.99',
        '1/9/30,AUTOPAY PAYMENT - THANK YOU,A PERSON,-1001,-300.00',
      ].join('\r\n'),
    );
    expect(r.purchases.map((p) => [p.date, p.amount, p.category])).toEqual([
      ['2030-01-05', 40, 'Gas'],
      ['2030-01-06', 15.99, 'Entertainment'],
    ]);
    expect(r.paymentsSkipped).toBe(1);
  });

  it('reads Debit and Credit columns, with account lines above the header', () => {
    const r = ok(
      [
        'Account,Ending 1001',
        '',
        'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
        '2030-01-05,2030-01-06,1001,HARDWARE BARN,Merchandise,"$1,020.50",',
        '2030-01-06,2030-01-07,1001,CARD AUTOPAY PYMT,Payment/Credit,,500.00',
        '2030-01-07,2030-01-08,1001,HARDWARE BARN,Merchandise,,20.50',
        'not a date,,,,,,',
      ].join('\n'),
    );
    expect(r.purchases.map((p) => [p.date, p.amount])).toEqual([
      ['2030-01-05', 1020.5],
      ['2030-01-07', -20.5],
    ]);
    expect(r.paymentsSkipped).toBe(1);
    expect(r.unreadable).toBe(1);
  });

  it('reads a Capital One–style statement', () => {
    const r = ok(
      [
        'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
        '2030-10-02,2030-10-03,1001,AMAZON MKTPL*ZZ99,Merchandise,32.18,',
        '2030-10-03,2030-10-04,1001,SPOTIFY USA,Entertainment,11.99,',
        '2030-10-04,2030-10-05,1001,CUMBERLAND FARMS 123,Gas/Automotive,45.10,',
        '2030-10-05,2030-10-06,1001,PHONE COMPANY,Phone/Cable,80.00,',
        '2030-10-09,2030-10-09,1001,CAPITAL ONE AUTOPAY PYMT,Payment/Credit,,500.00',
      ].join('\n'),
    );
    expect(r.purchases.map((p) => [p.category, p.amount])).toEqual([
      ['Amazon', 32.18],
      ['Subscriptions', 11.99],
      ['Gas', 45.1],
      ['Phone/Cable', 80],
    ]);
    expect(r.paymentsSkipped).toBe(1);
  });

  it('refuses files that are not statements', () => {
    expect(parseStatement('{"format":"clocked-backup"}').ok).toBe(false);
    expect(parseStatement('Name,Phone\nA,1').ok).toBe(false);
  });
});

describe('helpers', () => {
  it('reads dates', () => {
    expect(readStatementDate('12/31/2030')).toBe('2030-12-31');
    expect(readStatementDate('2/30/2030')).toBeNull();
    expect(readStatementDate('2030-02-03T00:00')).toBe('2030-02-03');
  });

  it('sorts purchases into categories', () => {
    // A merchant in the description wins over the statement's category.
    expect(categorize('AMAZON MKTPL*AB12CD', 'Merchandise')).toBe('Amazon');
    expect(categorize('AMZN Mktp US', 'Merchandise')).toBe('Amazon');
    expect(categorize('Amazon Prime*XY12', 'Other Services')).toBe('Subscriptions');
    expect(categorize('NETFLIX.COM', 'Entertainment')).toBe('Subscriptions');
    expect(categorize('APPLE.COM/BILL', 'Other Services')).toBe('Subscriptions');
    expect(categorize('SHELL OIL 1234', 'Other')).toBe('Gas');
    // Then the statement's category, matched to ours…
    expect(categorize('FUEL STOP 9', 'Gas/Automotive')).toBe('Gas');
    expect(categorize('BIG STORE', 'Merchandise')).toBe('Shopping');
    expect(categorize('AIRLINE CO', 'Airfare')).toBe('Travel');
    // …or kept as the statement has it.
    expect(categorize('PHONE CO', 'Phone/Cable')).toBe('Phone/Cable');
    expect(categorize('BANK', 'FEE/INTEREST CHARGE')).toBe('Fee/Interest Charge');
    // No category on the statement: the description, else Other.
    expect(categorize('Corner Grocery')).toBe('Groceries');
    expect(categorize('Something')).toBe('Other');
  });

  it('leaves out purchases already there when the same statement is loaded again', () => {
    let n = 0;
    const newId = () => `id-${++n}`;
    const row = (date: string, amount: number) => ({
      date,
      amount,
      description: 'Coffee',
      category: 'Dining',
      source: 'statement' as const,
    });
    const first = mergePurchases([], [row('2030-01-05', 4), row('2030-01-05', 4)], newId);
    expect(first.added).toBe(2);
    const again = mergePurchases(
      first.purchases,
      [row('2030-01-05', 4), row('2030-01-05', 4), row('2030-01-06', 4)],
      newId,
    );
    expect([again.added, again.duplicates]).toEqual([1, 2]);
    expect(again.purchases.map((p) => p.date)).toEqual(['2030-01-06', '2030-01-05', '2030-01-05']);
  });

  it('adds up spending by category, refunds taken off', () => {
    const p = (date: string, amount: number, category: string): Purchase => ({
      id: date + amount,
      date,
      amount,
      description: '',
      category,
      source: 'hand',
    });
    const t = spendingBetween(
      [
        p('2030-01-02', 50, 'Groceries'),
        p('2030-01-03', 30, 'Dining'),
        p('2030-01-04', -10, 'Groceries'),
        p('2030-02-01', 99, 'Dining'),
      ],
      '2030-01-01',
      '2030-01-31',
    );
    expect(t).toEqual({
      total: 70,
      count: 3,
      byCategory: [
        ['Groceries', 40],
        ['Dining', 30],
      ],
    });
  });
});
