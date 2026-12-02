import { parsePayStatements } from '../payStatements';

// Made-up paychecks only (CLAUDE.md §7).
const HEAD =
  'Pay Date,Pay Rate,Gross Pay,Regular Pay,Regular Hours,Federal Tax,State Tax,Local Tax,Social Security,Medicare,401(k),Other Pre-Tax,After-Tax,Company Match,Net Pay';

describe('parsePayStatements', () => {
  it("adds up the latest year's paychecks, with the latest pay rate", () => {
    const r = parsePayStatements(
      [
        HEAD,
        '2029-12-28,20.00,1600.00,1600.00,80,150,0,0,99.20,23.20,80,0,5,64,1242.60',
        '2030-01-04,20.00,1600.00,1600.00,80,150,0,0,99.20,23.20,80,0,5,64,1242.60',
        '2030-01-18,22.50,"$1,800.00",1800.00,80,170,0,0,111.60,26.10,90,0,5,72,1397.30',
      ].join('\n'),
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.summary).toEqual({
      asOf: '2030-01-18',
      rate: 22.5,
      gross: 3400,
      regularPay: 3400,
      hours: 160,
      federal: 320,
      state: 0,
      local: 0,
      socialSecurity: 210.8,
      medicare: 49.3,
      retirement: 170,
      otherPretax: 0,
      afterTax: 10,
      match: 136,
      // The raise: $20 was paid up to the day before the paycheck at $22.50.
      earlierRates: [{ until: '2030-01-17', rate: 20 }],
    });
    expect([r.paychecks, r.first, r.last, r.netPay, r.otherYears]).toEqual([
      2,
      '2030-01-04',
      '2030-01-18',
      2639.9,
      1,
    ]);
  });

  it('needs only a date and gross pay, finds the header below other lines, and counts bad rows', () => {
    const r = parsePayStatements(
      ['Pay history', '', 'Check Date,Gross,Medicare', '1/10/30,1000,14.5', 'total,2000,29'].join(
        '\r\n',
      ),
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.summary).toMatchObject({ gross: 1000, medicare: 14.5, federal: 0, rate: 0 });
    expect([r.netPay, r.unreadable]).toEqual([null, 1]);
  });

  it('ends each earlier rate the day before the new pay period starts', () => {
    const r = parsePayStatements(
      [
        'Pay Date,Period Start,Pay Rate,Gross Pay',
        '2030-01-11,2029-12-30,20,1600',
        '2030-01-18,2030-01-18,0,500', // a bonus check with no rate
        '2030-01-25,2030-01-13,21,1680',
        '2030-02-08,2030-01-27,21,1680',
        '2030-02-22,2030-02-10,23.1234,1849.87',
      ].join('\n'),
    );
    if (!r.ok) throw new Error(r.message);
    expect(r.summary.rate).toBe(23.1234);
    expect(r.summary.earlierRates).toEqual([
      { until: '2030-01-12', rate: 20 },
      { until: '2030-02-09', rate: 21 },
    ]);
  });

  it('refuses files that are not pay statements', () => {
    expect(parsePayStatements('Transaction Date,Description,Amount\n2030-01-02,Coffee,4').ok).toBe(
      false,
    );
    expect(parsePayStatements(`${HEAD}\n`).ok).toBe(false);
  });
});
