import { Text } from './typeface';
import { useState } from 'react';
import { Banknote, ChevronRight, CreditCard, Plus, Wallet } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { money, paymentTypes } from './domain';
import type { Category, Expense, PaymentMethod } from './domain';
import { ExpenseList } from './calendar';
import { Button, Chip, Field, Sheet, useTheme } from './ui';
import { paymentAppearance, suggestedCardAppearance } from './paymentAppearance';

type Item<T> = { id: string; value: T };
const paletteNames: Record<PaymentMethod['color'], string> = {
  violet: 'Violeta', amber: 'Cobre', blue: 'Azul', pine: 'Verde', graphite: 'Grafite', rose: 'Rosa',
};
const walletFilters = [
  { id: 'all', label: 'Todos' }, { id: 'credit', label: 'Crédito' },
  { id: 'debit', label: 'Débito' }, { id: 'other', label: 'Outros' },
] as const;
const isCard = (type: PaymentMethod['type']) => type === 'credit' || type === 'debit';
export function MethodForm({ item, onSave, onClose }: {
  item?: Item<PaymentMethod>; onSave: (value: PaymentMethod) => void; onClose: () => void;
}) {
  const { ui } = useTheme();
  const [value, setValue] = useState<PaymentMethod>(item?.value ?? { name: '', holder: '', type: 'credit', color: 'graphite', archived: false });
  const [manualColor, setManualColor] = useState(Boolean(item));
  const [error, setError] = useState('');
  const update = (fields: Partial<PaymentMethod>) => setValue(previous => ({ ...previous, ...fields }));
  const isCard = value.type === 'credit' || value.type === 'debit';
  const suggestion = isCard ? suggestedCardAppearance(value.name, value.model) : undefined;
  const color = manualColor ? value.color : suggestion?.color ?? value.color;
  return <Sheet title={item ? 'Editar meio de pagamento' : 'Novo meio de pagamento'} onClose={onClose}>
    <Field label="Nome" value={value.name} onChangeText={name => update({ name })} maxLength={40} placeholder="Digite o nome que você usa" />
    <Text style={ui.label}>Tipo</Text>
    <View style={ui.wrap}>{(Object.keys(paymentTypes) as PaymentMethod['type'][]).map(type =>
      <Chip key={type} label={paymentTypes[type]} active={type === value.type} onPress={() => update({ type })} />)}</View>
    {isCard && <Field label="Nome no cartão (opcional)" value={value.holder} onChangeText={holder => update({ holder })} maxLength={60} placeholder="Como você quer que apareça" />}
    {isCard && <Field label="Modelo do cartão (opcional)" value={value.model ?? ''} onChangeText={model => update({ model })} maxLength={32} placeholder="Ex. Platinum" />}
    <Text style={ui.label}>Cor</Text>
    <View style={ui.wrap}>{(Object.keys(paletteNames) as PaymentMethod['color'][]).map(option =>
      <Chip key={option} label={paletteNames[option]} active={option === color}
        onPress={() => { setManualColor(true); update({ color: option }); }} />)}</View>
    {suggestion && !manualColor && <Text style={ui.muted}>Estilo sugerido pelo nome. Você pode mudar a cor.</Text>}
    <MethodCard value={{ ...value, color, name: value.name.trim() || (isCard ? 'Seu cartão' : 'Seu meio de pagamento') }} />
    {item && <Chip label="Arquivado" active={value.archived} onPress={() => update({ archived: !value.archived })} />}
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar meio de pagamento" onPress={() => {
      if (!value.name.trim()) return setError('Informe um nome para o meio de pagamento.');
      try { onSave({ ...value, color, name: value.name.trim(), holder: isCard ? value.holder.trim() : '', model: isCard ? value.model?.trim() ?? '' : '' }); }
      catch { setError('Não foi possível salvar. Tente novamente.'); }
    }} />
  </Sheet>;
}

export function MethodCard({ value, total }: { value: PaymentMethod; total?: number }) {
  const CardIcon = isCard(value.type) ? CreditCard : Wallet;
  const { colors, motif } = paymentAppearance(value);
  return <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
    {motif === 'rings' ? <><View pointerEvents="none" style={[styles.arc, styles.arcOuter]} />
      <View pointerEvents="none" style={[styles.arc, styles.arcInner, value.type === 'debit' && styles.arcDebit]} /></> : <>
      <View pointerEvents="none" style={[styles.band, motif === 'edge' && styles.bandEdge]} />
      {motif === 'ribbons' && <View pointerEvents="none" style={[styles.band, styles.bandInner]} />}
    </>}
    <View style={styles.cardTop}><Text numberOfLines={1} style={styles.name}>{value.name}</Text>
      <View style={styles.cardMark}><CardIcon color="#FAFFF9" size={19} strokeWidth={1.6} /></View>
    </View>
    <View style={styles.cardTop}>
      <View style={styles.grow}>
        <Text numberOfLines={1} style={styles.type}>{paymentTypes[value.type]}{value.model ? ` · ${value.model}` : ''}{value.archived ? ' · Arquivado' : ''}</Text>
        {!!value.holder && <Text numberOfLines={1} style={styles.holder}>{value.holder}</Text>}
      </View>
      {total !== undefined && <View style={styles.amountBox}>
        <Text style={styles.type}>Total gasto</Text>
        <Text style={[styles.amount, total >= 100000000 && styles.largeAmount]} numberOfLines={1} adjustsFontSizeToFit>{money(total)}</Text>
      </View>}
    </View>
  </LinearGradient>;
}

