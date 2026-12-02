/**
 * Pay statements as a CSV, one row per paycheck (owner request, 2 Dec
 * 2026: one tap instead of retyping the pay summary). Pure functions.
 *
 * Columns are found by name; only the pay date and gross pay are needed:
 * Pay Date, Pay Rate, Gross Pay, Regular Pay, Regular Hours, Federal Tax,
 * State Tax, Local Tax, Social Security, Medicare, 401(k), Other Pre-Tax,
 * After-Tax, Company Match, Net Pay. The paychecks in the latest year in
 * the file are added up into a pay summary; the latest paycheck's pay rate
 * is the rate now. Where the pay rate changes between paychecks, the
 * earlier rate was paid up to the day before the new one's pay period
 * starts (a Period Start column), else the day before its pay date.
 */
import type { PaySummary } from '@/store/settings';

import { addDays } from './dates';
import type { EarlierRate } from './pay';
import { readAmount, readStatementDate, splitCsvLine } from './spending';
import type { DateKey } from './types';

type Field = Exclude<keyof PaySummary, 'asOf' | 'rate' | 'earlierRates'>;

/** Each summary field and the column names it's read from (lowercase, letters and digits only). */
const COLUMNS: [Field | 'date' | 'rate' | 'net' | 'period', string[]][] = [
  ['date', ['paydate', 'checkdate', 'date']],
  ['period', ['periodstart', 'periodstartdate', 'periodbegin', 'payperiodstart']],
  ['rate', ['payrate', 'rate', 'hourlyrate']],
  ['gross', ['grosspay', 'gross', 'totalgross']],
  ['regularPay', ['regularpay', 'regular']],
  ['hours', ['regularhours', 'hours']],
  ['federal', ['federaltax', 'federalincometax', 'federal', 'fedtax', 'fit']],
  ['state', ['statetax', 'stateincometax', 'state']],
  ['local', ['localtax', 'citytax', 'local']],
  ['socialSecurity', ['socialsecurity', 'socialsecuritytax', 'oasdi', 'ss']],
  ['medicare', ['medicare', 'medicaretax']],
  ['retirement', ['401k', 'retirement', '401kpretax', '403b']],
  ['otherPretax', ['otherpretax', 'pretax', 'otherbeforetax']],
  ['afterTax', ['aftertax', 'aftertaxdeductions', 'otheraftertax']],
  ['match', ['companymatch', 'match', 'employermatch', '401kmatch']],
  ['net', ['netpay', 'net', 'takehome']],
];

const SUMS: Field[] = [
  'gross',
  'hours',
  'regularPay',
  'federal',
  'state',
  'local',
  'socialSecurity',
  'medicare',
  'retirement',
  'otherPretax',
  'afterTax',
  'match',
];

export type PayStatementsResult =
  | {
      ok: true;
      summary: PaySummary;
      paychecks: number;
      first: DateKey;
      last: DateKey;
      /** Net pay added up, when the file has it. */
      netPay: number | null;
      /** Rows from an earlier year, left out. */
      otherYears: number;
      unreadable: number;
    }
  | { ok: false; message: string };

const NOT_PAY =
  "This doesn't look like a pay statements file. It needs a row per paycheck with at least a Pay Date and Gross Pay column.";

const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Reads a pay statements CSV and adds up the latest year's paychecks. */
export function parsePayStatements(text: string): PayStatementsResult {
  if (text.length > 2_000_000) return { ok: false, message: NOT_PAY };
  const lines = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim());
  // The header may have a line or two above it.
  for (let h = 0; h < Math.min(lines.length, 10); h++) {
    const head = splitCsvLine(lines[h]).map(key);
    const col = new Map<string, number>();
    for (const [field, names] of COLUMNS) {
      const i = names.map((n) => head.indexOf(n)).find((x) => x >= 0);
      if (i != null && ![...col.values()].includes(i)) col.set(field, i);
    }
    if (!col.has('date') || !col.has('gross')) continue;

    const rows: { date: DateKey; cells: string[] }[] = [];
    let unreadable = 0;
    for (const line of lines.slice(h + 1)) {
      const cells = splitCsvLine(line);
      const date = readStatementDate(cells[col.get('date')!] ?? '');
      const gross = readAmount(cells[col.get('gross')!]);
      if (!date || gross == null) unreadable++;
      else rows.push({ date, cells });
    }
    if (!rows.length) return { ok: false, message: NOT_PAY };
    rows.sort((a, b) => (a.date < b.date ? -1 : 1));
    const year = rows[rows.length - 1].date.slice(0, 4);
    const thisYear = rows.filter((r) => r.date.startsWith(year));
    const read = (r: { cells: string[] }, f: string) =>
      col.has(f) ? Math.max(0, readAmount(r.cells[col.get(f)!]) ?? 0) : 0;

    const last = thisYear[thisYear.length - 1];
    const summary = { asOf: last.date, rate: read(last, 'rate') } as PaySummary;
    for (const f of SUMS) {
      summary[f] = Math.round(thisYear.reduce((s, r) => s + read(r, f), 0) * 100) / 100;
    }
    // Rate changes across the whole file: each old rate ends the day before the new one starts.
    const earlierRates: EarlierRate[] = [];
    let prev = 0;
    for (const r of rows) {
      const rate = read(r, 'rate');
      if (!rate) continue;
      if (prev && rate !== prev) {
        const start =
          (col.has('period') && readStatementDate(r.cells[col.get('period')!] ?? '')) || r.date;
        earlierRates.push({ until: addDays(start, -1), rate: prev });
      }
      prev = rate;
    }
    if (earlierRates.length) summary.earlierRates = earlierRates;
    return {
      ok: true,
      summary,
      paychecks: thisYear.length,
      first: thisYear[0].date,
      last: last.date,
      netPay: col.has('net')
        ? Math.round(thisYear.reduce((s, r) => s + read(r, 'net'), 0) * 100) / 100
        : null,
      otherYears: rows.length - thisYear.length,
      unreadable,
    };
  }
  return { ok: false, message: NOT_PAY };
}
