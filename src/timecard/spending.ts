/**
 * Spending outside the monthly bills (owner request, 2 Dec 2026): purchases
 * typed in by hand, or read from a credit card or bank statement saved as
 * CSV from the card's website. Pure functions. Nothing is linked to the
 * card itself: no account, and nothing leaves the device.
 *
 * Statements differ by bank, so the reader looks for the columns by name:
 * a date ("Transaction Date", "Date", "Trans. Date", "Posted Date"), a
 * description ("Description", "Payee", "Merchant", "Name"), an optional
 * category, and either one "Amount" column or "Debit" and "Credit" columns.
 * With one amount column, the sign that most rows have is spending (Chase
 * and Bank of America write purchases as negative; Amex and Discover as
 * positive). Card payments ("Payment", "Autopay", "Thank you") are left
 * out: they pay for purchases already counted. Refunds count against
 * spending.
 */
import { isDateKey, toKey } from './dates';
import type { DateKey } from './types';

export type Purchase = {
  id: string;
  date: DateKey;
  /** Dollars spent; negative for a refund. */
  amount: number;
  description: string;
  category: string;
  /** From a statement file, or typed in by hand. */
  source: 'statement' | 'hand';
};

/**
 * The categories to start with. People can add their own, and a
 * statement's own categories that don't fit one of these are kept under
 * the statement's name and added to the list (owner request, 2 Dec 2026).
 */
export const SPENDING_CATEGORIES = [
  'Groceries',
  'Dining',
  'Gas',
  'Amazon',
  'Subscriptions',
  'Shopping',
  'Entertainment',
  'Health',
  'Travel',
  'Home',
  'Other',
];

/** Card gas: shown under Gas on the Money tab, next to the work driving estimate. */
export const GAS = 'Gas';

/** More than anyone keeps; old ones can be removed by month. */
export const MAX_PURCHASES = 20_000;

/** Merchants recognised from the description, whatever the statement's category. */
const MERCHANT_WORDS: [string, RegExp][] = [
  [
    'Subscriptions',
    /netflix|spotify|hulu|disney ?(plus|\+)|\bmax\.com|hbo ?max|paramount\+?|peacock|apple\.com\/bill|itunes|youtube ?(premium|tv)|google \*(youtube|storage|one|play)|amazon prime|prime video|kindle unltd|audible|patreon|siriusxm|xbox|playstation|nintendo|adobe|dropbox|icloud|openai|chatgpt|crunchyroll|microsoft ?\*/i,
  ],
  ['Amazon', /amazon|amzn/i],
  [
    'Gas',
    /\b(shell|exxon|exxonmobil|mobil|sunoco|citgo|irving|cumberland farms|speedway|wawa|sheetz|gulf oil|valero|marathon petro|chevron|circle k|bp)\b|costco gas|sams club fuel/i,
  ],
];

/** A statement's category text → one of ours. */
const CATEGORY_WORDS: [string, RegExp][] = [
  ['Groceries', /grocer|supermarket|food market/i],
  ['Dining', /restaurant|dining|food & drink|fast food|coffee|cafe/i],
  ['Gas', /\bgas\b|fuel|gasoline|service station/i],
  ['Travel', /travel|airline|airfare|air travel|hotel|lodging|car rental|parking|toll/i],
  ['Health', /health|medical|pharmacy|doctor|dental|drugstore/i],
  ['Entertainment', /entertainment|movie|streaming|music|games/i],
  ['Home', /home|hardware|furnish|utilities/i],
  ['Shopping', /shopping|merchandise|retail|department|clothing|electronics/i],
];

/** "Other Services" stays "Other Services"; "PHONE/CABLE" → "Phone/Cable". */
function tidyCategory(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ').slice(0, 40);
  return t === t.toUpperCase()
    ? t.toLowerCase().replace(/(^|[\s/&-])\w/g, (c) => c.toUpperCase())
    : t;
}

/**
 * Which category a purchase goes in: a known merchant (Amazon,
 * subscriptions, gas stations) first, then the statement's category if it
 * matches one of ours, else the statement's own category as it is. With no
 * category on the statement, the description is matched too, else Other.
 */
export function categorize(description: string, statementCategory = ''): string {
  const merchant = MERCHANT_WORDS.find(([, re]) => re.test(description))?.[0];
  if (merchant) return merchant;
  const theirs = statementCategory.trim();
  if (theirs) return CATEGORY_WORDS.find(([, re]) => re.test(theirs))?.[0] ?? tidyCategory(theirs);
  return CATEGORY_WORDS.find(([, re]) => re.test(description))?.[0] ?? 'Other';
}

/** One CSV line → cells (quotes and doubled quotes handled). */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      cells.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

/** "01/15/2030", "1/5/30", "2030-01-15" → "2030-01-15". */
export function readStatementDate(text: string): DateKey | null {
  const t = text.trim();
  const iso = t.slice(0, 10);
  if (isDateKey(iso)) return iso;
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(year, Number(m[1]) - 1, Number(m[2]));
  if (d.getMonth() !== Number(m[1]) - 1) return null;
  return toKey(d);
}

/** "$1,234.56", "(12.00)", "-12" → a number; null if it isn't one. */
export function readAmount(text: string | undefined): number | null {
  if (text == null) return null;
  let t = text.replace(/[$,\s]/g, '');
  if (!t) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(t)) {
    sign = -1;
    t = t.slice(1, -1);
  }
  const n = Number(t);
  return Number.isFinite(n) ? n * sign : null;
}

const findColumn = (head: string[], ...patterns: RegExp[]) => {
  for (const re of patterns) {
    const i = head.findIndex((h) => re.test(h));
    if (i >= 0) return i;
  }
  return -1;
};

