import { Text } from './typeface';
import { Bell, Calculator, CalendarDays, ChevronRight, CircleUserRound, Clock3, Download, House, Landmark, ListChecks, RefreshCw, Settings2, ShieldCheck, Target, Wallet, X } from 'lucide-react-native';
import { ClarezaMark } from './ClarezaMark';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip, Sheet, useTheme } from './ui';
import type { ThemeMode } from './ui';

export type Destination = 'overview' | 'expenses' | 'calendar' | 'wallet' | 'goals' | 'loans' | 'installments' | 'calculator';

export const destinations = [
  { id: 'overview', title: 'Início', icon: House }, { id: 'expenses', title: 'Gastos', icon: Clock3 },
  { id: 'calendar', title: 'Calendário', icon: CalendarDays }, { id: 'wallet', title: 'Carteira', icon: Wallet },
  { id: 'goals', title: 'Metas', icon: Target },
  { id: 'loans', title: 'Empréstimos', icon: Landmark }, { id: 'installments', title: 'Parcelas', icon: ListChecks },
  { id: 'calculator', title: 'Calculadora', icon: Calculator },
] as const;

export function Avatar({ photo, email, size = 42 }: { photo: string | null; email?: string; size?: number }) {
  const { colors } = useTheme();
  const letters = email?.split('@')[0].split(/[._-]/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'C';
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.pale, borderColor: colors.line }]}>
    {photo ? <Image source={{ uri: photo }} style={{ width: size, height: size }} />
      : <Text style={[styles.initials, { color: colors.accent, fontSize: size * 0.35 }]}>{letters}</Text>}
  </View>;
}

export function Drawer({ email, photo, active, onNavigate, onSettings, onClose }: {
  email?: string; photo: string | null; active: Destination; onNavigate: (page: Destination) => void; onSettings: () => void; onClose: () => void;
}) {
  const { colors, ui } = useTheme();
  return <Modal transparent visible animationType="fade" onRequestClose={onClose}>
    <View testID="side-menu" style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Fechar menu lateral" onPress={onClose} />
      <SafeAreaView style={[styles.drawer, { backgroundColor: colors.paper, borderColor: colors.line }]}>
        <View style={[ui.row, styles.drawerHeader]}>
          <View style={styles.wordmark}><ClarezaMark /><Text accessibilityRole="header" style={ui.heading}>Clareza</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={onClose}
            style={[styles.icon, { backgroundColor: colors.canvas, borderColor: colors.line }]}><X size={19} color={colors.muted} /></Pressable>
        </View>
        <ScrollView testID="side-menu-scroll" style={styles.grow} showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerContent}>
          <View style={styles.navSection}>
          {destinations.map(({ id, title, icon: Icon }) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === active }} onPress={() => onNavigate(id)}
            style={[styles.drawerLink, id === active && { backgroundColor: colors.pale }]}>
            <Icon size={19} color={id === active ? colors.accent : colors.muted} strokeWidth={1.7} />
            <Text style={[ui.label, styles.grow, id === active && { color: colors.accent }]}>{title}</Text>
            {id === active && <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />}
          </Pressable>)}
          </View>
          <View style={[styles.settingsGroup, { borderTopColor: colors.line }]}>
            <Pressable accessibilityRole="button" onPress={onSettings} style={styles.drawerLink}>
              <Settings2 size={19} color={colors.accent} strokeWidth={1.7} /><Text style={[ui.label, styles.grow]}>Configurações</Text><ChevronRight size={16} color={colors.muted} />
            </Pressable>
          </View>
        </ScrollView>
        <View style={[styles.drawerFooter, { borderTopColor: colors.line }]}><Avatar photo={photo} email={email} size={35} />
          <Text style={[ui.muted, styles.grow]} numberOfLines={1}>{email}</Text></View>
      </SafeAreaView>
    </View>
  </Modal>;
}

