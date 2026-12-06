import { paymentColors } from './domain.ts';
import type { PaymentMethod } from './domain.ts';

type Appearance = {
  color: PaymentMethod['color']; colors: readonly [string, string]; motif: 'rings' | 'ribbons' | 'edge';
};
const references: [RegExp, Appearance][] = [
  [/\bultravioleta\b/, { color: 'violet', colors: ['#643AB0', '#24113F'], motif: 'edge' }],
  [/\b(nubank|roxinho)\b/, { color: 'violet', colors: ['#8039B6', '#3D1261'], motif: 'rings' }],
  [/\binter (prime|win)\b/, { color: 'graphite', colors: ['#46424A', '#201D25'], motif: 'edge' }],
  [/\binter\b/, { color: 'amber', colors: ['#A84913', '#5A230E'], motif: 'ribbons' }],
  [/\b(xp|c6 carbon|c6 black)\b/, { color: 'graphite', colors: ['#41404C', '#191821'], motif: 'edge' }],
  [/\bmercado\s*pago\b/, { color: 'blue', colors: ['#216B9B', '#173957'], motif: 'ribbons' }],
  [/\b(itau personalite|personalite)\b/, { color: 'graphite', colors: ['#334353', '#171E2B'], motif: 'edge' }],
  [/\b(itau|uniclass)\b/, { color: 'blue', colors: ['#384E98', '#1B2A57'], motif: 'rings' }],
  [/\bc6\b/, { color: 'graphite', colors: ['#4D4E5C', '#292A37'], motif: 'edge' }],
  [/\b(santander|bradesco)\b/, { color: 'rose', colors: ['#A22747', '#57172A'], motif: 'ribbons' }],
  [/\b(ourocard|banco do brasil)\b/, { color: 'amber', colors: ['#8A6118', '#493113'], motif: 'ribbons' }],
];

export function suggestedCardAppearance(name: string, model = '') {
  const key = `${name} ${model}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return references.find(([match]) => match.test(key))?.[1];
}

export function paymentAppearance(value: PaymentMethod) {
  const suggested = value.type === 'credit' || value.type === 'debit' ? suggestedCardAppearance(value.name, value.model) : undefined;
  return { colors: suggested?.color === value.color ? suggested.colors : paymentColors[value.color], motif: suggested?.motif ?? 'rings' };
}
