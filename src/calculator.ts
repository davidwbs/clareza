export type Operator = '+' | '−' | '×' | '÷';
export type CalculatorState = {
  entry: string; left: bigint | null; operator: Operator | null; fresh: boolean; error: string;
};

export const initialCalculator: CalculatorState = { entry: '0', left: null, operator: null, fresh: false, error: '' };
export const calculatorLimit = 99_999_999_999n;

export function keypadDigit(entry: string, key: string) {
  if (key === ',') return entry.includes(',') ? entry : `${entry},`;
  if (!/^\d$/.test(key)) return entry;
  const [whole, fraction] = entry.split(',');
  if (fraction !== undefined) return fraction.length < 2 ? `${entry}${key}` : entry;
  if (whole === '0') return key;
  return whole.length < 9 ? `${entry}${key}` : entry;
}

export function keypadBack(entry: string) {
  const next = entry.slice(0, -1);
  return next && next !== '-' ? next : '0';
}

export function keypadCents(entry: string) {
  const [whole, fraction = ''] = entry.replace(/^-/, '').split(',');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return entry.startsWith('-') ? -amount : amount;
}

function formatted(amount: bigint) {
  const absolute = amount < 0n ? -amount : amount;
  const digits = (absolute % 100n).toString().padStart(2, '0');
  return `${amount < 0n ? '-' : ''}${absolute / 100n}${digits === '00' ? '' : `,${digits}`}`;
}

function divideRounded(numerator: bigint, denominator: bigint) {
  if (denominator === 0n) throw new Error('Divisão por zero.');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const rounded = (2n * n + d) / (2n * d);
  return negative ? -rounded : rounded;
}

function calculate(left: bigint, operator: Operator, right: bigint) {
  switch (operator) {
    case '+': return left + right;
    case '−': return left - right;
    case '×': return divideRounded(left * right, 100n);
    case '÷': return divideRounded(left * 100n, right);
  }
}

export function calculatorKey(state: CalculatorState, key: string): CalculatorState {
  if (key === 'clear') return initialCalculator;
  if (key === 'back') return state.fresh || state.error ? state : { ...state, entry: keypadBack(state.entry) };
  if (key === ',' || /^\d$/.test(key)) {
    const current = state.error ? initialCalculator : state;
    return { ...current, entry: keypadDigit(current.fresh ? '0' : current.entry, key), fresh: false };
  }
  if (state.error) return state;
  const nextOperator = key === '+' || key === '−' || key === '×' || key === '÷' ? key : null;
  if (key !== '=' && nextOperator === null) return state;
  if (state.fresh && state.operator) return nextOperator ? { ...state, operator: nextOperator } : state;
  try {
    const entry = keypadCents(state.entry);
    const result = state.operator !== null && state.left !== null ? calculate(state.left, state.operator, entry) : entry;
    if (result > calculatorLimit || result < -calculatorLimit) throw new Error('Valor fora do limite da calculadora.');
    return { entry: formatted(result), left: nextOperator ? result : null, operator: nextOperator, fresh: true, error: '' };
  } catch (error) {
    return { ...initialCalculator, error: error instanceof Error ? error.message : 'Não foi possível calcular.' };
  }
}
