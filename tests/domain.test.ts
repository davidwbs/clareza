import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarDays, dateInZone, goalBalance, groupCards, parseAmount, report, reportRanges, shiftMonth, spendingBars, validDate } from '../src/domain.ts';
import type { Expense, PaymentMethod } from '../src/domain.ts';
import { paymentAppearance, suggestedCardAppearance } from '../src/paymentAppearance.ts';

const expense = (date: string, amount: number, categoryId = 'food'): Expense => ({ date, amount, categoryId, note: '' });

test('card illustrations infer known names and variants and preserve chosen color for any name', () => {
  assert.equal(suggestedCardAppearance('Meu ITAÚ')?.color, 'blue');
  assert.equal(suggestedCardAppearance('C6 Bank', 'Carbon')?.motif, 'edge');
  assert.equal(suggestedCardAppearance('Cooperativa local'), undefined);
  const userCard: PaymentMethod = { name: 'Nubank', color: 'pine', archived: false, holder: '', type: 'credit' };
  assert.deepEqual(paymentAppearance(userCard).colors, ['#306B5E', '#162E2C']);
});

test('dashboard groups credit and debit by displayed card name and excludes other payment types', () => {
  const method = (id: string, name: string, type: PaymentMethod['type']) => ({ id, value: { name, type, holder: '', color: 'violet' as const, archived: false } });
  const cards = groupCards([method('nc', 'Nubank', 'credit'), method('nd', ' Nubank ', 'debit'), method('px', 'Nubank', 'pix'), method('ic', 'Inter', 'credit')]);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0].modes.credit?.map(item => item.id), ['nc']);
  assert.deepEqual(cards[0].modes.debit?.map(item => item.id), ['nd']);
  assert.equal(cards[1].modes.debit, undefined);
});

test('calendar starts on Monday, shows leap days, and crosses years', () => {
  const grid = calendarDays('2024-02-10');
  assert.equal(grid.length, 35);
  assert.deepEqual(grid.slice(0, 5), [null, null, null, '2024-02-01', '2024-02-02']);
  assert.equal(grid.filter(Boolean).at(-1), '2024-02-29');
  assert.equal(shiftMonth('2026-12-31', 1), '2027-01-01');
});

test('currency input uses Brazilian decimal and grouping separators and exact cents', () => {
  assert.equal(parseAmount('R$ 1.234,56'), 123456);
  assert.equal(parseAmount('42,9'), 4290);
  for (const value of ['0', '12.34', '11,999', '-10,99', '01e2', '1.000.000.000,00']) assert.equal(parseAmount(value), null);
});

test('dates validate leap years and use the account timezone', () => {
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2025-02-29'), false);
  assert.equal(validDate('2024-02-30'), false);
  assert.equal(dateInZone('America/Sao_Paulo', new Date('2026-12-05T01:30:00Z')), '2026-12-04');
});

test('monthly comparisons align partial periods and cap the previous range to February', () => {
  assert.deepEqual(reportRanges('mes', 0, '2024-03-30'), {
    current: { start: '2024-03-01', end: '2024-03-30' }, previous: { start: '2024-02-01', end: '2024-02-29' },
  });
  assert.deepEqual(reportRanges('mes', -1, '2024-03-04'), {
    current: { start: '2024-02-01', end: '2024-02-29' }, previous: { start: '2024-01-01', end: '2024-01-31' },
  });
});

test('weekly, daily and annual ranges use calendar boundaries', () => {
  assert.deepEqual(reportRanges('semana', 0, '2026-01-01'), {
    current: { start: '2025-12-29', end: '2026-01-01' }, previous: { start: '2025-12-22', end: '2025-12-25' },
  });
  assert.equal(reportRanges('dia', 0, '2026-01-01').previous.end, '2025-12-31');
  assert.equal(reportRanges('ano', -1, '2026-05-01').current.end, '2025-12-31');
});

test('chart buckets preserve the period total, including partial weeks and empty months', () => {
  const expenses = [expense('2024-02-01', 1200), expense('2024-02-09', 800), expense('2024-02-11', 5000), expense('2024-01-31', 5000)];
  const feb = report(expenses, 'mes', 0, '2024-02-10');
  const grouped = spendingBars(feb.rows, 'mes', feb.current);
  assert.deepEqual(grouped.map(bar => [bar.label, bar.amount]), [['01–07', 1200], ['08–10', 800]]);
  assert.equal(grouped.reduce((sum, bar) => sum + bar.amount, 0), feb.total);
  const year = report(expenses, 'ano', 0, '2024-03-03');
  assert.deepEqual(spendingBars(year.rows, 'ano', year.current).map(bar => [bar.label, bar.amount]),
    [['Jan', 5000], ['Fev', 7000], ['Mar', 0]]);
});

test('reports show exact category shares, signed variance and a zero-basis state', () => {
  const result = report([
    expense('2026-12-01', 52800), expense('2026-12-03', 123200, 'rent'),
    expense('2026-11-04', 200000), expense('2026-11-06', 900000),
  ], 'mes', 0, '2026-12-05');
  assert.equal(result.total, 176000);
  assert.equal(result.delta, -24000);
  assert.equal(result.variation, -12);
  assert.deepEqual(result.categories.map(row => [row.id, row.share]), [['rent', 70], ['food', 30]]);
  const first = report([expense('2026-12-01', 1500)], 'mes', 0, '2026-12-05');
  assert.equal(first.variation, null);
  assert.equal(first.delta, 1500);
  assert.deepEqual(report([], 'mes', 0, '2026-12-05').categories, []);
});

test('goal balance comes from its deposits and withdrawals', () => {
  const date = '2026-12-05';
  const saved = goalBalance('trip', [
    { goalId: 'trip', date, direction: 'deposit', amount: 90000 },
    { goalId: 'trip', date, direction: 'withdrawal', amount: 10000 },
    { goalId: 'other', date, direction: 'deposit', amount: 100000 },
  ]);
  assert.equal(saved, 80000);
  assert.equal(saved / 200000, 0.4);
});
