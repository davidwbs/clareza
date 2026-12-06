import { Text } from './typeface';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useState } from 'react';
import { ArrowUpRight, Calculator, ChevronLeft, ChevronRight, History, Plus, Search, Target, X } from 'lucide-react-native';
import { dateLabel, expensePaymentTypes, goalBalance, groupCards, money, paymentTypes, percentage, periods, report } from './domain';
import type { CardGroup, CardMode, CardScope, Category, Expense, Goal, Movement, PaymentMethod, Period } from './domain';
import { ExpenseList } from './calendar';
import { SpendingChart } from './SpendingChart';
import { AreaPreview, CategoryPreview, categoryColors } from './ChartPreviews';
import { CardSelector, cardModes } from './CardSelector';
import type { CardSlide } from './CardSelector';
import { Button, Chip, Meter, Sheet, useTheme } from './ui';
import { useTypeface } from './typeface';
import { CategoryIcon, searchKey } from './categoryVisuals';

type Item<T> = { id: string; value: T };
const rangeLabel = ({ start, end }: { start: string; end: string }) =>
  start === end ? dateLabel(start) : `${dateLabel(start)} a ${dateLabel(end)}`;

export function Overview({ expenses, categories, methods, period, offset, today, onPeriod, onOffset, onCategory, onAdd, onEdit, onHistory, onCalculator }: {
  expenses: Item<Expense>[]; categories: Item<Category>[]; methods: Item<PaymentMethod>[]; period: Period; offset: number; today: string;
  onPeriod: (value: Period) => void; onOffset: (value: number) => void; onCategory: (id: string, card?: CardScope) => void; onAdd: (methodId?: string) => void;
  onEdit: (item: Item<Expense>) => void; onHistory: (card?: CardScope) => void; onCalculator: () => void;
}) {
  const { colors, ui } = useTheme();
  const [details, setDetails] = useState<'spending' | 'categories' | null>(null);
  const [selectedCard, setSelectedCard] = useState('all');
  const [preferredModes, setPreferredModes] = useState<Partial<Record<string, CardMode>>>({});
  const groups = groupCards(methods);
  const allExpenses = expenses.map(item => item.value);
  const byMethod = new Map<string, Expense[]>();
  for (const item of allExpenses) {
    if (!item.paymentId) continue;
    const list = byMethod.get(item.paymentId);
    if (list) list.push(item);
    else byMethod.set(item.paymentId, [item]);
  }
  const cardSlide = (group: CardGroup): CardSlide => {
    const preferred = preferredModes[group.key] ?? 'credit';
    const mode = group.modes[preferred] ? preferred : cardModes.find(item => group.modes[item]);
    const cards = mode ? group.modes[mode] ?? [] : [];
    const scope = mode ? { ids: cards.map(item => item.id), label: `${group.name} · ${paymentTypes[mode]}` } : undefined;
    return { key: `card:${group.key}`, group, scope, mode, method: cards[0]?.value,
      result: report(cards.flatMap(item => byMethod.get(item.id) ?? []), period, offset, today) };
  };
  const slides: CardSlide[] = [{ key: 'all', result: report(allExpenses, period, offset, today) }, ...groups.map(cardSlide)];
  const activeSlide = slides.find(slide => slide.key === selectedCard) ?? slides[0];
  const { result, scope } = activeSlide;
  const matching = scope ? expenses.filter(item => scope.ids.includes(item.value.paymentId ?? '')) : expenses;
  const slices = result.categories.map((item, index) => ({
    ...item, name: categories.find(category => category.id === item.id)?.value.name ?? 'Categoria',
    color: categoryColors[index % categoryColors.length],
  }));
  const recent = (scope ? matching.filter(item => item.value.date >= result.current.start && item.value.date <= result.current.end) : [...matching])
    .sort((a, b) => b.value.date.localeCompare(a.value.date)).slice(0, 3);
  const date = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${today}T00:00:00Z`));
  const shortcuts = [
    { label: 'Histórico', accessibilityLabel: 'Abrir histórico de gastos', action: () => onHistory(scope), Icon: History },
    { label: 'Calculadora', accessibilityLabel: 'Abrir calculadora', action: onCalculator, Icon: Calculator },
  ];
  return <>
    <View style={ui.row}>
      <View style={styles.flex}>
        <Text style={ui.muted}>{date.charAt(0).toUpperCase() + date.slice(1)}</Text>
        <Text accessibilityRole="header" style={ui.title}>Visão geral</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Registrar gasto" onPress={() => onAdd(scope?.ids.length === 1 ? scope.ids[0] : undefined)}
        style={[styles.quickAdd, { backgroundColor: colors.pale }]}><Plus size={18} color={colors.accent} /><Text style={ui.label}>Gasto</Text></Pressable>
    </View>
    <View style={[ui.row, styles.controls]}>
      <View style={[ui.wrap, styles.periods, { backgroundColor: colors.paper, borderColor: colors.line }]}>
        {(Object.keys(periods) as Period[]).map(id => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: period === id }}
          style={[styles.segment, period === id && { backgroundColor: colors.accent }]} onPress={() => onPeriod(id)}>
          <Text style={[styles.segmentText, { color: period === id ? colors.onAccent : colors.muted }]}>{periods[id]}</Text>
        </Pressable>)}
      </View>
      <View style={styles.arrows}>
        <Pressable accessibilityRole="button" accessibilityLabel="Período anterior" onPress={() => onOffset(offset - 1)} style={styles.arrow}><ChevronLeft size={19} color={colors.ink} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo período" onPress={() => onOffset(offset + 1)} disabled={offset === 0} style={styles.arrow}><ChevronRight size={19} color={offset === 0 ? colors.line : colors.ink} /></Pressable>
      </View>
    </View>
    <CardSelector slides={slides} active={activeSlide} onSelect={setSelectedCard} onMode={mode => {
      if (activeSlide.group) setPreferredModes({ ...preferredModes, [activeSlide.group.key]: mode });
    }} />
    <View style={styles.shortcuts}>{shortcuts.map(({ label, accessibilityLabel, action, Icon }) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={action}
      style={[styles.shortcut, { backgroundColor: colors.paper, borderColor: colors.line }]}>
      <View style={[styles.shortcutIcon, { backgroundColor: colors.pale }]}><Icon color={colors.accent} size={17} strokeWidth={1.9} /></View>
      <Text style={[ui.label, styles.flex]} numberOfLines={1}>{label}</Text>
      <ArrowUpRight size={14} color={colors.muted} />
    </Pressable>)}</View>
    <AreaPreview period={period} result={result} onOpen={() => setDetails('spending')} />
    <CategoryPreview slices={slices} total={result.total} onOpen={() => setDetails('categories')} />
    <ExpenseList title="Últimos gastos" items={recent} categories={categories} methods={methods} onEdit={onEdit} />
    <Button label={scope ? 'Ver gastos deste cartão' : 'Ver todos os gastos'} tone="secondary" onPress={() => onHistory(scope)} />
    {details === 'spending' && <Sheet title="Detalhes dos gastos" onClose={() => setDetails(null)}>
      <SpendingChart key={`${period}:${result.current.start}`} period={period} result={result} />
    </Sheet>}
    {details === 'categories' && <Sheet title="Gastos por categoria" onClose={() => setDetails(null)}>
      <View style={ui.card}>
        <View style={ui.row}><Text style={ui.muted}>{rangeLabel(result.current)}</Text><Text style={ui.label}>{money(result.total)}</Text></View>
        {!slices.length && <Text style={ui.muted}>Nenhum gasto no período.</Text>}
        {slices.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Ver lançamentos de ${item.name}`}
          onPress={() => { setDetails(null); onCategory(item.id, scope); }} style={[ui.divider, styles.category]}>
        <View style={ui.row}>
          <CategoryIcon name={item.name} />
          <View style={styles.flex}><Text style={ui.label}>{item.name}</Text><Text style={ui.muted}>{percentage(item.share)} do total</Text></View>
          <Text style={ui.label}>{money(item.amount)}</Text><ChevronRight size={15} color={colors.muted} />
        </View>
        <Meter value={item.share} color={item.color} />
        </Pressable>)}
      </View>
    </Sheet>}
  </>;
}

