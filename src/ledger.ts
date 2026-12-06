import type { Category, Expense, Goal, Movement, PaymentMethod, Profile } from './domain.ts';
import type { Debt, DebtPayment } from './debts.ts';

type Values = { category: Category; expense: Expense; goal: Goal; movement: Movement; profile: Profile; payment: PaymentMethod; debt: Debt; debtPayment: DebtPayment };
export type Kind = keyof Values;
type Entry<K extends Kind = Kind> = K extends Kind ? {
  id: string;
  kind: K;
  value: Values[K] | null;
} : never;
export type RecordRow = Entry & { version: number };
export type Draft = Entry & { opId: string };
export type Operation = Draft & { base: number };
export type Conflict = { local: Operation; server: RecordRow | null; reason?: string };
export type Ledger = { records: RecordRow[]; pending: Operation[]; conflicts: Conflict[]; loaded: boolean; lastSyncedAt?: string };
export type Reply = { status: 'ok'; row: RecordRow } | { status: 'conflict'; row: RecordRow | null; reason?: string };

export const emptyLedger: Ledger = { records: [], pending: [], conflicts: [], loaded: false };
function recordKey(row: Entry): string {
  return `${row.kind}:${row.id}`;
}

export function active<K extends Kind>(ledger: Ledger, kind: K): { id: string; value: Values[K] }[] {
  const rows = new Map<string, Values[K] | null>();
  for (const row of [...ledger.records, ...ledger.pending]) {
    if (row.kind === kind) rows.set(row.id, row.value as Values[K] | null);
  }
  return Array.from(rows).flatMap(([id, value]) => value === null ? [] : [{ id, value }]);
}

export function visibleVersion(state: Ledger, kind: Kind, id: string) {
  const latest = state.pending.findLast(item => item.kind === kind && item.id === id);
  return latest ? latest.base + 1 : state.records.find(row => row.kind === kind && row.id === id)?.version ?? 0;
}

export function recordOperation(state: Ledger, operation: Draft, expectedVersion?: number): Ledger {
  const base = expectedVersion ?? visibleVersion(state, operation.kind, operation.id);
  return { ...state, pending: [...state.pending, { ...operation, base } as Operation] };
}

export function receiveReply(state: Ledger, operation: Operation, response: Reply): Ledger {
  const key = recordKey(operation);
  const previous = state.records.find(row => recordKey(row) === key);
  const server = response.row;
  const records = server && (!previous || server.version >= previous.version)
    ? [...state.records.filter(row => recordKey(row) !== key), server] : state.records;
  if (response.status === 'conflict') {
    const local = state.pending.filter(item => recordKey(item) === key).at(-1) ?? operation;
    return {
      ...state, records,
      pending: state.pending.filter(item => recordKey(item) !== key),
      conflicts: [...state.conflicts, { local, server, reason: response.reason }],
    };
  }
  return {
    ...state, records,
    pending: state.pending.filter(item => item.opId !== operation.opId),
  };
}

export function withSnapshot(state: Ledger, snapshot: RecordRow[]): Ledger {
  const records = new Map(state.records.map(row => [recordKey(row), row]));
  for (const row of snapshot) {
    const key = recordKey(row);
    if ((records.get(key)?.version ?? 0) <= row.version) records.set(key, row);
  }
  return { ...state, loaded: true, records: Array.from(records.values()) };
}
