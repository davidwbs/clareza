import { dateLabel, expensePaymentTypes, moveDay } from './domain.ts';
import type { Expense } from './domain.ts';
import { installmentDate } from './debts.ts';
import type { Debt, DebtPayment } from './debts.ts';

export type ReminderLead = 0 | 1 | 3;
export type Reminder = { day: string; at: number; count: number };

export function reminderSchedule(debts: readonly { id: string; value: Debt }[], payments: readonly DebtPayment[], lead: ReminderLead, now = new Date()): Reminder[] {
  const paid = new Set(payments.filter(item => item.paidOn).map(item => `${item.debtId}:${item.installment}`));
  const dates = new Map<string, Reminder>();
  for (const { id, value } of debts) {
    for (let index = 1; index <= value.count; index++) {
      if (paid.has(`${id}:${index}`)) continue;
      const day = moveDay(installmentDate(value.firstDue, index), -lead);
      const [year, month, date] = day.split('-').map(Number);
      const at = new Date(year, month - 1, date, 9).getTime();
      if (at <= now.getTime()) continue;
      const reminder = dates.get(day);
      if (reminder) reminder.count++;
      else dates.set(day, { day, at, count: 1 });
    }
  }
  return [...dates.values()].sort((a, b) => a.at - b.at).slice(0, 48);
}

function csvText(input: string) {
  const safe = /^[\t\r\n]|^[\s\u200b-\u200f\u2060\ufeff]*[=+\-@]/.test(input.normalize('NFKC')) ? `'${input}` : input;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function expensesCsv(expenses: readonly Expense[], categories: ReadonlyMap<string, string>, methods: ReadonlyMap<string, string>) {
  const header = 'Data;Categoria;Descrição;Meio de pagamento;Valor (R$)';
  const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date)).map(item => {
    const method = (item.paymentId && methods.get(item.paymentId)) || (item.paymentType ? expensePaymentTypes[item.paymentType] : '');
    const amount = `${Math.floor(item.amount / 100)},${String(item.amount % 100).padStart(2, '0')}`;
    return [dateLabel(item.date), csvText(categories.get(item.categoryId) ?? ''), csvText(item.note), csvText(method), amount].join(';');
  });
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}
