import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Reminder, ReminderLead } from './settingsData';

export const remindersAreSimulated = false;
const channelId = 'clareza-debt-reminders';
const settingsKey = (owner: string) => `clareza.reminder-lead.${owner}`;
const prefix = (owner: string) => `clareza-debt-${owner}-`;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function readReminderLead(owner: string): Promise<ReminderLead | null> {
  const value = await SecureStore.getItemAsync(settingsKey(owner));
  return value === '0' || value === '1' || value === '3' ? Number(value) as ReminderLead : null;
}

export function saveReminderLead(owner: string, lead: ReminderLead | null) {
  return lead === null ? SecureStore.deleteItemAsync(settingsKey(owner)) : SecureStore.setItemAsync(settingsKey(owner), String(lead));
}

function permitted(status: Notifications.NotificationPermissionsStatus) {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return true;
  const channel = await Notifications.getNotificationChannelAsync(channelId)
    ?? await Notifications.setNotificationChannelAsync(channelId, { name: 'Vencimentos', importance: Notifications.AndroidImportance.DEFAULT });
  return channel?.importance !== Notifications.AndroidImportance.NONE;
}

export async function requestReminderPermission() {
  if (!await ensureChannel()) return false;
  const permission = await Notifications.getPermissionsAsync();
  return permitted(permission) || permitted(await Notifications.requestPermissionsAsync());
}

let scheduleWork: Promise<unknown> = Promise.resolve();
export function updateReminderSchedule(owner: string, schedule: Reminder[] | null): Promise<'scheduled' | 'blocked'> {
  const work = scheduleWork.then(async () => {
    const allowed = schedule === null || (await ensureChannel() && permitted(await Notifications.getPermissionsAsync()));
    const desired = new Map((allowed ? schedule ?? [] : []).filter(item => item.at > Date.now())
      .map(item => [`${prefix(owner)}${item.day}`, item]));
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of existing) {
      if (!item.identifier.startsWith(prefix(owner))) continue;
      const wanted = desired.get(item.identifier);
      if (wanted && Number(item.content.data?.at) === wanted.at && Number(item.content.data?.count) === wanted.count) {
        desired.delete(item.identifier);
      } else await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
    for (const [identifier, item] of desired) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: item.count === 1 ? 'Vencimento de parcela' : 'Vencimentos de parcelas',
          body: item.count === 1 ? 'Confira a parcela a vencer no Clareza.' : `Confira ${item.count} parcelas a vencer no Clareza.`,
          data: { at: item.at, count: item.count } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.at), channelId },
      });
    }
    return allowed ? 'scheduled' as const : 'blocked' as const;
  });
  scheduleWork = work.catch(() => {});
  return work;
}

const exportRoot = () => new Directory(Paths.cache, 'clareza-csv');
const exportName = /^clareza-gastos-(?:todos|\d{4}-\d\d-\d\d-\d{4}-\d\d-\d\d)\.csv$/;

export function clearExpiredExports() {
  const threshold = Date.now() - 24 * 60 * 60 * 1000;
  for (const entry of Paths.cache.list()) {
    if (entry instanceof File && exportName.test(entry.name) && (entry.modificationTime ?? Infinity) < threshold) entry.delete();
  }
  const root = exportRoot();
  if (!root.exists) return;
  for (const entry of root.list()) {
    if (entry instanceof Directory && /^[a-f0-9-]{36}$/i.test(entry.name) && (entry.info().modificationTime ?? Infinity) < threshold) entry.delete();
  }
}

export async function saveCsvFile(filename: string, content: string) {
  if (!exportName.test(filename)) throw new Error('Nome de exportação inválido.');
  if (!await Sharing.isAvailableAsync()) throw new Error('Compartilhamento indisponível.');
  try { clearExpiredExports(); } catch { /* An expired file cannot block sharing. */ }
  const directory = new Directory(exportRoot(), randomUUID());
  try {
    directory.create({ intermediates: true });
    const file = new File(directory, filename);
    file.create();
    file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Salvar ou compartilhar gastos' });
  } catch (error) {
    try { if (directory.exists) directory.delete(); } catch { /* A later cleanup can retry. */ }
    throw error;
  }
}
