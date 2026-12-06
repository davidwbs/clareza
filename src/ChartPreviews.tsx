import { Text } from './typeface';
import { useId } from 'react';
import { ArrowUpRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from 'react-native-svg';
import { money, percentage, spendingBars } from './domain';
import type { Period, report } from './domain';
import { useTheme } from './ui';
import { CategoryIcon } from './categoryVisuals';

type Report = ReturnType<typeof report>;
export const categoryColors = ['#34745F', '#8CBB9E', '#9B7DBA', '#D7A16B', '#709DC0', '#CB89A0'];
export type CategorySlice = { id: string; name: string; amount: number; share: number; color: string };
const shortMoney = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });

export function AreaPreview({ result, period, onOpen }: { result: Report; period: Period; onOpen: () => void }) {
  const { ui, colors } = useTheme();
  const fill = `gastos-${useId().replace(/[^a-z0-9]/gi, '')}`;
  const bars = spendingBars(result.rows, period === 'ano' ? 'ano' : 'dia', result.current);
  const total = Math.max(result.total, 1);
  let running = 0;
  const points = [{ x: 3, y: 112 }, ...bars.map((bar, index) => ({
    x: 3 + ((index + 1) / bars.length) * 342,
    y: 112 - (running += bar.amount) / total * 101,
  }))];
  const line = points.slice(1).reduce((path, point, index) => {
    const last = points[index];
    const mid = (last.x + point.x) / 2;
    return `${path} C ${mid} ${last.y} ${mid} ${point.y} ${point.x} ${point.y}`;
  }, 'M 3 112');
  const shown = [...new Set([0, Math.floor((bars.length - 1) / 2), bars.length - 1])];
  const last = points[bars.findLastIndex(bar => bar.amount > 0) + 1];

  return <Pressable style={ui.card} accessibilityRole="button" accessibilityLabel="Abrir gráfico de gastos em barras" onPress={onOpen}>
    <View style={ui.row}><View style={styles.legend}><Text style={ui.heading}>Gráfico de gastos</Text><Text style={ui.muted}>Gasto acumulado no período</Text></View>
      <View style={[styles.drill, { backgroundColor: colors.pale }]}><ArrowUpRight color={colors.accent} size={17} /></View>
    </View>
    {result.total > 0 ? <View style={styles.plotRow}>
      <View style={styles.scale}>{[result.total, result.total / 2, 0].map((amount, index) => <Text key={index} style={[ui.muted, styles.tick]}>
        {shortMoney.format(amount / 100)}
      </Text>)}</View>
      <View style={styles.legend}><Svg width="100%" height={115} viewBox="0 0 350 118" preserveAspectRatio="none">
      <Defs><LinearGradient id={fill} x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor={colors.accent} stopOpacity={0.31} />
        <Stop offset="1" stopColor={colors.accent} stopOpacity={0.015} /></LinearGradient></Defs>
      {[11, 61.5, 112].map(y => <Line key={y} x1={3} x2={345} y1={y} y2={y} stroke={colors.line} strokeWidth={1} />)}
        <Path d={`${line} L 345 112 Z`} fill={`url(#${fill})`} />
        <Line x1={last.x} x2={last.x} y1={last.y} y2={112} stroke={colors.accent} strokeDasharray="3 4" opacity={0.5} />
        <Path d={line} fill="none" stroke={colors.accent} strokeWidth={2.8} strokeLinecap="round" />
        <Circle cx={last.x} cy={last.y} r={4.9} fill={colors.accent} stroke={colors.paper} strokeWidth={2} />
    </Svg>
    <View style={ui.row}>
      {shown.map(index => <Text key={index} style={[ui.muted, styles.tick]}>
        {period === 'ano' ? bars[index].label : bars[index].start.slice(5).split('-').reverse().join('/')}
      </Text>)}
    </View></View></View> : <Text style={ui.muted}>Nenhum gasto no período.</Text>}
  </Pressable>;
}

export function CategoryPreview({ slices, total, onOpen }: { slices: CategorySlice[]; total: number; onOpen: () => void }) {
  const { ui, colors } = useTheme();
  const radius = 55;
  const perimeter = 2 * Math.PI * radius;
  const remaining = slices.slice(3).reduce((sum, item) => sum + item.amount, 0);
  const segments = [...slices.slice(0, 3), ...(remaining ? [{ id: 'remaining', name: 'Demais categorias', amount: remaining,
    share: remaining / total * 100, color: colors.chartPrevious }] : [])];
  let position = 0;
  return <Pressable style={ui.card} accessibilityRole="button" accessibilityLabel="Abrir gastos por categoria" onPress={onOpen}>
    <View style={ui.row}><Text style={ui.heading}>Por categoria</Text>
      <View style={[styles.drill, { backgroundColor: colors.pale }]}><ArrowUpRight color={colors.accent} size={17} /></View></View>
    {!segments.length ? <Text style={ui.muted}>Nenhum gasto no período.</Text> : <View style={ui.row}>
      <View style={styles.ring}>
        <Svg width={132} height={132} viewBox="0 0 132 132">
          <Circle cx={66} cy={66} r={radius} fill="none" stroke={colors.line} strokeWidth={13} />
          {segments.map(segment => {
            const length = segment.amount / total * perimeter;
            const offset = position;
            position += length;
            const gap = segments.length === 1 ? 0 : Math.min(length * 0.35, 4.5);
            return <Circle key={segment.id} cx={66} cy={66} r={radius} fill="none" stroke={segment.color} strokeWidth={13}
              strokeDasharray={[length - gap, perimeter - length + gap]} strokeDashoffset={-offset} rotation={-90} originX={66} originY={66} />;
          })}
        </Svg>
        <View pointerEvents="none" style={styles.center}><Text style={[ui.heading, styles.ringValue]} numberOfLines={1} adjustsFontSizeToFit>{money(total)}</Text>
          <Text style={[ui.muted, styles.ringLabel]}>Total gasto</Text></View>
      </View>
      <View style={styles.legend}>{segments.map(item => <View key={item.id} style={styles.legendRow}>
        <CategoryIcon name={item.name} size={25} />
        <View style={[styles.dot, { backgroundColor: item.color }]} />
        <Text numberOfLines={1} style={[ui.muted, styles.legendLabel]}>{item.name}</Text>
        <Text style={ui.label}>{percentage(item.share)}</Text>
      </View>)}</View>
    </View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  drill: { width: 33, height: 33, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  plotRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  scale: { height: 115, justifyContent: 'space-between', alignItems: 'flex-end', paddingVertical: 3 },
  tick: { fontSize: 10, lineHeight: 14, fontVariant: ['tabular-nums'] },
  ring: { width: 132, height: 132 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 19 },
  ringValue: { fontSize: 14, lineHeight: 20, letterSpacing: -0.45 }, ringLabel: { fontSize: 10, lineHeight: 15 },
  legend: { flex: 1, gap: 4 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLabel: { flex: 1 }, dot: { width: 7, height: 7, borderRadius: 4 },
});
