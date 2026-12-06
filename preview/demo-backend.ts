import type { Identity as NativeIdentity } from '../src/backend';
import { dateInZone, moveDay, reportRanges, shiftMonth } from '../src/domain';
import { installmentDate } from '../src/debts';
import type { PaymentMethod } from '../src/domain';
import { emptyLedger } from '../src/ledger';
import type { Ledger, Operation, RecordRow, Reply } from '../src/ledger';
import type { ThemeMode } from '../src/ui';
import { isProfilePhoto } from '../src/imagePolicy';

export type Identity = NativeIdentity;
export function preparePrivateStorage() {}
const demoEmail = 'admin@clareza.exemplo';
const demoPassword = 'admin';
const demoCode = '123456';
const user = { id: 'demo-clareza', email: demoEmail, user_metadata: { username: 'Demonstração' } };
const storageKey = 'clareza-preview-v1';
const themeKey = 'clareza-preview-theme';
const photoKey = 'clareza-preview-photo';
const sessionKey = 'clareza-preview-signed-in';
const temporaryPhotos = new Map<string, string>();

export function readProfilePhoto(owner: string) {
  if (owner !== user.id) return temporaryPhotos.get(owner) ?? null;
  try {
    const photo = localStorage.getItem(photoKey);
    return isProfilePhoto(photo) ? photo : null;
  } catch { return null; }
}

export function writeProfilePhoto(owner: string, value: string | null) {
  if (value !== null && !isProfilePhoto(value)) throw new Error('Foto inválida');
  if (owner !== user.id) {
    if (value) temporaryPhotos.set(owner, value);
    else temporaryPhotos.delete(owner);
    return;
  }
  if (value) localStorage.setItem(photoKey, value);
  else localStorage.removeItem(photoKey);
}

export async function readTheme(): Promise<ThemeMode | null> {
  const mode = localStorage.getItem(themeKey);
  const theme = mode === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  return theme;
}

