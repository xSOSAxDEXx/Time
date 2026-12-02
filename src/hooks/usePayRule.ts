import { useMemo } from 'react';

import { useSettings } from '@/store/settings';
import type { PayRule } from '@/timecard/pay';

/** The pay settings (CLAUDE.md §3.9), for the estimates. */
export function usePayRule(): PayRule {
  const hourlyRate = useSettings((s) => s.hourlyRate);
  const earlierRates = useSettings((s) => s.earlierRates);
  const overtime = useSettings((s) => s.overtime);
  const timeOffPay = useSettings((s) => s.timeOffPay);
  const capped = useSettings((s) => s.salaryDailyCap);
  const requiredHours = useSettings((s) => s.requiredHours);
  return useMemo(
    () => ({
      hourlyRate,
      earlierRates,
      overtime,
      timeOffPay,
      dailyCapHours: capped ? requiredHours : null,
    }),
    [hourlyRate, earlierRates, overtime, timeOffPay, capped, requiredHours],
  );
}
