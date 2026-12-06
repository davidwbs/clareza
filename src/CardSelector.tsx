import { Text } from './typeface';
import { useLayoutEffect, useRef, useState } from 'react';
import { CreditCard, Equal, Layers, TrendingDown, TrendingUp } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, View } from 'react-native';
import { dateLabel, money, paymentTypes, percentage } from './domain';
import type { CardGroup, CardMode, CardScope, PaymentMethod, report } from './domain';
import { Chip, useTheme } from './ui';
import { paymentAppearance } from './paymentAppearance';

export type CardSlide = {
  key: string; result: ReturnType<typeof report>; group?: CardGroup;
  mode?: CardMode; method?: PaymentMethod; scope?: CardScope;
};

export const cardModes: CardMode[] = ['credit', 'debit'];
const dateRange = ({ start, end }: { start: string; end: string }) =>
  start === end ? dateLabel(start) : `${dateLabel(start)} a ${dateLabel(end)}`;

export function CardSelector({ slides, active, onSelect, onMode }: {
  slides: CardSlide[]; active: CardSlide; onSelect: (key: string) => void; onMode: (mode: CardMode) => void;
}) {
  const { ui, colors } = useTheme();
  const [width, setWidth] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const index = slides.findIndex(slide => slide.key === active.key);
  const activeIndex = useRef(index);
  activeIndex.current = index;
  const order = JSON.stringify(slides.map(slide => slide.key));
  useLayoutEffect(() => {
    if (width) scroll.current?.scrollTo({ x: activeIndex.current * width, animated: false });
  }, [width, order]);

  if (slides.length === 1) return <Summary slide={active} />;

  return <View style={styles.block}>
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} onTouchStart={event => event.stopPropagation()} style={styles.window}>
      {width ? <ScrollView ref={scroll} horizontal pagingEnabled decelerationRate="fast" disableIntervalMomentum
        nestedScrollEnabled directionalLockEnabled showsHorizontalScrollIndicator={false} bounces={false} style={styles.scroller}
        testID="card-carousel" scrollEventThrottle={16} onScroll={event => {
          const next = slides[Math.round(event.nativeEvent.contentOffset.x / width)];
          if (next && next.key !== active.key) onSelect(next.key);
        }}>
        {slides.map(slide => <View key={slide.key} testID={slide.key === active.key ? 'current-card-summary' : undefined} style={{ width }} accessibilityElementsHidden={slide.key !== active.key}
          importantForAccessibility={slide.key === active.key ? 'auto' : 'no-hide-descendants'} aria-hidden={slide.key !== active.key}>
          <Summary slide={slide} />
        </View>)}
      </ScrollView> : <Summary slide={active} />}
    </View>
    <View style={styles.pagination}>
      {slides.length <= 9 && <View style={styles.marks} accessible={false}>{slides.map((slide, position) =>
        <View key={slide.key} style={[styles.mark, { backgroundColor: position === index ? colors.accent : colors.chartPrevious, width: position === index ? 14 : 4 }]} />)}</View>}
      <Text testID="card-position" accessibilityLiveRegion="polite" accessibilityLabel={`Posição ${index + 1} de ${slides.length}`}
        style={[ui.muted, styles.position]}>{index + 1} / {slides.length}</Text>
    </View>
    {!!active.group && <View style={styles.modes}>
      {cardModes.filter(mode => active.group?.modes[mode]).map(mode =>
        <Chip key={mode} label={paymentTypes[mode]} active={active.mode === mode} onPress={() => onMode(mode)} />)}
    </View>}
  </View>;
}

function Summary({ slide }: { slide: CardSlide }) {
  const { colors, ui } = useTheme();
  const { result, scope, method } = slide;
  const comparison = result.delta === 0 ? 'Mesmo total do período anterior'
    : `${money(Math.abs(result.delta))} a ${result.delta > 0 ? 'mais' : 'menos'}`;
  const ChangeIcon = result.delta > 0 ? TrendingUp : result.delta < 0 ? TrendingDown : Equal;
  const Mark = method ? CreditCard : Layers;
  return <LinearGradient colors={method ? paymentAppearance(method).colors : ['#17362E', '#1D4C3D', '#28654F']}
    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary}>
    <View pointerEvents="none" style={[styles.arc, styles.outer]} /><View pointerEvents="none" style={[styles.arc, styles.middle]} />
    <View pointerEvents="none" style={[styles.arc, styles.inner]} />
    <View style={ui.row}>
      <Text numberOfLines={1} style={[styles.title, styles.grow, { color: colors.heroText }]}>{scope?.label ?? 'Todos os meios'}</Text>
      {scope?.ids.length === 1 && method?.model && <Text numberOfLines={1} style={styles.model}>{method.model}</Text>}
      <View style={styles.markBox}><Mark color="#F1FFF5" size={17} strokeWidth={1.65} /></View>
    </View>
    <Text style={styles.caption}>Total gasto · {dateRange(result.current)}</Text>
    <Text style={styles.total} adjustsFontSizeToFit numberOfLines={1}>{money(result.total)}</Text>
    <View style={styles.change}><ChangeIcon color="#F1FFF5" size={15} />
      <Text style={styles.delta}>{comparison}{result.variation !== null && result.delta !== 0 ? ` (${percentage(result.variation)})` : ''}</Text></View>
    <Text style={styles.previous}>Anterior · {dateRange(result.previous)} · {money(result.before)}</Text>
  </LinearGradient>;
}

const styles = StyleSheet.create({
  block: { gap: 7 }, window: { borderRadius: 26, overflow: 'hidden' }, scroller: { minHeight: 202 },
  pagination: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mark: { height: 4, borderRadius: 3 },
  position: { alignSelf: 'center', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  modes: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  summary: { flex: 1, minHeight: 202, borderRadius: 26, padding: 18, gap: 5, overflow: 'hidden' },
  title: { fontSize: 15, fontWeight: '800' }, grow: { flex: 1 },
  markBox: { width: 31, height: 31, borderRadius: 11, backgroundColor: '#F1FFF51F', alignItems: 'center', justifyContent: 'center' },
  model: { maxWidth: '34%', color: '#F1FFF5', fontSize: 12, fontWeight: '700' },
  caption: { color: '#E2F3E9', fontSize: 12, fontWeight: '600' },
  total: { color: '#FAFFF9', fontSize: 45, lineHeight: 54, fontWeight: '800', letterSpacing: -2.4, fontVariant: ['tabular-nums'] },
  change: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', flexShrink: 1, gap: 6, borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#F1FFF51F' },
  delta: { flexShrink: 1, color: '#FAFFF9', fontSize: 12, fontWeight: '800' },
  previous: { color: '#E2F3E9', fontSize: 11, fontWeight: '600' },
  arc: { position: 'absolute', borderWidth: 1, borderColor: '#EAFFF44F', width: 225, height: 245, borderRadius: 104, transform: [{ rotate: '-34deg' }] },
  outer: { right: -95, top: 7 }, middle: { right: -112, top: 16 }, inner: { right: -130, top: 25, backgroundColor: '#F2FFCF12' },
});
