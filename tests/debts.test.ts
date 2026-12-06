import assert from 'node:assert/strict';
import { test } from 'node:test';
import { debtSummary, installmentDate, validDebtTerms } from '../src/debts.ts';
import type { Debt } from '../src/debts.ts';

const terms: Debt = { kind: 'purchase', name: 'Carnê', creditor: 'Loja', total: 100000, monthly: 33000, count: 3, firstDue: '2024-01-31' };

test('monthly dates end on the last day only in short months and recover the original day', () => {
  assert.deepEqual([1, 2, 3, 4].map(number => installmentDate('2024-01-31', number)),
    ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30']);
  assert.equal(installmentDate('2025-12-31', 2), '2026-01-31');
  assert.equal(validDebtTerms({ ...terms, firstDue: '9998-11-01' }), false);
});

test('amounts sum exactly, payment marks reduce the remaining balance and undo restores it', () => {
  const payments = [1, 2].map(installment => ({ debtId: 'plan', installment, paidOn: '2024-03-04', debtVersion: 1 }));
  const summary = debtSummary('plan', terms, payments, '2024-03-04');
  assert.deepEqual(summary.installments.map(item => item.amount), [33000, 33000, 34000]);
  assert.equal(summary.paidAmount, 66000);
  assert.equal(summary.remaining, 34000);
  assert.equal(summary.dueThisMonth, 34000);
  const reversed = debtSummary('plan', terms, [payments[0], { ...payments[1], paidOn: null }], '2024-03-04');
  assert.equal(reversed.remaining, 67000);
  assert.equal(reversed.overdueCount, 1);
  assert.equal(reversed.next?.number, 2);
  assert.equal(reversed.upcoming?.due, '2024-03-31');
});

test('invalid plans cannot produce a zero or negative installment', () => {
  assert.equal(validDebtTerms(terms), true);
  assert.equal(validDebtTerms({ ...terms, total: 66000 }), false);
  assert.equal(validDebtTerms({ ...terms, count: 0 }), false);
});
