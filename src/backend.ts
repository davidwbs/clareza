import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { fetch as expoFetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { emptyLedger } from './ledger';
import type { Ledger, Operation, RecordRow, Reply } from './ledger';
import type { ThemeMode } from './ui';
import { installAuthCrypto } from './authCrypto';
import { deviceOnly, openPrivateDatabase as db } from './privateDb';
import { httpsOrigin, makeApiFetch } from './transport';
import { isProfilePhoto } from './imagePolicy';
export const preparePrivateStorage = db;

export async function readTheme(): Promise<ThemeMode | null> {
  const value = await SecureStore.getItemAsync('clareza.theme');
  return value === 'light' || value === 'dark' ? value : null;
}

export function writeTheme(theme: ThemeMode) {
  return SecureStore.setItemAsync('clareza.theme', theme);
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const offlineUserKey = `clareza.last-user.${url?.replace(/[^A-Za-z0-9._-]/g, '_') ?? 'unset'}`;
export type Identity = { id: string; email?: string; username?: string };

export async function offlineUser(): Promise<Identity | null> {
  const saved = await SecureStore.getItemAsync(offlineUserKey);
  return saved ? JSON.parse(saved) as Identity : null;
}

// Order identity writes with explicit sign-out, even if it follows sign-in immediately.
let identityWrite = Promise.resolve();
export function storeOfflineUser(user: Identity | null) {
  const write = identityWrite.then(() => user
    ? SecureStore.setItemAsync(offlineUserKey, JSON.stringify(user), deviceOnly)
    : SecureStore.deleteItemAsync(offlineUserKey));
  identityWrite = write.catch(() => {});
  return write;
}

const origin = httpsOrigin(url);
const configured = origin && key && origin !== 'https://seu-projeto.supabase.co' && /^sb_publishable_[\w-]+$/.test(key);
if (configured) installAuthCrypto();

export const supabase = configured
  ? createClient(origin, key, { global: { fetch: makeApiFetch(origin, expoFetch) }, auth: {
    storage: {
      getItem: name => SecureStore.getItemAsync(name),
      setItem: (name, value) => SecureStore.setItemAsync(name, value, deviceOnly),
      removeItem: name => SecureStore.deleteItemAsync(name),
    },
    detectSessionInUrl: false,
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
  } }) : null;

export function readProfilePhoto(owner: string) {
  const photo = db().getFirstSync<{ photo: string }>('SELECT photo FROM profile_photos WHERE owner = ?', owner)?.photo;
  return isProfilePhoto(photo) ? photo : null;
}

export function writeProfilePhoto(owner: string, photo: string | null) {
  if (photo === null) db().runSync('DELETE FROM profile_photos WHERE owner = ?', owner);
  else if (isProfilePhoto(photo)) db().runSync('INSERT INTO profile_photos (owner, photo) VALUES (?, ?) ON CONFLICT(owner) DO UPDATE SET photo = excluded.photo', owner, photo);
  else throw new Error('Foto inválida');
}

export function loadLedger(owner: string): Ledger {
  const row = db().getFirstSync<{ state: string }>('SELECT state FROM ledgers WHERE owner = ?', owner);
  return row ? JSON.parse(row.state) as Ledger : emptyLedger;
}

export function saveLedger(owner: string, state: Ledger) {
  db().runSync('INSERT INTO ledgers (owner, state) VALUES (?, ?) ON CONFLICT(owner) DO UPDATE SET state = excluded.state',
    owner, JSON.stringify(state));
}

export function clearLedger(owner: string) {
  const database = db();
  database.withTransactionSync(() => {
    database.runSync('DELETE FROM ledgers WHERE owner = ?', owner);
    database.runSync('DELETE FROM profile_photos WHERE owner = ?', owner);
  });
  db().execSync('PRAGMA wal_checkpoint(TRUNCATE);');
}

export async function fetchSnapshot(owner: string, zone: string, signal: AbortSignal): Promise<RecordRow[]> {
  const client = supabase!;
  const { data: session } = await client.auth.getSession();
  if (session.session?.user.id !== owner || signal.aborted) throw new Error('Sessão indisponível');
  const rows: RecordRow[] = [];
  let cursor: RecordRow | undefined;
  while (!signal.aborted) {
    const { data, error } = await client.rpc('finance_snapshot_page', {
      p_zone: zone, p_after_kind: cursor?.kind ?? null, p_after_id: cursor?.id ?? null,
    }).setHeader('Authorization', `Bearer ${session.session.access_token}`).abortSignal(signal);
    if (error) throw error;
    if (!Array.isArray(data) || data.length > 500) throw new Error('Página inválida');
    rows.push(...data as RecordRow[]);
    if (data.length < 500) return rows;
    const next = rows.at(-1);
    if (!next || (cursor?.kind === next.kind && cursor.id === next.id)) throw new Error('Cursor inválido');
    cursor = next;
  }
  throw new Error('Sincronização cancelada');
}

export async function applyOperation(owner: string, item: Operation, signal: AbortSignal): Promise<Reply> {
  const client = supabase!;
  const { data: session } = await client.auth.getSession();
  if (session.session?.user.id !== owner || signal.aborted) throw new Error('Sessão indisponível');
  const { data, error } = await client.rpc('finance_apply', {
    p_op: item.opId, p_kind: item.kind, p_id: item.id, p_base: item.base, p_value: item.value,
  }).setHeader('Authorization', `Bearer ${session.session.access_token}`).abortSignal(signal);
  if (error) throw error;
  return data as Reply;
}
