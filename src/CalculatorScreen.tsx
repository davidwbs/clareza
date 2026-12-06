import { Text } from './typeface';
import { useState } from 'react';
import { Delete } from 'lucide-react-native';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { calculatorKey, initialCalculator, keypadBack, keypadCents, keypadDigit } from './calculator';
import { money, parseAmount } from './domain';
import { Button, Chip, Field, useTheme } from './ui';

const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];
const operators = [['+', 'Somar'], ['−', 'Subtrair'], ['×', 'Multiplicar'], ['÷', 'Dividir']] as const;

function Keypad({ onKey, onClear, math }: { onKey: (key: string) => void; onClear: () => void; math?: boolean }) {
  const { colors, ui } = useTheme();
  return <View style={styles.keypad}>
    {math && <View style={styles.operatorRow}>{operators.map(([key, label]) =>
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={() => onKey(key)}
        style={({ pressed }) => [styles.operator, { backgroundColor: pressed ? colors.line : colors.pale }]}>
        <Text style={[styles.operatorText, { color: colors.accent }]}>{key}</Text>
      </Pressable>)}</View>}
    {Array.from({ length: 4 }, (_, row) => <View style={styles.operatorRow} key={row}>
      {digits.slice(row * 3, row * 3 + 3).map(key => <Pressable key={key} accessibilityRole="button"
        accessibilityLabel={key === 'back' ? 'Apagar dígito' : key === ',' ? 'Vírgula' : key} onPress={() => onKey(key)}
        style={({ pressed }) => [styles.key, { backgroundColor: pressed ? colors.pale : colors.paper, borderColor: colors.line }]}>
        {key === 'back' ? <Delete color={colors.muted} size={21} /> : <Text style={[styles.number, { color: colors.ink }]}>{key}</Text>}
      </Pressable>)}
    </View>)}
    {math ? <View style={styles.operatorRow}>
      <Pressable accessibilityRole="button" onPress={onClear} style={[styles.key, { backgroundColor: colors.pale, borderColor: colors.line }]}><Text style={ui.label}>Limpar</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Igual" onPress={() => onKey('=')}
        style={[styles.key, { backgroundColor: colors.accent, borderColor: colors.accent }]}><Text style={[styles.number, { color: colors.onAccent }]}>=</Text></Pressable>
    </View> : <Button label="Limpar valor" tone="secondary" onPress={onClear} />}
  </View>;
}

export function useCalculatorSession() {
  const [mode, setMode] = useState<'math' | 'balance'>('math');
  const [calculation, setCalculation] = useState(initialCalculator);
  const [balance, setBalance] = useState('');
  const [entry, setEntry] = useState('0');
  const [spends, setSpends] = useState<number[]>([]);
  return { mode, setMode, calculation, setCalculation, balance, setBalance, entry, setEntry, spends, setSpends };
}

export function CalculatorScreen({ session }: { session: ReturnType<typeof useCalculatorSession> }) {
  const { colors, ui } = useTheme();
  const { mode, setMode, calculation, setCalculation, balance, setBalance, entry, setEntry, spends, setSpends } = session;
  const normalizedBalance = /^\d+\.\d{1,2}$/.test(balance.trim()) ? balance.trim().replace('.', ',') : balance.trim();
  const initial = /^(?:R\$\s*)?0+(?:,0{1,2})?$/.test(normalizedBalance) ? 0 : parseAmount(normalizedBalance);
  const total = spends.reduce((sum, amount) => sum + amount, 0);
  const debit = Number(keypadCents(entry));

  return <>
    <Text accessibilityRole="header" style={ui.title}>Calculadora</Text>
    <View style={[styles.switcher, { backgroundColor: colors.paper, borderColor: colors.line }]}>
      <Chip label="Calcular" active={mode === 'math'} onPress={() => setMode('math')} />
      <Chip label="Saldo rápido" active={mode === 'balance'} onPress={() => setMode('balance')} />
    </View>
    {mode === 'math' ? <>
      <View style={[ui.card, styles.display, { backgroundColor: colors.hero }]}>
        <Text style={[ui.muted, { color: colors.heroMuted }]}>{calculation.left !== null && calculation.operator
          ? `${money(Number(calculation.left))} ${calculation.operator}` : 'Valor em reais'}</Text>
        <Text testID="calculator-display" accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit
          style={[styles.readout, { color: colors.heroText }]}>{calculation.error ? '—' : money(Number(keypadCents(calculation.entry)))}</Text>
        {!!calculation.error && <Text accessibilityRole="alert" style={[ui.body, { color: colors.heroMuted }]}>{calculation.error}</Text>}
      </View>
      <Keypad math onKey={key => setCalculation(current => calculatorKey(current, key))} onClear={() => setCalculation(initialCalculator)} />
    </> : <>
      <View style={[ui.card, styles.display, { backgroundColor: colors.hero }]}>
        <Text style={[ui.muted, { color: colors.heroMuted }]}>Saldo restante</Text>
        <Text testID="calculator-balance" accessibilityLiveRegion="polite" style={[styles.readout, { color: colors.heroText }]} numberOfLines={1} adjustsFontSizeToFit>
          {initial === null ? '—' : money(initial - total)}
        </Text>
        <Text style={[ui.label, { color: colors.heroMuted }]}>Gastos somados · {money(total)}</Text>
      </View>
      <Field label="Saldo inicial informado por você" keyboardType="decimal-pad" maxLength={18} value={balance} onChangeText={setBalance}
        placeholder="0,00" returnKeyType="done" onSubmitEditing={Keyboard.dismiss} />
      <View style={[ui.card, ui.row]}><Text style={ui.muted}>Gasto a somar</Text><Text style={ui.heading}>{money(debit)}</Text></View>
      <Keypad onKey={key => { Keyboard.dismiss(); setEntry(current => key === 'back' ? keypadBack(current) : keypadDigit(current, key)); }} onClear={() => setEntry('0')} />
      <Button label="Somar gasto" disabled={debit === 0} onPress={() => { setSpends(current => [...current, debit]); setEntry('0'); }} />
      {spends.length > 0 && <Button label="Desfazer último gasto" tone="secondary" onPress={() => setSpends(current => current.slice(0, -1))} />}
    </>}
  </>;
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', alignSelf: 'center', gap: 5, borderWidth: 1, padding: 4, borderRadius: 26 },
  display: { minHeight: 142, justifyContent: 'center', alignItems: 'center' },
  readout: { width: '100%', textAlign: 'center', fontSize: 45, letterSpacing: -2, fontWeight: '800', fontVariant: ['tabular-nums'] },
  keypad: { gap: 8 }, operatorRow: { flexDirection: 'row', gap: 8 },
  key: { flex: 1, minHeight: 51, borderWidth: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  operator: { flex: 1, minHeight: 42, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  operatorText: { fontSize: 24, fontWeight: '800' },
});
