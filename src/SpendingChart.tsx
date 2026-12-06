import { Text } from './typeface';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { dateLabel, money, spendingBars } from './domain';
import type { Period, SpendingBar, report } from './domain';
import { Chip, useTheme } from './ui';

type Result = ReturnType<typeof report>;

export function SpendingChart({ result, period }: { result: Result; period: Period }) {
  const { ui } = useTheme();
  const [compare, setCompare] = useState(period === 'dia');
  const comparison = compare || period === 'dia';
  const bars: SpendingBar[] = comparison ? [
    { ...result.previous, amount: result.before, label: 'Anterior' },
    { ...result.current, amount: result.total, label: 'Selecionado' },
  ] : spendingBars(result.rows, period === 'mes' ? 'dia' : period, result.current);
  const description = comparison ? 'Total de cada período' : period === 'ano' ? 'Total por mês'
    : period === 'mes' ? 'Total por dia do mês' : 'Total por dia da semana';

  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Gráfico de gastos</Text>
    {period !== 'dia' && <View style={ui.wrap}>
      <Chip label="Evolução" active={!comparison} onPress={() => setCompare(false)} />
      <Chip label="Comparar períodos" active={comparison} onPress={() => setCompare(true)} />
    </View>}
    <Text style={ui.muted}>{description}</Text>
    {bars.some(bar => bar.amount > 0) ? <Bars key={String(comparison)} bars={bars} comparison={comparison} />
      : <Text style={ui.body}>Nenhum gasto para mostrar no gráfico.</Text>}
    <View style={[ui.row, ui.divider]}>
      <View style={styles.metric}>
        <Text style={ui.muted}>Lançamentos</Text>
        <Text style={ui.heading}>{result.rows.length}</Text>
      </View>
      <View style={styles.metric}>
        <Text style={ui.muted}>Média por gasto</Text>
        <Text style={ui.heading}>{result.rows.length ? money(Math.round(result.total / result.rows.length)) : money(0)}</Text>
      </View>
    </View>
  </View>;
}

function Bars({ bars, comparison }: { bars: SpendingBar[]; comparison: boolean }) {
  const { colors, ui } = useTheme();
  const [selection, setSelection] = useState<number | null>(null);
  const index = selection !== null && bars[selection] ? selection : bars.findLastIndex(bar => bar.amount > 0);
  const chosen = bars[index];
  const date = chosen.start === chosen.end ? dateLabel(chosen.start) : `${dateLabel(chosen.start)} a ${dateLabel(chosen.end)}`;
  const peak = Math.max(...bars.map(bar => bar.amount), 1);

  return <>
    <View style={[ui.row, styles.detail, { backgroundColor: colors.pale }]}>
      <Text style={[ui.muted, styles.metric]} accessibilityLiveRegion="polite">{date}</Text>
      <Text style={ui.label}>{money(chosen.amount)}</Text>
    </View>
    <ScrollView horizontal={bars.length > 8} scrollEnabled={bars.length > 8} contentContainerStyle={[styles.chart, bars.length <= 8 && styles.fill]}>
      {bars.map((bar, i) => {
        const selected = index === i;
        const color = selected ? colors.green : colors.chartPrevious;
        const height = bar.amount ? Math.max(5, bar.amount / peak * 92) : 2;
        return <Pressable key={bar.start} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={`${bar.label}, ${money(bar.amount)}`} onPress={() => setSelection(i)} style={[styles.column, bars.length > 8 && styles.fixedColumn]}>
          <View style={[styles.track, { borderBottomColor: colors.line }]}>
            <LinearGradient colors={bar.amount ? [color, `${color}83`] : [colors.line, colors.line]}
              style={[styles.bar, { height }]} />
          </View>
          <Text numberOfLines={1} style={[styles.axis, comparison && styles.longAxis, { color: selected ? colors.ink : colors.muted }]}>{bar.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </>;
}

const styles = StyleSheet.create({
  metric: { flex: 1, gap: 2 },
  detail: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingTop: 4 },
  fill: { width: '100%' }, fixedColumn: { width: 44, flex: 0 },
  column: { flex: 1, minWidth: 0, alignItems: 'center' },
  track: { width: '100%', height: 98, alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 1 },
  bar: { width: '68%', maxWidth: 56, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  axis: { marginTop: 7, textAlign: 'center', fontSize: 9, fontWeight: '700', width: '100%' },
  longAxis: { fontSize: 12 },
});