export async function writeTheme(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
  localStorage.setItem(themeKey, mode);
}
const zone = 'America/Sao_Paulo';
const today = dateInZone(zone);
const { current, previous } = reportRanges('mes', 0, today);
const monthDay = (offset: number) => {
  const date = moveDay(current.start, offset);
  return date <= today ? date : today;
};
const categories = [
  ['food', 'Alimentação'], ['home', 'Moradia'], ['rides', 'Transporte'],
  ['fun', 'Lazer'], ['health', 'Saúde'], ['other', 'Outros'],
];
const commonMethods: RecordRow[] = [
  { kind: 'payment', id: 'pix', version: 1, value: { name: 'Pix pessoal', holder: '', type: 'pix', color: 'pine', archived: false } },
  { kind: 'payment', id: 'transfer', version: 1, value: { name: 'Transferência', holder: '', type: 'transfer', color: 'blue', archived: false } },
  { kind: 'payment', id: 'common-cash', version: 1, value: { name: 'Dinheiro', holder: '', type: 'cash', color: 'graphite', archived: false } },
  { kind: 'payment', id: 'common-boleto', version: 1, value: { name: 'Boleto', holder: '', type: 'other', color: 'amber', archived: false } },
  { kind: 'payment', id: 'common-digital-wallet', version: 1, value: { name: 'Carteira digital', holder: '', type: 'other', color: 'violet', archived: false } },
];
const extraCards: { id: string; name: string; model: string; color: PaymentMethod['color']; credit: [number, string, string]; debit: [number, string, string] }[] = [
  { id: 'inter', name: 'Inter', model: 'Gold', color: 'amber', credit: [15990, 'food', 'Jantar com amigos'], debit: [4250, 'rides', 'Estacionamento'] },
  { id: 'xp', name: 'XP', model: 'Infinite', color: 'graphite', credit: [28980, 'fun', 'Ingressos para o show'], debit: [6870, 'food', 'Padaria'] },
  { id: 'mercado-pago', name: 'Mercado Pago', model: 'Visa', color: 'blue', credit: [12490, 'other', 'Compras online'], debit: [3590, 'food', 'Café e lanche'] },
  { id: 'itau', name: 'Itaú', model: 'Platinum', color: 'rose', credit: [23900, 'home', 'Itens para casa'], debit: [7650, 'food', 'Mercado do bairro'] },
  { id: 'c6', name: 'C6 Bank', model: 'Carbon', color: 'pine', credit: [18950, 'rides', 'Revisão da bicicleta'], debit: [4900, 'health', 'Farmácia do bairro'] },
];
const extraRecords = extraCards.flatMap((card, index) => (['credit', 'debit'] as const).flatMap((type): RecordRow[] => {
  const id = `sample-${card.id}-${type}`;
  const [amount, categoryId, note] = card[type];
  return [
    { kind: 'payment', id, version: 1, value: { name: card.name, holder: 'Marina Costa', model: type === 'credit' ? card.model : '', type, color: card.color, archived: false } },
    { kind: 'expense', id: `${id}-expense`, version: 1, value: { amount, date: monthDay((index + (type === 'debit' ? 1 : 0)) % 5), categoryId, note, paymentId: id } },
  ];
}));
const samplePayments: RecordRow[] = [
  { kind: 'payment', id: 'nubank', version: 1, value: { name: 'Nubank', holder: 'Marina Costa', model: 'Platinum', type: 'credit', color: 'violet', archived: false } },
  { kind: 'payment', id: 'nubank-debit', version: 1, value: { name: 'Nubank', holder: 'Marina Costa', type: 'debit', color: 'violet', archived: false } },
];
const loanDue = moveDay(shiftMonth(today, -2), 11);
const purchaseDue = moveDay(shiftMonth(today, -3), 17);
const debtExamples: RecordRow[] = [
  { kind: 'debt', id: 'demo-loan', version: 1, value: { kind: 'loan', name: 'Empréstimo pessoal', creditor: 'Banco Horizonte', total: 480000, monthly: 40000, count: 12, firstDue: loanDue } },
  { kind: 'debtPayment', id: 'demo-loan:1', version: 1, value: { debtId: 'demo-loan', debtVersion: 1, installment: 1, paidOn: loanDue } },
  { kind: 'debtPayment', id: 'demo-loan:2', version: 1, value: { debtId: 'demo-loan', debtVersion: 1, installment: 2, paidOn: installmentDate(loanDue, 2) } },
  { kind: 'debt', id: 'demo-purchase', version: 1, value: { kind: 'purchase', name: 'Carnê da geladeira', creditor: 'Casas Bahia', total: 239880, monthly: 19990, count: 12, firstDue: purchaseDue } },
  { kind: 'debtPayment', id: 'demo-purchase:1', version: 1, value: { debtId: 'demo-purchase', debtVersion: 1, installment: 1, paidOn: purchaseDue } },
  { kind: 'debtPayment', id: 'demo-purchase:2', version: 1, value: { debtId: 'demo-purchase', debtVersion: 1, installment: 2, paidOn: installmentDate(purchaseDue, 2) } },
];
const seed: RecordRow[] = [
  { kind: 'profile', id: 'default', version: 1, value: { zone } },
  ...samplePayments,
  ...commonMethods,
  ...categories.map(([id, name]): RecordRow => ({ kind: 'category', id, version: 1, value: { name, archived: false } })),
  ...[
    ['g1', 90000, current.start, 'home', 'Aluguel', 'transfer'],
    ['g2', 32860, today, 'food', 'Compras da semana', 'nubank'],
    ['g3', 15000, monthDay(1), 'food', 'Feira', 'pix'],
    ['g4', 15350, monthDay(2), 'rides', 'Combustível', 'nubank-debit'],
    ['g5', 11900, monthDay(3), 'fun', 'Cinema e jantar', 'nubank'],
    ['g6', 13340, today, 'health', 'Farmácia', 'pix'],
    ['g7', 204500, previous.start, 'other', 'Despesas do mês anterior'],
  ].map(([id, amount, date, categoryId, note, paymentId]): RecordRow => ({
    kind: 'expense', id: String(id), version: 1, value: { amount: Number(amount), date: String(date), categoryId: String(categoryId), note: String(note), paymentId: paymentId ? String(paymentId) : null },
  })),
  { kind: 'goal', id: 'trip', version: 1, value: { name: 'Viagem de férias', target: 200000, deadline: moveDay(today, 90) } },
  { kind: 'goal', id: 'reserve', version: 1, value: { name: 'Reserva de emergência', target: 500000, deadline: null } },
  { kind: 'movement', id: 'travel-start', version: 1, value: { goalId: 'trip', amount: 80000, date: current.start, direction: 'deposit' } },
  { kind: 'movement', id: 'reserve-start', version: 1, value: { goalId: 'reserve', amount: 320000, date: current.start, direction: 'deposit' } },
  ...extraRecords,
  ...debtExamples,
];