const PAYMENT = /payment|autopay|auto-pay|thank you|online pymt|pymt/i;

export type StatementResult =
  | { ok: true; purchases: Omit<Purchase, 'id'>[]; paymentsSkipped: number; unreadable: number }
  | { ok: false; message: string };

const NOT_A_STATEMENT =
  "This doesn't look like a card or bank statement. On your card's website, download the transactions as CSV (sometimes called “Spreadsheet” or “Excel”), then choose that file.";

/** Reads a statement CSV's purchases and refunds. */
export function parseStatement(text: string): StatementResult {
  if (text.length > 5_000_000) return { ok: false, message: NOT_A_STATEMENT };
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  // Some banks put a few lines of account details above the header.
  const headAt = lines
    .slice(0, 15)
    .findIndex((l) => /date/i.test(l) && /amount|debit|credit/i.test(l));
  if (headAt < 0) return { ok: false, message: NOT_A_STATEMENT };
  const head = splitCsvLine(lines[headAt]).map((h) => h.toLowerCase());
  const date = findColumn(head, /trans.*date/, /^date$/, /date/);
  const desc = findColumn(head, /description/, /payee/, /merchant/, /^name$/, /memo/);
  const cat = findColumn(head, /category/);
  const type = findColumn(head, /^type$/, /transaction type/);
  const amount = findColumn(head, /^amount/, /amount/);
  const debit = findColumn(head, /debit/, /withdrawal/);
  const credit = findColumn(head, /credit/, /deposit/);
  if (date < 0 || (amount < 0 && debit < 0)) return { ok: false, message: NOT_A_STATEMENT };

  const rows = lines
    .slice(headAt + 1)
    .filter((l) => l.trim())
    .map(splitCsvLine);
  // With one amount column, spending is the sign most rows have.
  let spendSign = 1;
  if (amount >= 0 && debit < 0) {
    // Payments to the card go the other way, so they don't get a vote.
    const voters = rows.filter(
      (r) =>
        !PAYMENT.test(desc >= 0 ? (r[desc] ?? '') : '') &&
        !/payment/i.test(type >= 0 ? (r[type] ?? '') : ''),
    );
    const negatives = voters.filter((r) => (readAmount(r[amount]) ?? 0) < 0).length;
    spendSign = negatives > voters.length / 2 ? -1 : 1;
  }

  const purchases: Omit<Purchase, 'id'>[] = [];
  let paymentsSkipped = 0;
  let unreadable = 0;
  for (const r of rows) {
    const day = readStatementDate(r[date] ?? '');
    let spent: number | null;
    if (debit >= 0) {
      const d = readAmount(r[debit]);
      const c = credit >= 0 ? readAmount(r[credit]) : null;
      spent = d != null && d !== 0 ? Math.abs(d) : c != null ? -Math.abs(c) : null;
    } else {
      const a = readAmount(r[amount]);
      spent = a == null ? null : a * spendSign;
    }
    if (!day || spent == null) {
      unreadable++;
      continue;
    }
    const description = (desc >= 0 ? r[desc] : '')?.slice(0, 200) || 'Purchase';
    const kind = type >= 0 ? (r[type] ?? '') : '';
    // A payment to the card lowers what's owed; it isn't spending or a refund.
    if (spent < 0 && (PAYMENT.test(description) || /payment/i.test(kind))) {
      paymentsSkipped++;
      continue;
    }
    if (spent === 0) continue;
    const theirs = cat >= 0 ? (r[cat] ?? '') : '';
    purchases.push({
      date: day,
      amount: Math.round(spent * 100) / 100,
      description,
      category: categorize(description, theirs),
      source: 'statement',
    });
  }
  if (!purchases.length && !paymentsSkipped) return { ok: false, message: NOT_A_STATEMENT };
  return { ok: true, purchases, paymentsSkipped, unreadable };
}

const sameKey = (p: Pick<Purchase, 'date' | 'amount' | 'description'>) =>
  `${p.date}|${p.amount.toFixed(2)}|${p.description.toLowerCase()}`;

/**
 * Adds a statement's purchases, leaving out ones already there (the same
 * statement loaded twice, or two that overlap). Two identical purchases on
 * one statement are both kept.
 */
export function mergePurchases(
  existing: Purchase[],
  incoming: Omit<Purchase, 'id'>[],
  newId: () => string,
): { purchases: Purchase[]; added: number; duplicates: number } {
  const have = new Map<string, number>();
  for (const p of existing) have.set(sameKey(p), (have.get(sameKey(p)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const added: Purchase[] = [];
  let duplicates = 0;
  for (const p of incoming) {
    const k = sameKey(p);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n <= (have.get(k) ?? 0)) duplicates++;
    else added.push({ ...p, id: newId() });
  }
  return {
    purchases: [...existing, ...added]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, MAX_PURCHASES),
    added: added.length,
    duplicates,
  };
}

export type SpendingTotals = {
  total: number;
  count: number;
  /** Category → dollars, biggest first. */
  byCategory: [string, number][];
};

/** Spending from `from` to `to` (refunds taken off). */
export function spendingBetween(purchases: Purchase[], from: DateKey, to: DateKey): SpendingTotals {
  const by = new Map<string, number>();
  let total = 0;
  let count = 0;
  for (const p of purchases) {
    if (p.date < from || p.date > to) continue;
    total += p.amount;
    count++;
    by.set(p.category, (by.get(p.category) ?? 0) + p.amount);
  }
  return {
    total,
    count,
    byCategory: [...by].filter(([, n]) => Math.abs(n) >= 0.005).sort((a, b) => b[1] - a[1]),
  };
}
