export type DateKey = string;
export type Period = 'dia' | 'semana' | 'mes' | 'ano';

export const periods: Record<Period, string> = {
  dia: 'Dia', semana: 'Semana', mes: 'Mês', ano: 'Ano',
};

const dayMs = 86_400_000;
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const money = (cents: number) => currency.format(cents / 100);
export const percentage = (value: number) => `${percent.format(value)}%`;
export const dateLabel = (date: DateKey) => date.split('-').reverse().join('/');
const iso = (date: Date) => date.toISOString().slice(0, 10);
const utc = (date: DateKey) => new Date(`${date}T00:00:00Z`);

export function dateInZone(zone: string, now = new Date()): DateKey {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function validDate(input: string): boolean {
  const date = utc(input);
  return /^\d{4}-\d{2}-\d{2}$/.test(input) && input >= '1900-01-01' && input <= '9998-12-31'
    && Number.isFinite(+date) && iso(date) === input;
}

export function parseAmount(input: string): number | null {
  const value = input.trim().replace(/^R\$\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.replaceAll('.', '').split(',');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 99_999_999_999 ? cents : null;
}

export function moveDay(date: DateKey, days: number): DateKey {
  return iso(new Date(+utc(date) + days * dayMs));
}

type Range = { start: DateKey; end: DateKey };

function bounds(date: DateKey, period: Period): Range {
  if (period === 'dia') return { start: date, end: date };
  const parsed = utc(date);
  if (period === 'semana') {
    const start = moveDay(date, -((parsed.getUTCDay() + 6) % 7));
    return { start, end: moveDay(start, 6) };
  }
  const year = parsed.getUTCFullYear();
  const month = parsed.getUTCMonth();
  const length = period === 'mes' ? 1 : 12;
  const firstMonth = period === 'mes' ? month : 0;
  return {
    start: iso(new Date(Date.UTC(year, firstMonth, 1))),
    end: iso(new Date(Date.UTC(year, firstMonth + length, 0))),
  };
}

export function reportRanges(period: Period, offset: number, today: DateKey) {
  let range = bounds(today, period);
  for (let step = 0; step > offset; step--) range = bounds(moveDay(range.start, -1), period);
  const previous = bounds(moveDay(range.start, -1), period);
  if (offset === 0 && today < range.end) {
    range.end = today;
    const elapsed = (+utc(today) - +utc(range.start)) / dayMs;
    const previousEnd = moveDay(previous.start, elapsed);
    if (previousEnd < previous.end) previous.end = previousEnd;
  }
  return { current: range, previous };
}

export function report(expenses: readonly Expense[], period: Period, offset: number, today: DateKey) {
  const { current, previous } = reportRanges(period, offset, today);
  const totals = new Map<string, number>();
  let total = 0;
  let before = 0;
  const rows: Expense[] = [];
  for (const item of expenses) {
    if (item.date >= current.start && item.date <= current.end) {
      total += item.amount;
      totals.set(item.categoryId, (totals.get(item.categoryId) ?? 0) + item.amount);
      rows.push(item);
    } else if (item.date >= previous.start && item.date <= previous.end) {
      before += item.amount;
    }
  }
  return {
    current, previous, total, before, rows,
    delta: total - before,
    variation: before ? ((total - before) / before) * 100 : null,
    categories: Array.from(totals, ([id, amount]) => ({ id, amount, share: amount / total * 100 }))
      .sort((left, right) => right.amount - left.amount),
  };
}

export type SpendingBar = Range & { label: string; amount: number };
const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function spendingBars(expenses: readonly Expense[], period: Period, range: Range): SpendingBar[] {
  const bars: SpendingBar[] = [];
  for (let start = range.start; start <= range.end;) {
    const last = period === 'ano' ? bounds(start, 'mes').end : moveDay(start, period === 'mes' ? 6 : 0);
    const end = last < range.end ? last : range.end;
    const firstDay = start.slice(8);
    const label = period === 'ano' ? monthLabels[utc(start).getUTCMonth()]
      : start === end ? firstDay : `${firstDay}–${end.slice(8)}`;
    bars.push({ start, end, label, amount: 0 });
    start = moveDay(end, 1);
  }

  for (const item of expenses) {
    if (item.date < range.start || item.date > range.end) continue;
    const elapsed = (+utc(item.date) - +utc(range.start)) / dayMs;
    const monthsElapsed = (Number(item.date.slice(0, 4)) - Number(range.start.slice(0, 4))) * 12
      + Number(item.date.slice(5, 7)) - Number(range.start.slice(5, 7));
    const index = period === 'ano' ? monthsElapsed : Math.floor(elapsed / (period === 'mes' ? 7 : 1));
    bars[index].amount += item.amount;
  }
  return bars;
}

export type Category = { name: string; archived: boolean };
export const paymentTypes = { credit: 'Crédito', debit: 'Débito', pix: 'Pix', transfer: 'Transferência', cash: 'Dinheiro', other: 'Outro' };
export const expensePaymentTypes = { pix: 'Pix', transfer: 'Transferência', cash: 'Dinheiro', boleto: 'Boleto', digitalWallet: 'Carteira digital', credit: 'Crédito', debit: 'Débito' };
export type ExpensePaymentType = keyof typeof expensePaymentTypes;
export type Expense = { amount: number; date: DateKey; categoryId: string; note: string; paymentId?: string | null; paymentType?: ExpensePaymentType | null };
export const paymentColors = {
  violet: ['#6B35AC', '#311748'], amber: ['#A64626', '#552517'], blue: ['#315F9B', '#183252'],
  pine: ['#306B5E', '#162E2C'], graphite: ['#4D485E', '#272436'], rose: ['#A74C6F', '#54243D'],
} as const;
export type PaymentMethod = { name: string; holder: string; model?: string; type: keyof typeof paymentTypes; color: keyof typeof paymentColors; archived: boolean };

export function expensePaymentType(method?: PaymentMethod): ExpensePaymentType | null {
  if (!method) return null;
  if (method.type !== 'other') return method.type;
  const name = method.name.trim().toLocaleLowerCase('pt-BR');
  if (name === 'boleto') return 'boleto';
  return name === 'carteira digital' ? 'digitalWallet' : null;
}

const commonPaymentIds: Partial<Record<ExpensePaymentType, string[]>> = {
  pix: ['common-pix', 'pix'], transfer: ['common-transfer', 'transfer'], cash: ['common-cash'],
  boleto: ['common-boleto'], digitalWallet: ['common-digital-wallet'],
};

export function commonPaymentId(type: ExpensePaymentType, methods: { id: string; value: PaymentMethod }[]) {
  return commonPaymentIds[type]?.find(id => methods.some(item =>
    item.id === id && !item.value.archived && expensePaymentType(item.value) === type)) ?? null;
}
export type CardMode = 'credit' | 'debit';
export type CardScope = { ids: string[]; label: string };
export type CardGroup = {
  key: string; name: string; modes: Partial<Record<CardMode, { id: string; value: PaymentMethod }[]>>;
};

export function groupCards(methods: { id: string; value: PaymentMethod }[]): CardGroup[] {
  const groups = new Map<string, CardGroup>();
  for (const method of methods) {
    const { type, name } = method.value;
    if (type !== 'credit' && type !== 'debit') continue;
    const key = name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
    const group: CardGroup = groups.get(key) ?? { key, name, modes: {} };
    (group.modes[type] ??= []).push(method);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}
export type Goal = { name: string; target: number; deadline: DateKey | null };
export type Movement = { goalId: string; direction: 'deposit' | 'withdrawal'; amount: number; date: DateKey };
export type Profile = { zone: string };

export function goalBalance(goalId: string, movements: readonly Movement[]) {
  return movements.filter(item => item.goalId === goalId).reduce((sum, item) =>
    sum + (item.direction === 'deposit' ? item.amount : -item.amount), 0);
}

export function shiftMonth(date: DateKey, months: number): DateKey {
  const value = utc(date);
  return iso(new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1)));
}

export function calendarDays(month: DateKey): (DateKey | null)[] {
  const { start, end } = bounds(month, 'mes');
  const leading = (utc(start).getUTCDay() + 6) % 7;
  const length = utc(end).getUTCDate();
  return Array.from({ length: Math.ceil((leading + length) / 7) * 7 }, (_, index) =>
    index >= leading && index < leading + length ? moveDay(start, index - leading) : null);
}