let saved: Ledger = { ...emptyLedger, loaded: true, records: seed };
try {
  const stored = localStorage.getItem(storageKey);
  if (stored) {
    saved = JSON.parse(stored);
    const key = (row: RecordRow | Operation) => `${row.kind}:${row.id}`;
    const existing = new Set([...saved.records, ...saved.pending].map(key));
    const localChanges = new Set(saved.pending.map(key));
    const examples = new Map(seed.filter(row => row.kind === 'expense').map(row => [row.id, row]));
    saved.records = saved.records.map(row => {
      const example = examples.get(row.id);
      if (row.kind !== 'expense' || example?.kind !== 'expense' || !row.value || !example.value?.paymentId
        || row.version !== 1 || localChanges.has(key(row))) return row;
      const wasUnlinked = row.value.paymentId == null || (row.id === 'g4' && ['common-cash', 'nubank'].includes(row.value.paymentId));
      return wasUnlinked && row.value.amount === example.value.amount && row.value.note === example.value.note
        ? { ...row, value: { ...row.value, paymentId: example.value.paymentId } } : row;
    });
    const restored = [...samplePayments, ...commonMethods, ...extraRecords, ...debtExamples];
    saved.records.push(...restored.filter(row => !existing.has(key(row))));
  }
} catch { /* Some browsers restrict file storage. */ }
let server = saved.records;
const receipts = new Map<string, Map<string, Reply>>();
const blankRecords = seed.filter(row => row.kind === 'category' || row.kind === 'profile').concat(commonMethods);
const temporaryLedgers = new Map<string, Ledger>();
const temporaryServer = new Map<string, RecordRow[]>();

export function loadLedger(owner: string) {
  return owner === user.id ? saved : temporaryLedgers.get(owner) ?? { ...emptyLedger, loaded: true, records: blankRecords };
}
export function saveLedger(owner: string, value: Ledger) {
  if (owner !== user.id) { temporaryLedgers.set(owner, value); return; }
  saved = value;
  try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch { /* Keep using memory. */ }
}
export async function fetchSnapshot(owner: string) {
  return owner === user.id ? server : temporaryServer.get(owner) ?? blankRecords;
}
export async function applyOperation(owner: string, item: Operation): Promise<Reply> {
  const accountReceipts = receipts.get(owner) ?? new Map();
  receipts.set(owner, accountReceipts);
  const receipt = accountReceipts.get(item.opId);
  if (receipt) return receipt;
  const records = await fetchSnapshot(owner);
  const previous = records.find(row => row.kind === item.kind && row.id === item.id);
  if ((previous?.version ?? 0) !== item.base || (previous && !previous.value)) return { status: 'conflict', row: previous ?? null };
  const { kind, id, value } = item;
  const row = { kind, id, value, version: item.base + 1 } as RecordRow;
  const updated = [...records.filter(entry => entry.kind !== kind || entry.id !== id), row];
  if (owner === user.id) server = updated;
  else temporaryServer.set(owner, updated);
  const reply: Reply = { status: 'ok', row };
  accountReceipts.set(item.opId, reply);
  return reply;
}

