import { Text } from './typeface';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { calendarDays, dateLabel, expensePaymentTypes, money, shiftMonth } from './domain';
import type { Category, Expense, PaymentMethod } from './domain';
import { Button, Chip, useTheme } from './ui';
import { CategoryIcon } from './categoryVisuals';

type Item<T> = { id: string; value: T };
const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function CalendarScreen({ today, items, categories, methods, onEdit, onAdd, selected, onSelect }: {
  today: string; items: Item<Expense>[]; categories: Item<Category>[]; methods: Item<PaymentMethod>[];
  onEdit: (item: Item<Expense>) => void; onAdd: (date: string) => void; selected: string; onSelect: (date: string) => void;
}) {
  const { ui, colors } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [pickerYear, setPickerYear] = useState(Number(selected.slice(0, 4)));
  const month = shiftMonth(selected, 0);
  const days = calendarDays(month);
  const totals = new Map<string, number>();
  items.forEach(item => totals.set(item.value.date, (totals.get(item.value.date) ?? 0) + item.value.amount));
  const dayItems = items.filter(item => item.value.date === selected);
  const monthSpent = days.reduce((sum, date) => sum + (date ? totals.get(date) ?? 0 : 0), 0);
  const year = month.slice(0, 4);
  const title = `${months[Number(month.slice(5, 7)) - 1]} de ${year}`;
  const step = (amount: number) => onSelect(shiftMonth(month, amount));
  return <>
    <Text accessibilityRole="header" style={ui.title}>Calendário</Text>
    <View style={ui.card}>
      <View style={ui.row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => step(-1)} style={styles.arrow}><ChevronLeft color={colors.ink} size={22} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Escolher mês e ano" onPress={() => { setPickerYear(Number(year)); setChoosing(!choosing); }}><Text numberOfLines={1} style={ui.heading}>{title}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => step(1)} style={styles.arrow}><ChevronRight color={colors.ink} size={22} /></Pressable>
      </View>
      {choosing ? <>
        <View style={ui.row}><Button label="Ano anterior" tone="secondary" onPress={() => setPickerYear(pickerYear - 1)} />
          <Text style={ui.label}>{pickerYear}</Text><Button label="Próximo ano" tone="secondary" onPress={() => setPickerYear(pickerYear + 1)} /></View>
        <View style={ui.wrap}>{months.map((name, index) => <Chip key={name} label={name} active={Number(year) === pickerYear && name === title.split(' ')[0]}
          onPress={() => { onSelect(`${pickerYear}-${String(index + 1).padStart(2, '0')}-01`); setChoosing(false); }} />)}</View>
      </> : <>
        <View style={styles.week}>{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(name => <Text key={name} style={[ui.muted, styles.dayHeading]}>{name}</Text>)}</View>
        {Array.from({ length: days.length / 7 }, (_, week) => <View key={week} style={styles.week}>
          {days.slice(week * 7, week * 7 + 7).map((date, i) => date ? <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected: date === selected }}
            accessibilityLabel={`${dateLabel(date)}, ${money(totals.get(date) ?? 0)}`} onPress={() => onSelect(date)}
            style={[styles.day, date === selected && { backgroundColor: colors.accent }]}>
            <Text style={[ui.label, date === selected && { color: colors.onAccent }, date === today && date !== selected && { color: colors.accent }]}>{Number(date.slice(8))}</Text>
            <View style={[styles.dot, totals.has(date) && { backgroundColor: date === selected ? colors.onAccent : colors.accent }]} />
          </Pressable> : <View key={`blank-${i}`} style={styles.day} />)}
        </View>)}
      </>}
      <View style={[ui.divider, ui.row]}><Text style={ui.muted}>Total do mês</Text><Text style={ui.label}>{money(monthSpent)}</Text></View>
    </View>
    <View style={ui.row}>
      <Text style={ui.heading}>{dateLabel(selected)}</Text>
      {selected <= today && <Button label="Registrar neste dia" tone="secondary" onPress={() => onAdd(selected)} />}
    </View>
    <ExpenseList title="Gastos do dia" items={dayItems} categories={categories} methods={methods} onEdit={onEdit} />
  </>;
}

export function ExpenseList({ title, items, categories, methods, onEdit, emptyMessage = 'Nenhum lançamento.' }: {
  title: string; items: Item<Expense>[]; categories: Item<Category>[]; methods?: Item<PaymentMethod>[]; onEdit: (item: Item<Expense>) => void;
  emptyMessage?: string;
}) {
  const { ui, colors } = useTheme();
  return <View style={ui.card}>
    <View style={ui.row}><Text accessibilityRole="header" style={ui.heading}>{title}</Text><Text style={ui.label}>{money(items.reduce((sum, item) => sum + item.value.amount, 0))}</Text></View>
    {!items.length && <Text style={ui.muted}>{emptyMessage}</Text>}
    {[...items].sort((a, b) => b.value.date.localeCompare(a.value.date)).map(item => {
      const category = categories.find(entry => entry.id === item.value.categoryId)?.value.name ?? 'Categoria';
      const method = methods?.find(entry => entry.id === item.value.paymentId)?.value.name
        ?? (item.value.paymentType ? expensePaymentTypes[item.value.paymentType] : undefined);
      return <Pressable key={item.id} accessibilityRole="button" onPress={() => onEdit(item)} style={[ui.row, ui.divider, styles.entry]}>
        <CategoryIcon name={category} />
        <View style={styles.grow}><Text style={ui.label}>{item.value.note || category}</Text>
          <Text style={ui.muted}>{dateLabel(item.value.date)} · {item.value.note ? category : 'Gasto'}{method ? ` · ${method}` : ''}</Text></View>
        <Text style={ui.label}>{money(item.value.amount)}</Text><ChevronRight size={15} color={colors.muted} />
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 2 }, dayHeading: { flex: 1, textAlign: 'center' },
  day: { flex: 1, minHeight: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center', gap: 4 },
  dot: { width: 4, height: 4, borderRadius: 2 }, arrow: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  entry: { minHeight: 52 }, grow: { flex: 1 },
});
