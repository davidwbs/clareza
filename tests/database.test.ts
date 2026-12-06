import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import type { RecordRow, Reply } from '../src/ledger.ts';

test('migration isolates accounts, recovers history, detects conflicts and deduplicates retries', async () => {
  const db = new PGlite();
  const first = randomUUID();
  const second = randomUUID();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    `);
    await db.query('insert into auth.users values ($1), ($2)', [first, second]);
    const migration = new URL('../supabase/migrations/202612050001_ledger.sql', import.meta.url);
    await db.exec(await readFile(migration, 'utf8'));
    const walletMigration = new URL('../supabase/migrations/202612050002_wallet.sql', import.meta.url);
    await db.exec(await readFile(walletMigration, 'utf8'));
    const defaultMethods = new URL('../supabase/migrations/202612050003_common_payment_methods.sql', import.meta.url);
    await db.exec(await readFile(defaultMethods, 'utf8'));
    const installments = new URL('../supabase/migrations/202612050004_installments.sql', import.meta.url);
    await db.exec(await readFile(installments, 'utf8'));
    const hardening = new URL('../supabase/migrations/202612050005_validate_financial_payloads.sql', import.meta.url);
    await db.exec(await readFile(hardening, 'utf8'));
    const pages = new URL('../supabase/migrations/202612050006_paginate_finance_snapshot.sql', import.meta.url);
    await db.exec(await readFile(pages, 'utf8'));

    const signIn = (uid: string) => db.query("select set_config('test.uid', $1, false)", [uid]);
    const snapshot = async (zone = 'America/Sao_Paulo') =>
      (await db.query<{ value: RecordRow[] }>('select public.finance_snapshot($1) value', [zone])).rows[0].value;
    const apply = async (kind: string, id: string, base: number, data: object | null, op = randomUUID()) =>
      (await db.query<{ value: Reply }>('select public.finance_apply($1, $2, $3, $4, $5::jsonb) value',
        [op, kind, id, base, data === null ? null : JSON.stringify(data)])).rows[0].value;

    await db.exec('set role anon');
    await assert.rejects(snapshot(), /permission denied/);
    await assert.rejects(apply('expense', 'missing-session', 0, null), /permission denied/);
    await db.exec('set role authenticated');
    await assert.rejects(snapshot(), /Sessão necessária/);
    await signIn(first);
    assert.equal((await snapshot()).filter(row => row.kind === 'category').length, 6);
    assert.equal((await snapshot()).filter(row => row.kind === 'payment').length, 5);
    const cash = (await snapshot()).find(row => row.kind === 'payment' && row.id === 'common-cash');
    assert.ok(cash?.value);
    assert.equal((await apply('payment', 'common-cash', 1, { ...cash.value, archived: true })).status, 'ok');
    assert.equal((await snapshot()).filter(row => row.kind === 'payment').length, 5);
    assert.equal((await snapshot()).find(row => row.id === 'common-cash')?.value?.archived, true);
    assert.deepEqual((await snapshot('Asia/Tokyo')).find(row => row.kind === 'profile')?.value, { zone: 'America/Sao_Paulo' });
    await assert.rejects(db.query('select * from public.finance_records'), /permission denied/);
    await assert.rejects(db.query('select * from public.finance_receipts'), /permission denied/);
    await assert.rejects(db.query('select clareza_private.finance_apply(null, null, null, null, null)'), /permission denied/);

    const expense = { amount: 1290, note: 'Almoço', date: '2026-12-05', categoryId: 'alimentacao' };
    const op = randomUUID();
    const added = await apply('expense', 'local-entry', 0, expense, op);
    assert.equal(added.status, 'ok');
    assert.deepEqual(await apply('expense', 'local-entry', 0, expense, op), added);
    assert.equal((await snapshot()).filter(row => row.kind === 'expense').length, 1);
    const generic = await apply('expense', 'generic-credit', 0, { ...expense, paymentId: null, paymentType: 'credit' });
    assert.equal((await apply('expense', 'unexpected-field', 0, { ...expense, extra: 'Dado fora do contrato' })).status, 'conflict');
    assert.equal((await apply('expense', 'large-record', 0, { ...expense, note: 'a'.repeat(4096) })).status, 'conflict');
    assert.equal((await apply('expense', 'invalid-method', 0, { ...expense, paymentType: 'indefinido' })).status, 'conflict');
    assert.equal(generic.status, 'ok');
    assert.equal(generic.row?.value?.paymentType, 'credit');
    assert.equal(generic.row?.value?.paymentId, null);
    const debt = { name: 'Carnê', kind: 'purchase', creditor: 'Loja', total: 100000, monthly: 33000, count: 3, firstDue: '2026-01-31' };
    const mark = { debtId: 'loan-1', debtVersion: 1, installment: 1, paidOn: '2026-02-01' };
    assert.equal((await apply('debt', 'loan-1', 0, debt)).status, 'ok');
    assert.equal((await apply('debt', 'invalid-plan', 0, { ...debt, total: 50000 })).status, 'conflict');
    assert.equal((await apply('debtPayment', 'loan-1:4', 0, { ...mark, installment: 4 })).status, 'conflict');
    assert.equal((await apply('debtPayment', 'alternate-mark', 0, mark)).status, 'conflict');
    const markOpId = randomUUID();
    const marked = await apply('debtPayment', 'loan-1:1', 0, mark, markOpId);
    assert.equal(marked.status, 'ok');
    assert.deepEqual(await apply('debtPayment', 'loan-1:1', 0, mark, markOpId), marked);
    assert.equal((await apply('debt', 'loan-1', 1, { ...debt, monthly: 32000 })).status, 'conflict');
    assert.equal((await apply('debtPayment', 'loan-1:1', 1, { ...mark, paidOn: null })).status, 'ok');
    assert.equal((await apply('debt', 'loan-1', 1, { ...debt, monthly: 32000 })).status, 'ok');
    assert.equal((await apply('debtPayment', 'loan-1:1', 2, mark)).status, 'conflict');
    assert.equal((await apply('debtPayment', 'loan-1:1', 2, { ...mark, debtVersion: 2 })).status, 'ok');
    const card = { name: 'Nubank', holder: 'Marina', model: 'Platinum', color: 'violet', type: 'credit', archived: false };
    assert.equal((await apply('payment', 'purple-card', 0, card)).status, 'ok');
    assert.equal((await apply('expense', 'card-entry', 0, { ...expense, paymentId: 'purple-card' })).status, 'ok');
    assert.equal((await apply('expense', 'unknown-payment', 0, { ...expense, paymentId: 'missing-card' })).status, 'conflict');
    assert.equal((await apply('payment', 'purple-card', 1, { ...card, archived: true })).status, 'ok');
    assert.equal((await apply('expense', 'invalid-date', 0, { ...expense, date: '2026-02-30' })).status, 'conflict');
    assert.equal((await apply('expense', 'invalid-amount', 0, { ...expense, amount: 12.5 })).status, 'conflict');
    assert.equal((await apply('goal', 'travel', 0, { name: 'Viagem', target: 200000, deadline: null })).status, 'ok');
    assert.equal((await apply('movement', 'deposit', 0, { goalId: 'travel', amount: 80000, direction: 'deposit', date: expense.date })).status, 'ok');

    await signIn(second);
    assert.equal((await snapshot()).some(row => row.kind === 'debt' || row.kind === 'debtPayment'), false);
    assert.equal((await apply('debtPayment', 'loan-1:1', 0, { ...mark, debtVersion: 2 })).status, 'conflict');
    assert.equal((await snapshot()).some(row => ['expense', 'goal', 'movement'].includes(row.kind)), false);
    assert.equal((await snapshot()).some(row => row.kind === 'payment' && row.id === 'purple-card'), false);
    assert.equal((await snapshot()).filter(row => row.kind === 'payment').length, 5);
    assert.equal((await apply('expense', 'foreign-payment', 0, { ...expense, paymentId: 'purple-card' })).status, 'conflict');
    assert.equal((await apply('movement', 'foreign-deposit', 0, { goalId: 'travel', amount: 100, direction: 'deposit', date: expense.date })).status, 'conflict');
    assert.deepEqual(await apply('expense', 'local-entry', 1, { ...expense, amount: 3000 }), { status: 'conflict', row: null });

    await signIn(first);
    assert.equal((await snapshot()).some(row => row.kind === 'movement' && row.id === 'deposit'), true);
    const cardExpense = (await snapshot()).find(row => row.kind === 'expense' && row.id === 'card-entry');
    assert.equal(cardExpense?.kind === 'expense' && cardExpense.value?.paymentId, 'purple-card');
    const edited = await apply('expense', 'local-entry', 1, { ...expense, amount: 2500 });
    assert.equal(edited.status, 'ok');
    assert.deepEqual(await apply('expense', 'local-entry', 1, { ...expense, amount: 3300 }), { status: 'conflict', row: edited.row });
    const deleted = await apply('expense', 'local-entry', 2, null);
    assert.equal(deleted.status, 'ok');
    assert.deepEqual(await apply('expense', 'local-entry', 3, expense), { status: 'conflict', row: deleted.row });
    assert.equal((await snapshot()).find(row => row.id === 'local-entry')?.value, null);

    await db.exec('reset role');
    await db.query(`insert into public.finance_records(owner, kind, id, value)
      select $1, 'expense', 'page-test-' || lpad(n::text, 4, '0'), $2::jsonb
      from generate_series(1, 501) n`, [first, JSON.stringify(expense)]);
    const page = async (cursor?: RecordRow) =>
      (await db.query<{ value: RecordRow[] }>('select public.finance_snapshot_page($1, $2, $3) value',
        ['America/Sao_Paulo', cursor?.kind ?? null, cursor?.id ?? null])).rows[0].value;
    await db.exec('set role anon');
    await assert.rejects(page(), /permission denied/);
    await db.exec('set role authenticated');
    await signIn(first);
    const firstPage = await page();
    assert.equal(firstPage.length, 500);
    const remainder = await page(firstPage.at(-1));
    assert.equal(new Set([...firstPage, ...remainder].map(row => `${row.kind}:${row.id}`)).size, (await snapshot()).length);
    assert.equal([...firstPage, ...remainder].filter(row => row.id.startsWith('page-test-')).length, 501);
    await signIn(second);
    assert.equal((await page()).some(row => row.id.startsWith('page-test-')), false);
  } finally {
    await db.close();
  }
});