export function Expenses({ items, categories, methods, categoryId, showingPeriod, cardLabel, onFilter, onClearPeriod, onClearCard, onEdit, onAdd, onCategories }: {
  items: Item<Expense>[]; categories: Item<Category>[]; methods: Item<PaymentMethod>[]; categoryId: string; showingPeriod?: string;
  cardLabel?: string; onFilter: (id: string) => void; onClearPeriod: () => void; onClearCard: () => void;
  onEdit: (item: Item<Expense>) => void; onAdd: () => void; onCategories: () => void;
}) {
  const { colors, ui } = useTheme();
  const fontFamily = useTypeface();
  const [search, setSearch] = useState('');
  const query = searchKey(search);
  const names = new Map(categories.map(item => [item.id, item.value.name]));
  const payments = new Map(methods.map(item => [item.id, item.value]));
  const filtered = items.filter(({ value }) => {
    if (categoryId && value.categoryId !== categoryId) return false;
    if (!query) return true;
    const payment = value.paymentId ? payments.get(value.paymentId) : undefined;
    return [value.note, names.get(value.categoryId), payment?.name, payment ? paymentTypes[payment.type] : undefined,
      value.paymentType ? expensePaymentTypes[value.paymentType] : undefined]
      .some(label => label && searchKey(label).includes(query));
  });
  return <>
    <Text accessibilityRole="header" style={ui.title}>Gastos</Text>
    <View style={ui.wrap}>
      <Button label="Novo gasto" onPress={onAdd} />
      <Button label="Categorias" tone="secondary" onPress={onCategories} />
    </View>
    {showingPeriod && <View style={[ui.card, ui.row]}>
      <Text style={[ui.muted, styles.flex]}>{showingPeriod}</Text>
      <Button label="Todo o histórico" tone="secondary" onPress={onClearPeriod} />
    </View>}
    {cardLabel && <View style={[ui.card, ui.row]}>
      <Text style={[ui.label, styles.flex]}>{cardLabel}</Text>
      <Button label="Todos os cartões" tone="secondary" onPress={onClearCard} />
    </View>}
    <View style={[styles.search, { borderColor: colors.line, backgroundColor: colors.paper }]}>
      <Search size={19} color={colors.accent} />
      <TextInput accessibilityLabel="Buscar gastos" placeholder="Buscar gastos" placeholderTextColor={colors.muted} value={search}
        autoCorrect={false} returnKeyType="search" onChangeText={setSearch} style={[styles.searchInput, { color: colors.ink, fontFamily }]} />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setSearch('')} style={styles.arrow}>
        <X size={19} color={colors.accent} />
      </Pressable>}
    </View>
    <View style={ui.wrap}>
      <Chip label="Todas" active={!categoryId} onPress={() => onFilter('')} />
      {categories.map(item => <Chip key={item.id} label={item.value.name} active={categoryId === item.id}
        icon={() => <CategoryIcon name={item.value.name} size={23} />} onPress={() => onFilter(item.id)} />)}
    </View>
    <ExpenseList title="Lançamentos" items={filtered} categories={categories} methods={methods} onEdit={onEdit}
      emptyMessage={query ? 'Nenhum gasto encontrado.' : undefined} />
  </>;
}

