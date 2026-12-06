import { Text } from './typeface';
import { useState } from 'react';
import { CalendarDays, Check, ChevronRight, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { dateLabel, money, parseAmount } from './domain';
import { debtSingular, debtSummary, debtTitles, finalInstallment, validDebtTerms } from './debts';
import type { Debt, DebtKind, DebtPayment } from './debts';
import { Button, Field, Meter, Sheet, useTheme } from './ui';

type DebtItem = { id: string; value: Debt };
type Summary = ReturnType<typeof debtSummary>;
const formatInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export function DebtScreen({ kind, items, payments, today, onNew, onOpen }: {
  kind: DebtKind; items: DebtItem[]; payments: DebtPayment[]; today: string; onNew: () => void; onOpen: (id: string) => void;
}) {
  const { ui, colors } = useTheme();
  const entries = items.filter(item => item.value.kind === kind).map(item => ({ ...item, summary: debtSummary(item.id, item.value, payments, today) }));
  entries.sort((a, b) => (a.summary.next?.due ?? '9999').localeCompare(b.summary.next?.due ?? '9999'));
  return <>
    <View style={ui.row}>
      <Text accessibilityRole="header" style={[ui.title, styles.grow]}>{debtTitles[kind]}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Adicionar ${debtSingular[kind]}`} onPress={onNew}
        style={[styles.add, { backgroundColor: colors.accent }]}><Plus color={colors.onAccent} size={23} /></Pressable>
    </View>
    {!entries.length && <View style={ui.card}>
      <Text style={ui.body}>{kind === 'loan' ? 'Cadastre um empréstimo para acompanhar as parcelas.' : 'Cadastre uma compra parcelada ou um carnê.'}</Text>
    </View>}
    {entries.map(({ id, value, summary }) => <DebtCard key={id} debt={value} summary={summary} onOpen={() => onOpen(id)} />)}
  </>;
}

function DebtCard({ debt, summary, onOpen }: { debt: Debt; summary: Summary; onOpen: () => void }) {
  const { colors, ui } = useTheme();
  const due = summary.upcoming?.due ?? summary.next?.due;
  const dueLabel = summary.upcoming ? 'Próximo vencimento' : due ? 'Vencimento em atraso' : 'Quitado';
  const metrics = [
    ['Valor total', debt.total], ['Já pago', summary.paidAmount],
    ['Falta pagar', summary.remaining], ['Pendentes neste mês', summary.dueThisMonth],
  ] as const;

  return <Pressable testID="debt-card" accessibilityRole="button" accessibilityLabel={`Ver ${debt.name}`}
    accessibilityHint={`${summary.paidCount} de ${debt.count} parcelas pagas. ${money(summary.remaining)} a pagar. ${dueLabel}${due ? ` em ${dateLabel(due)}` : ''}.`}
    onPress={onOpen} style={({ pressed }) => [ui.card, pressed && styles.pressed]}>
    <View style={styles.cardTop}>
      <View style={styles.grow}>
        <Text style={ui.heading}>{debt.name}</Text>
        {!!debt.creditor && <Text style={ui.muted}>{debt.creditor}</Text>}
      </View>
      <View style={[styles.count, { backgroundColor: colors.pale }]}>
        <Text style={[ui.label, { color: colors.accent }]}>{summary.paidCount} de {debt.count}</Text>
        <Text style={ui.muted}>parcelas pagas</Text>
      </View>
    </View>
    <Meter value={summary.paidAmount / debt.total * 100} />
    <View style={styles.metrics}>
      {metrics.map(([name, amount]) => <View style={styles.metric} key={name}>
        <Text style={ui.muted}>{name}</Text>
        <Text style={[ui.label, styles.metricValue, name === 'Falta pagar' && { color: colors.accent }]}>{money(amount)}</Text>
      </View>)}
    </View>
    <View style={[ui.divider, ui.row]}>
      {due ? <CalendarDays size={19} color={colors.accent} /> : <Check size={19} color={colors.accent} />}
      <View style={styles.grow}>
        <Text style={ui.muted}>{dueLabel}</Text>
        {!!due && <Text style={ui.label}>{dateLabel(due)}</Text>}
        {summary.overdueCount > 0 && <Text style={[ui.muted, { color: colors.orange }]}>
          {summary.overdueCount} {summary.overdueCount === 1 ? 'parcela vencida' : 'parcelas vencidas'}
        </Text>}
      </View>
      <ChevronRight color={colors.accent} size={19} />
    </View>
  </Pressable>;
}

export function DebtForm({ kind, debt, today, locked, onSave, onClose }: {
  kind: DebtKind; debt?: Debt; today: string; locked: boolean; onSave: (debt: Debt) => void; onClose: () => void;
}) {
  const { ui } = useTheme();
  const [name, setName] = useState(debt?.name ?? '');
  const [creditor, setCreditor] = useState(debt?.creditor ?? '');
  const [total, setTotal] = useState(debt ? formatInput(debt.total) : '');
  const [monthly, setMonthly] = useState(debt ? formatInput(debt.monthly) : '');
  const [count, setCount] = useState(debt ? String(debt.count) : '');
  const [firstDue, setFirstDue] = useState(dateLabel(debt?.firstDue ?? today));
  const [error, setError] = useState('');
  const terms = { total: parseAmount(total) ?? 0, monthly: parseAmount(monthly) ?? 0, count: Number(count),
    firstDue: /^\d{2}\/\d{2}\/\d{4}$/.test(firstDue) ? firstDue.split('/').reverse().join('-') : firstDue };
  const valid = validDebtTerms(terms);
  const last = valid ? finalInstallment(terms) : null;
  const save = () => {
    if (!name.trim()) return setError('Informe um nome para identificar o cadastro.');
    if (!valid) return setError('Confira os valores, a data e a quantidade de parcelas. O total a pagar precisa cobrir as parcelas anteriores e deixar um valor positivo para a última.');
    try { onSave({ kind, ...terms, name: name.trim(), creditor: creditor.trim() }); }
    catch { setError('Não foi possível salvar neste aparelho. Tente novamente.'); }
  };
  return <Sheet title={`${debt ? 'Editar' : 'Adicionar'} ${debtSingular[kind]}`} onClose={onClose}>
    <Field label="Nome" value={name} onChangeText={setName} maxLength={60} placeholder={kind === 'loan' ? 'Empréstimo pessoal' : 'Compra de eletrodoméstico'} />
    <Field label={kind === 'loan' ? 'Credor (opcional)' : 'Loja (opcional)'} value={creditor} onChangeText={setCreditor} maxLength={60} />
    {locked && <Text style={ui.muted}>O cronograma fica protegido enquanto houver parcelas pagas.</Text>}
    <Field label="Valor total a pagar" value={total} onChangeText={setTotal} keyboardType="decimal-pad" editable={!locked} placeholder="0,00" maxLength={18} />
    <Field label="Valor mensal" value={monthly} onChangeText={setMonthly} keyboardType="decimal-pad" editable={!locked} placeholder="0,00" maxLength={18} />
    <Field label="Número de parcelas" value={count} onChangeText={text => setCount(text.replace(/\D/g, ''))} keyboardType="number-pad" editable={!locked} placeholder="12" maxLength={3} />
    <Field label="Primeiro vencimento" value={firstDue} onChangeText={setFirstDue} editable={!locked} placeholder="DD/MM/AAAA" maxLength={10} />
    {last !== null && last !== terms.monthly && <Text style={ui.muted}>Última parcela de {money(last)} para fechar o valor total.</Text>}
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar" onPress={save} />
  </Sheet>;
}

export function DebtDetails({ debt, summary, onMark, onEdit, onClose }: {
  debt: Debt; summary: Summary; onMark: (number: number, paid: boolean) => void; onEdit: () => void; onClose: () => void;
}) {
  const { ui, colors } = useTheme();
  const [error, setError] = useState('');
  return <Sheet title={debt.name} onClose={onClose}>
    <View style={ui.card}>
      {!!debt.creditor && <Text style={ui.muted}>{debt.creditor}</Text>}
      <View style={ui.row}><Text style={ui.label}>Falta pagar</Text><Text accessibilityLiveRegion="polite" style={ui.heading}>{money(summary.remaining)}</Text></View>
      <View style={ui.row}><Text style={ui.muted}>Já pago</Text><Text style={ui.label}>{money(summary.paidAmount)} de {money(debt.total)}</Text></View>
      {debt.count > 1 && <View style={ui.row}><Text style={ui.muted}>Parcela mensal</Text><Text style={ui.label}>{money(debt.monthly)}</Text></View>}
      <Text style={ui.label}>{summary.paidCount} de {debt.count} parcelas pagas</Text>
      <Meter value={summary.paidAmount / debt.total * 100} />
      <Button label="Editar cadastro" tone="secondary" onPress={onEdit} />
    </View>
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>Cronograma</Text>
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {summary.installments.map(item => <Pressable key={item.number} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(item.paidOn) }}
        accessibilityLabel={`Parcela ${item.number}, ${money(item.amount)}, ${item.paidOn ? 'paga' : item.overdue ? 'vencida' : 'a pagar'}`}
        onPress={() => {
          try { onMark(item.number, !item.paidOn); setError(''); }
          catch { setError('Não foi possível atualizar a parcela. Tente novamente.'); }
        }} style={[ui.divider, styles.line]}>
        <View style={[styles.check, { borderColor: item.paidOn ? colors.accent : colors.line, backgroundColor: item.paidOn ? colors.accent : colors.canvas }]}>
          {item.paidOn && <Check size={15} color={colors.onAccent} />}
        </View>
        <View style={styles.grow}><Text style={ui.label}>Parcela {item.number}</Text><Text style={ui.muted}>{dateLabel(item.due)}</Text></View>
        <View style={styles.amountCell}><Text style={ui.label}>{money(item.amount)}</Text>
          <Text style={[ui.muted, item.overdue && { color: colors.orange }]}>{item.paidOn ? `Marcada em ${dateLabel(item.paidOn)}` : item.overdue ? 'Vencida' : 'A pagar'}</Text></View>
      </Pressable>)}
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  add: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  count: { borderRadius: 13, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'flex-end' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 11 },
  metric: { width: '50%', gap: 2, paddingRight: 8 },
  metricValue: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 55 },
  check: { width: 23, height: 23, borderWidth: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  amountCell: { alignItems: 'flex-end' },
});
