import assert from 'node:assert/strict';
import { test } from 'node:test';
import { active, emptyLedger, receiveReply, recordOperation, visibleVersion, withSnapshot } from '../src/ledger.ts';
import type { Draft, RecordRow } from '../src/ledger.ts';

const entry = (opId: string, amount: number): Draft => ({
  kind: 'expense', id: 'expense-1', opId, value: { amount, date: '2026-12-05', categoryId: 'outros', note: '' },
});
const row = (version: number, amount: number): RecordRow => ({ ...entry('ack', amount), version });

test('consecutive offline mutations survive serialization and advance from the visible version', () => {
  let ledger = recordOperation(emptyLedger, entry('a', 1000));
  ledger = recordOperation(ledger, entry('b', 2000));
  ledger = JSON.parse(JSON.stringify(ledger));
  assert.deepEqual(ledger.pending.map(item => item.base), [0, 1]);
  ledger = receiveReply(ledger, ledger.pending[0], { status: 'ok', row: row(1, 1000) });
  assert.equal(active(ledger, 'expense')[0].value.amount, 2000);
  assert.equal(ledger.pending[0].base, 1);
  ledger = receiveReply(ledger, ledger.pending[0], { status: 'ok', row: row(2, 2000) });
  assert.equal(ledger.pending.length, 0);
  assert.equal(active(ledger, 'expense').length, 1);
});

test('a remote change received while a form is open does not replace the form base', () => {
  let ledger = withSnapshot(emptyLedger, [row(1, 4000)]);
  const base = visibleVersion(ledger, 'expense', 'expense-1');
  ledger = withSnapshot(ledger, [row(2, 7000)]);
  ledger = recordOperation(ledger, entry('offline', 5000), base);
  assert.equal(ledger.pending[0].base, 1);
  ledger = receiveReply(ledger, ledger.pending[0], { status: 'conflict', row: row(2, 7000) });
  assert.equal(active(ledger, 'expense')[0].value.amount, 7000);
  assert.deepEqual(ledger.conflicts[0].local.value, entry('offline', 5000).value);
});

test('remote deletion wins over a stale update with recovery information retained', () => {
  const deleted: RecordRow = { kind: 'expense', id: 'expense-1', version: 2, value: null };
  let ledger = withSnapshot(emptyLedger, [row(1, 5000)]);
  ledger = recordOperation(ledger, entry('offline', 6000));
  ledger = receiveReply(ledger, ledger.pending[0], { status: 'conflict', row: deleted });
  ledger = withSnapshot(ledger, [row(1, 5000)]);
  assert.equal(active(ledger, 'expense').length, 0);
  assert.equal(ledger.pending.length, 0);
  assert.equal(ledger.conflicts[0].server?.value, null);
});
