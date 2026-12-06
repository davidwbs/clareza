import { Text, useTypeface } from './typeface';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import {
  Modal, Pressable, ScrollView, StyleSheet, TextInput, View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export type ThemeMode = 'light' | 'dark';
const light = {
  canvas: '#F2F4EF', paper: '#FCFDF9', ink: '#152721', muted: '#52675E', line: '#DAE2D9',
  accent: '#1B5948', onAccent: '#FFFFFF', green: '#2D7357', pale: '#E1EDE3', orange: '#A1442D',
  hero: '#153B32', heroText: '#FAFFF9', heroMuted: '#D3EBDF', heroRule: '#668D7F', chartPrevious: '#91A59A',
};
const dark: typeof light = {
  canvas: '#0E1916', paper: '#172621', ink: '#EDF6F0', muted: '#ABC1B6', line: '#2D4239',
  accent: '#A4DFBF', onAccent: '#102B21', green: '#9DDAB1', pale: '#233C32', orange: '#FFB7A0',
  hero: '#20473B', heroText: '#FAFFF9', heroMuted: '#D3EBDF', heroRule: '#668D7F', chartPrevious: '#91A59A',
};

function createTheme(colors: typeof light) {
  const ui = StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.canvas },
    stack: { gap: 13 },
    page: { paddingHorizontal: 20, paddingTop: 11, paddingBottom: 32, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    title: { fontSize: 35, lineHeight: 43, fontWeight: '800', letterSpacing: -1.7, color: colors.ink },
    heading: { fontSize: 19, lineHeight: 25, fontWeight: '800', color: colors.ink, letterSpacing: -0.55 },
    body: { fontSize: 15, lineHeight: 22, color: colors.ink },
    muted: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: colors.muted },
    label: { fontSize: 14, fontWeight: '700', color: colors.ink },
    error: { fontSize: 14, lineHeight: 20, color: colors.orange },
    card: { backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1, borderRadius: 23, padding: 16, gap: 12 },
    divider: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 11 },
  });
  const controls = StyleSheet.create({
    button: { minHeight: 44, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' },
    primary: { backgroundColor: colors.accent },
    secondary: { backgroundColor: colors.pale },
    buttonText: { fontSize: 14, fontWeight: '800', color: colors.ink, textAlign: 'center' },
    inverse: { color: colors.onAccent },
    dim: { opacity: 0.6 },
    chip: { borderRadius: 24, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
    chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    chipText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
    field: { gap: 6 },
    input: { minHeight: 47, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.paper, color: colors.ink, fontSize: 16 },
    meter: { height: 7, backgroundColor: colors.pale, borderRadius: 6, overflow: 'hidden' },
    flex: { flex: 1 },
  });
  return { colors, ui, controls, dark: colors === dark };
}

const themes = { light: createTheme(light), dark: createTheme(dark) };
const ThemeContext = createContext<ThemeMode>('light');
export function ThemeProvider({ mode, children }: { mode: ThemeMode; children: ReactNode }) {
  return <ThemeContext.Provider value={mode}>{children}</ThemeContext.Provider>;
}
export function useTheme() { return themes[useContext(ThemeContext)]; }

export function Button({ label, onPress, tone = 'primary', disabled = false }: {
  label: string; onPress: () => void; tone?: 'primary' | 'secondary' | 'danger'; disabled?: boolean;
}) {
  const { ui, controls: styles } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, tone === 'primary' ? styles.primary : styles.secondary, (pressed || disabled) && styles.dim]}>
    <Text style={[styles.buttonText, tone === 'primary' && styles.inverse, tone === 'danger' && ui.error]}>{label}</Text>
  </Pressable>;
}

export function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: (color: string) => ReactNode }) {
  const { colors, controls: styles } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={[styles.chip, icon && styles.chipWithIcon, active && styles.chipActive]}>
    {icon?.(active ? colors.onAccent : colors.accent)}
    <Text style={[styles.chipText, active && styles.inverse]}>{label}</Text>
  </Pressable>;
}

export function Field({ label, accessory, ...props }: TextInputProps & { label: string; accessory?: ReactNode }) {
  const { colors, ui, controls: styles } = useTheme();
  const fontFamily = useTypeface();
  const input = <TextInput {...props} accessibilityLabel={label} style={[styles.input, { fontFamily }, !!accessory && { paddingRight: 52 }, props.style]}
    placeholderTextColor={colors.muted} />;
  return <View style={styles.field}>
    <Text style={ui.label}>{label}</Text>
    {accessory ? <View>{input}<View style={{ position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' }}>{accessory}</View></View> : input}
  </View>;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { ui, controls: styles } = useTheme();
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SafeAreaView style={ui.fill} onTouchStart={event => event.stopPropagation()}>
      <ScrollView testID="sheet-scroll" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
        <View style={ui.row}>
          <Text accessibilityRole="header" style={[ui.heading, styles.flex]}>{title}</Text>
          <Button label="Fechar" tone="secondary" onPress={onClose} />
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

export function Meter({ value, color }: { value: number; color?: string }) {
  const { colors, controls: styles } = useTheme();
  const progress = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress) }} style={styles.meter}>
    <View style={{ backgroundColor: color ?? colors.green, width: `${progress}%`, height: '100%', borderRadius: 6 }} />
  </View>;
}

