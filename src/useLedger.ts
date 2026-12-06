import NetInfo from '@react-native-community/netinfo';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { applyOperation, clearLedger, fetchSnapshot, loadLedger, saveLedger, storeOfflineUser, supabase } from './backend';
import { recordOperation, receiveReply, visibleVersion, withSnapshot } from './ledger';
import type { Conflict, Draft, Ledger } from './ledger';

type Status = 'waiting' | 'syncing' | 'synced' | 'offline' | 'error';
type Change = Draft extends infer D ? D extends Draft ? Omit<D, 'opId'> : never : never;
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';

export function useLedger(owner: string) {
  const [state, setState] = useState(() => loadLedger(owner));
  const [status, setStatus] = useState<Status>('waiting');
  const current = useRef(state);
  const lifecycle = useRef<AbortController | null>(null);
  const job = useRef<Promise<void> | null>(null);
  const connected = useRef(true);
  const leaving = useRef(false);

  const commit = useCallback((next: Ledger) => {
    saveLedger(owner, next);
    current.current = next;
    setState(next);
  }, [owner]);

  const sync = useCallback(() => {
    const signal = lifecycle.current?.signal;
    if (!signal || signal.aborted || leaving.current || job.current) return;
    if (!connected.current) {
      setStatus('offline');
      return;
    }
    setStatus('syncing');
    job.current = (async () => {
      try {
        do {
          let item = current.current.pending[0];
          while (item && !signal.aborted && !leaving.current) {
            const response = await applyOperation(owner, item, signal);
            if (signal.aborted || leaving.current) return;
            commit(receiveReply(current.current, item, response));
            item = current.current.pending[0];
          }
          const rows = await fetchSnapshot(owner, localZone, signal);
          if (signal.aborted || leaving.current) return;
          const merged = withSnapshot(current.current, rows);
          commit(merged.pending.length ? merged : { ...merged, lastSyncedAt: new Date().toISOString() });
        } while (current.current.pending.length);
        setStatus('synced');
      } catch {
        if (!signal.aborted && !leaving.current) setStatus(connected.current ? 'error' : 'offline');
      } finally {
        job.current = null;
      }
    })();
  }, [owner, commit]);

  useEffect(() => {
    lifecycle.current = new AbortController();
    const unsubscribe = NetInfo.addEventListener(network => {
      const wasConnected = connected.current;
      connected.current = network.isConnected !== false && network.isInternetReachable !== false;
      if (!connected.current) setStatus('offline');
      else if (!wasConnected) sync();
    });
    const foreground = AppState.addEventListener('change', next => { if (next === 'active') sync(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') sync(); }, 30_000);
    sync();
    return () => {
      lifecycle.current?.abort();
      unsubscribe();
      foreground.remove();
      clearInterval(timer);
    };
  }, [sync]);

  const version = (kind: Change['kind'], id: string) => visibleVersion(current.current, kind, id);

  const change = (input: Change, expectedVersion?: number) => {
    commit(recordOperation(current.current, { ...input, opId: randomUUID() }, expectedVersion));
    sync();
  };

  const resolve = (conflict: Conflict, choice: 'discard' | 'apply' | 'copy') => {
    let next = { ...current.current, conflicts: current.current.conflicts.filter(item => item.local.opId !== conflict.local.opId) };
    if (choice !== 'discard') {
      const patch = { ...conflict.local, opId: randomUUID() };
      if (choice === 'copy') patch.id = randomUUID();
      next = recordOperation(next, patch);
    }
    commit(next);
    sync();
  };

  const signOut = async () => {
    leaving.current = true;
    await job.current;
    try {
      const { error } = await supabase!.auth.signOut({ scope: 'local' });
      if (error) throw error;
      clearLedger(owner);
      await storeOfflineUser(null);
    } catch (error) {
      leaving.current = false;
      sync();
      throw error;
    }
  };

  return { state, status, sync, version, change, resolve, signOut };
}
