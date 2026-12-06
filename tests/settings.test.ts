import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expensesCsv, reminderSchedule } from '../src/settingsData.ts';
import type { Debt } from '../src/debts.ts';

const loan: Debt = { kind: 'loan', name: 'Acordo', creditor: '', total: 30000, monthly: 10000, count: 3, firstDue: '2026-01-31' };

test('reminders respect advance days, group dates and remove paid installments', () => {
  const debts = [{ id: 'one', value: loan }, { id: 'two', value: { ...loan, total: 10000, count: 1 } }];
  const now = new Date(2026, 0, 4, 12);
  const schedule = reminderSchedule(debts, [], 3, now);
  assert.deepEqual(schedule.map(item => [item.day, item.count]), [['2026-01-28', 2], ['2026-02-25', 1], ['2026-03-28', 1]]);
  assert.equal(new Date(schedule[0].at).getHours(), 9);
  const paid = [{ debtId: 'one', installment: 1, debtVersion: 1, paidOn: '2026-01-04' }];
  assert.equal(reminderSchedule(debts, paid, 3, now)[0].count, 1);
  const bothPaid = [...paid, { ...paid[0], debtId: 'two' }];
  assert.equal(reminderSchedule(debts, bothPaid, 3, now).some(item => item.day === '2026-01-28'), false);
  assert.equal(reminderSchedule(debts, [], 0, new Date(2026, 0, 31, 10))[0].day, '2026-02-28');
});

test('CSV formats Brazilian money, quotes entries and neutralizes spreadsheet formulas', () => {
  const csv = expensesCsv([
    { date: '2026-03-01', amount: 1290, categoryId: 'a', note: 'Padaria; "café"', paymentId: 'pix' },
    { date: '2026-02-28', amount: 509, categoryId: 'b', note: ' =1+1', paymentType: 'debit' },
  ], new Map([['a', 'Alimentação'], ['b', 'Lazer']]), new Map([['pix', 'Pix pessoal']]));
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes('28/02/2026;"Lazer";"\' =1+1";"Débito";5,09\r\n'));
  assert.ok(csv.includes('01/03/2026;"Alimentação";"Padaria; ""café""";"Pix pessoal";12,90\r\n'));
});
