import { validDate } from './domain.ts';

export type DebtKind = 'loan' | 'purchase';
export type Debt = {
  kind: DebtKind;
  name: string;
  creditor: string;
  total: number;
  monthly: number;
  count: number;
  firstDue: string;
};
export type DebtPayment = { debtId: string; installment: number; paidOn: string | null; debtVersion: number };

export const debtTitles = { loan: 'Empréstimos', purchase: 'Parcelas' };
export const debtSingular = { loan: 'empréstimo', purchase: 'parcelamento' };

export function installmentDate(firstDue: string, index: number) {
  const year = Number(firstDue.slice(0, 4));
  const month = Number(firstDue.slice(5, 7)) + index - 2;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(Number(firstDue.slice(8)), last);
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export function finalInstallment(debt: Pick<Debt, 'total' | 'monthly' | 'count'>) {
  return debt.total - debt.monthly * (debt.count - 1);
}

export function validDebtTerms(debt: Pick<Debt, 'total' | 'monthly' | 'count' | 'firstDue'>) {
  return Number.isInteger(debt.count) && debt.count >= 1 && debt.count <= 360
    && Number.isSafeInteger(debt.total) && debt.total > 0 && debt.total <= 99_999_999_999
    && Number.isSafeInteger(debt.monthly) && debt.monthly > 0 && debt.monthly <= 99_999_999_999
    && finalInstallment(debt) > 0 && validDate(debt.firstDue)
    && validDate(installmentDate(debt.firstDue, debt.count));
}

export function debtSummary(id: string, debt: Debt, payments: readonly DebtPayment[], today: string) {
  const marks = new Map(payments.filter(payment => payment.debtId === id).map(payment => [payment.installment, payment.paidOn]));
  const installments = Array.from({ length: debt.count }, (_, index) => {
    const number = index + 1;
    const due = installmentDate(debt.firstDue, number);
    const amount = number === debt.count ? finalInstallment(debt) : debt.monthly;
    const paidOn = marks.get(number) ?? null;
    return { number, due, amount, paidOn, overdue: !paidOn && due < today };
  });
  const paid = installments.filter(item => item.paidOn);
  const outstanding = installments.filter(item => !item.paidOn);
  const paidAmount = paid.reduce((sum, item) => sum + item.amount, 0);
  const dueThisMonth = outstanding.filter(item => item.due.slice(0, 7) === today.slice(0, 7));
  return {
    installments, paidCount: paid.length, paidAmount, remaining: debt.total - paidAmount,
    overdueCount: outstanding.filter(item => item.overdue).length,
    dueThisMonth: dueThisMonth.reduce((sum, item) => sum + item.amount, 0),
    next: outstanding[0],
    upcoming: outstanding.find(item => item.due >= today),
  };
}