export function Goals({ goals, movements, onAdd, onEdit, onMovement, onEditMovement }: {
  goals: Item<Goal>[]; movements: Item<Movement>[]; onAdd: () => void; onEdit: (item: Item<Goal>) => void;
  onMovement: (goalId: string) => void; onEditMovement: (item: Item<Movement>) => void;
}) {
  const { colors, ui } = useTheme();
  const values = movements.map(item => item.value);
  const saved = goals.reduce((sum, item) => sum + goalBalance(item.id, values), 0);
  return <>
    <Text accessibilityRole="header" style={ui.title}>Metas</Text>
    <View style={[styles.summary, { backgroundColor: colors.hero }]}>
      <View style={ui.row}><Text style={[styles.summaryLabel, { color: colors.heroMuted }]}>Total guardado</Text><Target color={colors.heroMuted} size={22} /></View>
      <Text style={[styles.total, { color: colors.heroText }]} adjustsFontSizeToFit numberOfLines={1}>{money(saved)}</Text>
    </View>
    <Button label="Nova meta" onPress={onAdd} />
    {goals.length === 0 && <View style={ui.card}><Text style={ui.muted}>Crie uma meta para acompanhar quanto você já guardou.</Text></View>}
    {goals.map(goal => {
      const balance = goalBalance(goal.id, values);
      const target = goal.value.target;
      const progress = balance / target * 100;
      const history = movements.filter(item => item.value.goalId === goal.id)
        .sort((left, right) => right.value.date.localeCompare(left.value.date));
      return <View key={goal.id} style={ui.card}>
        <View style={ui.row}>
          <View style={[styles.shortcutIcon, { backgroundColor: colors.pale }]}><Target size={18} color={colors.accent} /></View>
          <Text style={[ui.heading, styles.flex]}>{goal.value.name}</Text>
          <Button label="Editar" tone="secondary" onPress={() => onEdit(goal)} />
        </View>
        <View style={ui.row}><View style={styles.flex}>
          <Text style={ui.heading}>{money(balance)}</Text><Text style={ui.muted}>de {money(target)}</Text>
        </View><Text style={[ui.label, { color: colors.accent }]}>{percentage(progress)}</Text></View>
        <Meter value={progress} />
        <Text style={ui.muted}>{balance >= target ? 'Meta atingida' : `Faltam ${money(target - balance)}`}
          {goal.value.deadline ? ` · Prazo ${dateLabel(goal.value.deadline)}` : ''}</Text>
        <Button label="Registrar aporte ou retirada" tone="secondary" onPress={() => onMovement(goal.id)} />
        {history.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => onEditMovement(item)} style={[ui.row, ui.divider, styles.listRow]}>
          <View style={styles.flex}>
            <Text style={ui.label}>{item.value.direction === 'deposit' ? 'Aporte' : 'Retirada'}</Text>
            <Text style={ui.muted}>{dateLabel(item.value.date)}</Text>
          </View>
          <Text style={ui.label}>{item.value.direction === 'deposit' ? '+' : '−'} {money(item.value.amount)}</Text>
        </Pressable>)}
      </View>;
    })}
  </>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listRow: { minHeight: 48 },
  category: { gap: 7 },
  summary: { padding: 20, borderRadius: 27, gap: 9, overflow: 'hidden' },
  summaryLabel: { fontSize: 13, fontWeight: '600' },
  total: { fontSize: 42, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  quickAdd: { flexDirection: 'row', gap: 5, alignItems: 'center', borderRadius: 16, minHeight: 44, paddingHorizontal: 13 },
  controls: { gap: 4, flexWrap: 'wrap' },
  periods: { flex: 1, flexWrap: 'nowrap', borderRadius: 25, padding: 3, borderWidth: 1, gap: 1 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 12, fontWeight: '800' },
  arrows: { flexDirection: 'row' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  shortcuts: { flexDirection: 'row', gap: 8 },
  shortcut: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 17, padding: 8 },
  shortcutIcon: { width: 33, height: 33, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 14, paddingRight: 4, borderWidth: 1, borderRadius: 17 },
  searchInput: { flex: 1, minHeight: 48, fontSize: 16, paddingVertical: 8 },
});
