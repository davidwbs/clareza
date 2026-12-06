import { getRandomValues } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { defaultDatabaseDirectory, deleteDatabaseSync, openDatabaseSync } from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

const filename = 'clareza-private.db';
const legacyFilename = 'clareza.db';
const keyName = 'clareza.private-database.v1';
export const deviceOnly = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let connection: SQLiteDatabase | undefined;

function removeLegacyFiles() {
  if (new File(defaultDatabaseDirectory, legacyFilename).exists) deleteDatabaseSync(legacyFilename);
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const file = new File(defaultDatabaseDirectory, legacyFilename + suffix);
    if (file.exists) file.delete();
  }
}

function migrate(db: SQLiteDatabase) {
  if (db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version === 1) return;
  const old = new File(defaultDatabaseDirectory, legacyFilename).exists
    ? openDatabaseSync(legacyFilename, { useNewConnection: true }) : null;
  try {
    db.withTransactionSync(() => {
      db.execSync(`CREATE TABLE IF NOT EXISTS ledgers (owner TEXT PRIMARY KEY, state TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS profile_photos (owner TEXT PRIMARY KEY, photo TEXT NOT NULL);`);
      if (old) {
        for (const { owner, state } of old.getAllSync<{ owner: string; state: string }>('SELECT owner, state FROM ledgers')) {
          db.runSync('INSERT INTO ledgers (owner, state) VALUES (?, ?)', owner, state);
        }
        for (const { owner, photo } of old.getAllSync<{ owner: string; photo: string }>('SELECT owner, photo FROM profile_photos')) {
          db.runSync('INSERT INTO profile_photos (owner, photo) VALUES (?, ?)', owner, photo);
        }
      }
      db.execSync('PRAGMA user_version = 1;');
    });
  } finally { old?.closeSync(); }
}

export function openPrivateDatabase() {
  if (connection) return connection;
  const existing = new File(defaultDatabaseDirectory, filename).exists;
  const db = openDatabaseSync(filename, { useNewConnection: true });
  try {
    if (!db.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version')?.cipher_version) throw new Error('SQLCipher indisponível');
    let key = SecureStore.getItem(keyName, deviceOnly);
    // A missing key must never replace an existing encrypted database.
    if (!key && existing && new File(defaultDatabaseDirectory, filename).size > 0) throw new Error('Chave local indisponível');
    if (!key) {
      key = Array.from(getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      SecureStore.setItem(keyName, key, deviceOnly);
    }
    if (!/^[\da-f]{64}$/.test(key)) throw new Error('Chave local inválida');
    // PRAGMA key does not accept a SQL parameter. Only validated hexadecimal is used here.
    db.execSync(`PRAGMA key = "x'${key}'"; PRAGMA cipher_memory_security = ON;`);
    db.getFirstSync('SELECT name FROM sqlite_master LIMIT 1');
    db.execSync('PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
    migrate(db);
    removeLegacyFiles();
    connection = db;
    return db;
  } catch (error) {
    db.closeSync();
    throw error;
  }
}