export function WalletScreen({ methods, expenses, onAdd, onOpen }: {
  methods: Item<PaymentMethod>[]; expenses: Item<Expense>[]; onAdd: () => void; onOpen: (id: string) => void;
}) {
  const { colors, ui } = useTheme();
  const [filter, setFilter] = useState<(typeof walletFilters)[number]['id']>('all');
  const cardEntries = methods.filter(({ value }) => isCard(value.type));
  const otherEntries = methods.filter(({ value }) => !isCard(value.type));
  const visibleCards = filter === 'all' ? cardEntries : cardEntries.filter(({ value }) => value.type === filter);
  const visibleOthers = filter === 'all' || filter === 'other' ? otherEntries : [];
  const totals = new Map<string, number>();
  for (const { value } of expenses) {
    if (value.paymentId) totals.set(value.paymentId, (totals.get(value.paymentId) ?? 0) + value.amount);
  }
  return <>
    <View style={ui.row}>
      <View style={styles.grow}><Text accessibilityRole="header" style={ui.title}>Carteira</Text>
        <Text style={ui.muted}>Cartões e outros meios de pagamento</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Adicionar meio de pagamento" onPress={onAdd}
        style={[styles.add, { backgroundColor: colors.accent }]}><Plus size={21} color={colors.onAccent} /></Pressable>
    </View>
    {!!methods.length && <View style={ui.wrap}>{walletFilters.map(item =>
      <Chip key={item.id} label={item.label} active={filter === item.id} onPress={() => setFilter(item.id)} />)}</View>}
    {!methods.length && <View style={ui.card}><Text style={ui.body}>Cadastre um meio de pagamento para acompanhar os gastos dele.</Text></View>}
    {!!methods.length && !visibleCards.length && !visibleOthers.length && <View style={ui.card}><Text style={ui.muted}>Nenhum meio de pagamento neste filtro.</Text></View>}
    {visibleCards.map(method => <Pressable key={method.id} accessibilityRole="button" accessibilityLabel={`Ver gastos de ${method.value.name}, ${paymentTypes[method.value.type]}`} onPress={() => onOpen(method.id)}>
      <MethodCard value={method.value} total={totals.get(method.id) ?? 0} />
    </Pressable>)}
    {!!visibleOthers.length && <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.heading}>Outros meios</Text>
      {visibleOthers.map(method => <Pressable key={method.id} accessibilityRole="button" accessibilityLabel={`Ver gastos de ${method.value.name}, ${paymentTypes[method.value.type]}`}
        onPress={() => onOpen(method.id)} style={[ui.row, ui.divider]}>
        <View style={[styles.otherIcon, { backgroundColor: colors.pale }]}><Banknote size={19} color={colors.accent} /></View>
        <View style={styles.grow}><Text style={ui.label}>{method.value.name}</Text><Text style={ui.muted}>{paymentTypes[method.value.type]}</Text></View>
        <Text style={ui.label}>{money(totals.get(method.id) ?? 0)}</Text><ChevronRight size={15} color={colors.muted} />
      </Pressable>)}
    </View>}
  </>;
}

export function MethodDetails({ method, expenses, categories, onEdit, onEditExpense, onAdd, onClose }: {
  method: Item<PaymentMethod>; expenses: Item<Expense>[]; categories: Item<Category>[]; onEdit: () => void;
  onEditExpense: (item: Item<Expense>) => void; onAdd: () => void; onClose: () => void;
}) {
  const { ui } = useTheme();
  const items = expenses.filter(item => item.value.paymentId === method.id);
  return <Sheet title={method.value.name} onClose={onClose}>
    <MethodCard value={method.value} total={items.reduce((sum, item) => sum + item.value.amount, 0)} />
    <View style={ui.wrap}>
      {!method.value.archived && <Button label="Registrar gasto neste meio" onPress={onAdd} />}
      <Button label="Editar meio" tone="secondary" onPress={onEdit} />
    </View>
    <ExpenseList title="Histórico deste meio" items={items} categories={categories} onEdit={onEditExpense} />
  </Sheet>;
}

const styles = StyleSheet.create({
  card: { minHeight: 154, borderRadius: 25, padding: 18, overflow: 'hidden', justifyContent: 'space-between', gap: 24 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  name: { flex: 1, color: '#FFF9FF', fontSize: 26, fontWeight: '800', letterSpacing: -0.9 },
  cardMark: { width: 37, height: 37, borderRadius: 13, borderWidth: 1, borderColor: '#FFFFFF30', backgroundColor: '#FFFFFF19', alignItems: 'center', justifyContent: 'center' },
  holder: { color: '#F5ECF6', fontSize: 14, fontWeight: '700' },
  type: { color: '#F1DDED', fontSize: 12 },
  amountBox: { alignItems: 'flex-end', gap: 2, maxWidth: '57%' },
  amount: { color: '#FFF9FF', fontSize: 20, fontWeight: '800', letterSpacing: -0.65, fontVariant: ['tabular-nums'] },
  largeAmount: { fontSize: 15 },
  grow: { flex: 1, gap: 4 },
  arc: { position: 'absolute', borderWidth: 1, borderColor: '#FFFFFF35', borderRadius: 160, width: 263, height: 210, transform: [{ rotate: '-36deg' }] },
  arcOuter: { right: -115, top: -62, backgroundColor: '#FFFFFF12' }, arcInner: { right: -94, top: -44 },
  arcDebit: { right: -67, top: -115, backgroundColor: '#FFFFFF16' },
  band: { position: 'absolute', top: -42, right: 20, width: 63, height: 250, backgroundColor: '#FFFFFF19', transform: [{ rotate: '38deg' }] },
  bandInner: { right: 87, width: 10 }, bandEdge: { right: 31, width: 4, backgroundColor: '#FFFFFF40' },
  otherIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  add: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
