import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { readReminderLead, requestReminderPermission, saveReminderLead, updateReminderSchedule } from './deviceFeatures';
import { reminderSchedule } from './settingsData';
import type { Reminder, ReminderLead } from './settingsData';
import type { Debt, DebtPayment } from './debts';

export type ReminderStatus = 'loading' | 'off' | 'scheduled' | 'blocked' | 'error';

export function useReminders(owner: string, debts: { id: string; value: Debt }[], payments: DebtPayment[], ready: boolean) {
  const [lead, setLead] = useState<ReminderLead | null | undefined>(undefined);
  const [status, setStatus] = useState<ReminderStatus>('loading');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    void readReminderLead(owner).then(value => { if (active) setLead(value); })
      .catch(() => { if (active) { setStatus('error'); setLead(null); } });
    const foreground = AppState.addEventListener('change', next => { if (next === 'active') setRefresh(value => value + 1); });
    return () => { active = false; foreground.remove(); };
  }, [owner]);

  const scheduleKey = JSON.stringify(lead == null ? null : reminderSchedule(debts, payments, lead));
  useEffect(() => {
    if (!ready || lead === undefined) return;
    let active = true;
    const desired = JSON.parse(scheduleKey) as Reminder[] | null;
    void updateReminderSchedule(owner, desired).then(result => {
      if (active) setStatus(lead === null ? 'off' : result);
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [owner, ready, lead, scheduleKey, refresh]);

  const configure = async (next: ReminderLead | null) => {
    if (next !== null && !await requestReminderPermission()) {
      setStatus('blocked');
      return false;
    }
    await saveReminderLead(owner, next);
    setLead(next);
    setRefresh(value => value + 1);
    return true;
  };

  return { lead, status, configure };
}
