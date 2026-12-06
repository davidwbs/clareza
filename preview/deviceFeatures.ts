import type { Reminder, ReminderLead } from '../src/settingsData';

export const remindersAreSimulated = true;
const settingsKey = (owner: string) => `clareza-preview-reminder-lead-${owner}`;

export async function readReminderLead(owner: string): Promise<ReminderLead | null> {
  const value = localStorage.getItem(settingsKey(owner));
  return value === '0' || value === '1' || value === '3' ? Number(value) as ReminderLead : null;
}

export async function saveReminderLead(owner: string, lead: ReminderLead | null) {
  if (lead === null) localStorage.removeItem(settingsKey(owner));
  else localStorage.setItem(settingsKey(owner), String(lead));
}

export async function requestReminderPermission() { return true; }

export async function updateReminderSchedule(owner: string, schedule: Reminder[] | null) {
  localStorage.setItem(`clareza-preview-reminders-${owner}`, JSON.stringify(schedule));
  return 'scheduled' as const;
}

export async function saveCsvFile(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function clearExpiredExports() {}
