import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatorKey, initialCalculator, keypadCents } from '../src/calculator.ts';

const type = (...keys: string[]) => keys.reduce(calculatorKey, initialCalculator);

test('arithmetic keeps cents exact and rounds division to the nearest cent', () => {
  assert.equal(keypadCents(type('0', ',', '1', '+', '0', ',', '2', '=').entry), 30n);
  assert.equal(keypadCents(type('1', '0', '÷', '3', '=').entry), 333n);
  assert.equal(keypadCents(type('0', '−', '0', ',', '0', '1', '÷', '2', '=').entry), -1n);
  assert.equal(keypadCents(type('2', ',', '1', '5', '×', '3', '=').entry), 645n);
});

test('divide by zero is handled, and a new value starts a fresh calculation', () => {
  const invalid = type('8', '÷', '0', '=');
  assert.equal(invalid.error, 'Divisão por zero.');
  assert.equal(calculatorKey(invalid, '5').entry, '5');
  assert.equal(type('1', '2', 'back', '+', '×', '3', '=').entry, '3');
  assert.equal(type('9', '9', '9', '9', '9', '9', '9', '9', '9', '+', '1', '=').error, 'Valor fora do limite da calculadora.');
});