export function Preferences({ mode, onMode, onAccount, onPrivacy, onReminders, onSync, onExport, onClose }: {
  mode: ThemeMode; onMode: (mode: ThemeMode) => void; onAccount: () => void; onPrivacy: () => void; onClose: () => void;
  onReminders: () => void; onSync: () => void; onExport: () => void;
}) {
  const { colors, ui } = useTheme();
  const features = [
    { title: 'Lembretes de vencimento', icon: Bell, onPress: onReminders },
    { title: 'Dados e sincronização', icon: RefreshCw, onPress: onSync },
    { title: 'Exportar gastos', icon: Download, onPress: onExport },
  ];
  return <Sheet title="Configurações" onClose={onClose}>
    <View style={ui.card}>
      <Text style={ui.heading}>Aparência</Text>
      <View style={ui.wrap}>
        <Chip label="Modo claro" active={mode === 'light'} onPress={() => onMode('light')} />
        <Chip label="Modo escuro" active={mode === 'dark'} onPress={() => onMode('dark')} />
      </View>
    </View>
    <View style={ui.card}>
      <Pressable onPress={onAccount} accessibilityRole="button" style={[ui.row, styles.navItem]}><CircleUserRound color={colors.accent} size={20} /><Text style={[ui.label, styles.grow]}>Conta e foto do perfil</Text><ChevronRight color={colors.muted} size={18} /></Pressable>
      <Pressable onPress={onPrivacy} accessibilityRole="button" style={[ui.row, ui.divider, styles.navItem]}><ShieldCheck color={colors.accent} size={20} /><Text style={[ui.label, styles.grow]}>Privacidade</Text><ChevronRight color={colors.muted} size={18} /></Pressable>
    </View>
    <View style={ui.card}>
      {features.map(({ title, icon: Icon, onPress }, index) => <Pressable key={title} onPress={onPress} accessibilityRole="button"
        style={[ui.row, index > 0 && ui.divider, styles.navItem]}>
        <Icon color={colors.accent} size={20} /><Text style={[ui.label, styles.grow]}>{title}</Text><ChevronRight color={colors.muted} size={18} />
      </Pressable>)}
    </View>
  </Sheet>;
}

export function Privacy({ onBack }: { onBack: () => void }) {
  const { ui } = useTheme();
  return <Sheet title="Privacidade" onClose={onBack}>
    <View style={ui.card}><Text style={ui.heading}>Acesso à conta</Text><Text style={ui.body}>Você pode entrar com senha, código temporário por e-mail ou Google. O servidor verifica a conta conectada antes de ler ou gravar lançamentos, metas e meios de pagamento.</Text></View>
    <View style={ui.card}><Text style={ui.heading}>Dados no aparelho</Text><Text style={ui.body}>O app guarda uma cópia do histórico e das alterações pendentes para funcionar sem internet. A foto de perfil fica neste aparelho. Sair da conta limpa a cópia local dos lançamentos.</Text></View>
    <View style={ui.card}><Text style={ui.heading}>Cartões cadastrados manualmente</Text><Text style={ui.body}>A carteira salva o nome, o tipo, a cor e o nome que você quiser exibir. O app dispensa número, validade e código de segurança e não se conecta ao banco.</Text></View>
    <Button label="Voltar às configurações" tone="secondary" onPress={onBack} />
  </Sheet>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#09070DBC', flexDirection: 'row', paddingVertical: 9, paddingLeft: 9 },
  drawer: { width: '79%', maxWidth: 328, borderWidth: 1, borderRadius: 26, overflow: 'hidden' },
  drawerHeader: { paddingHorizontal: 16, paddingVertical: 10 },
  drawerContent: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 15, gap: 16 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  navSection: { gap: 4 }, drawerLink: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 16, paddingHorizontal: 13 },
  activeDot: { width: 6, height: 6, borderRadius: 3 },
  settingsGroup: { borderTopWidth: 1, paddingTop: 11 },
  drawerFooter: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, paddingHorizontal: 15, paddingVertical: 13 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1 },
  initials: { fontWeight: '800' },
  grow: { flex: 1 },
  icon: { minWidth: 44, minHeight: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  navItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 11 },
});
