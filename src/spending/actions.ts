import type { Outcome } from '@/backup/backup';
import { pickStatementText } from '@/backup/fileIO';
import { newId } from '@/components/BillsEditor';
import { useSettings } from '@/store/settings';
import { useSpending } from '@/store/spending';
import { mergePurchases, parseStatement } from '@/timecard/spending';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Asks for a card or bank statement (CSV) and adds its purchases. Ones
 * already there (the same statement loaded again) are left out. Null if
 * the person cancelled.
 */
export async function importStatement(): Promise<Outcome | null> {
  let text: string | null;
  try {
    text = await pickStatementText();
  } catch {
    return { ok: false, message: "That file couldn't be opened. Please try again." };
  }
  if (text == null) return null;
  const parsed = parseStatement(text);
  if (!parsed.ok) return parsed;
  const { purchases, added, duplicates } = mergePurchases(
    useSpending.getState().purchases,
    parsed.purchases,
    newId,
  );
  useSpending.getState().replaceAll(purchases);
  // The statement's own categories that aren't in the list yet are added to it.
  const { spendingCategories, update } = useSettings.getState();
  const fresh = [...new Set(parsed.purchases.map((p) => p.category))].filter(
    (c) => !spendingCategories.includes(c),
  );
  if (fresh.length) update({ spendingCategories: [...spendingCategories, ...fresh] });
  const notes = [
    added ? `Added ${plural(added, 'purchase', 'purchases')}.` : 'Nothing new to add.',
    duplicates ? `${duplicates} ${duplicates === 1 ? 'was' : 'were'} already here.` : '',
    parsed.paymentsSkipped
      ? `Left out ${plural(parsed.paymentsSkipped, 'card payment', 'card payments')}.`
      : '',
    fresh.length
      ? `New ${fresh.length === 1 ? 'category' : 'categories'} from the statement: ${fresh.join(', ')}.`
      : '',
    parsed.unreadable
      ? `${plural(parsed.unreadable, "line couldn't", "lines couldn't")} be read.`
      : '',
  ].filter(Boolean);
  return { ok: true, message: notes.join(' ') };
}