export function offlineUser() { return Promise.resolve(session?.user ?? null); }
export function storeOfflineUser() { return Promise.resolve(); }
export function clearLedger(owner: string) {
  if (owner !== user.id) temporaryLedgers.delete(owner);
  writeProfilePhoto(owner, null);
}

type DemoUser = typeof user;
type DemoSession = { user: DemoUser };
type Listener = (event: string, session: DemoSession | null) => void;
let listener: Listener | undefined;
let session: DemoSession | null = null;
try { if (sessionStorage.getItem(sessionKey)) session = { user }; } catch { /* Preview remains usable in memory. */ }
if (location.hash === '#demo') session = { user };
const people = new Map<string, { user: DemoUser; passwordHash: string; confirmed: boolean }>();
const pendingCodes = new Set<string>();
const matchesDemo = (email: string) => email === demoEmail || email === 'demo@clareza.exemplo';
const invalidCredentials = { code: 'invalid_credentials' };

const signIn = (account: DemoUser) => {
  session = { user: account };
  try { if (account.id === user.id) sessionStorage.setItem(sessionKey, '1'); } catch { /* Preview remains usable in memory. */ }
  listener?.('SIGNED_IN', session);
};
export const demo = { enter: () => signIn(user), email: demoEmail, password: demoPassword, code: demoCode };

async function hashPassword(email: string, password: string) {
  const input = new TextEncoder().encode(JSON.stringify([email, password]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', input))).join('.');
}

export const supabase = { auth: {
  onAuthStateChange(next: Listener) {
    listener = next;
    queueMicrotask(() => listener?.('INITIAL_SESSION', session));
    return { data: { subscription: { unsubscribe: () => { listener = undefined; } } } };
  },
  startAutoRefresh() {},
  stopAutoRefresh() {},
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    if (matchesDemo(email) && password === demoPassword) { signIn(user); return { error: null }; }
    const record = people.get(email);
    if (!record || record.passwordHash !== await hashPassword(email, password)) return { error: invalidCredentials };
    if (!record.confirmed) return { error: { code: 'email_not_confirmed' } };
    signIn(record.user);
    return { error: null };
  },
  async signUp({ email, password, options }: { email: string; password: string; options: { data: { username: string } } }) {
    if (!matchesDemo(email) && !people.has(email)) {
      const passwordHash = await hashPassword(email, password);
      people.set(email, { user: { id: crypto.randomUUID(), email, user_metadata: options.data }, passwordHash, confirmed: false });
      pendingCodes.add(email);
    }
    return { data: { session: null }, error: null };
  },
  async signInWithOtp({ email }: { email: string }) {
    if (matchesDemo(email) || people.get(email)?.confirmed) pendingCodes.add(email);
    return { error: null };
  },
  async resend({ email }: { email: string }) {
    if (people.has(email)) pendingCodes.add(email);
    return { error: null };
  },
  async verifyOtp({ email, token }: { email: string; token: string }) {
    if (token !== demoCode || !pendingCodes.delete(email)) return { error: invalidCredentials };
    if (matchesDemo(email)) signIn(user);
    else {
      const record = people.get(email);
      if (!record) return { error: invalidCredentials };
      record.confirmed = true;
      signIn(record.user);
    }
    return { error: null };
  },
  async signOut() {
    session = null;
    try { sessionStorage.removeItem(sessionKey); } catch { /* Preview remains usable in memory. */ }
    if (location.hash === '#demo') history.replaceState(null, '', location.href.split('#')[0]);
    listener?.('SIGNED_OUT', null);
    return { error: null };
  },
} };
