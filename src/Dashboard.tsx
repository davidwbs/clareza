import { randomUUID } from 'expo-crypto';
import { AlignLeft, Plus } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CalculatorScreen, useCalculatorSession } from './CalculatorScreen';
import { ClarezaMark } from './ClarezaMark';
import { readProfilePhoto, writeProfilePhoto } from './backend';
import type { Identity } from './backend';
import { CalendarScreen } from './calendar';
import { CategoryIcon } from './categoryVisuals';
import { DebtDetails, DebtForm, DebtScreen } from './debtScreens';
import { debtSummary } from './debts';
import type { DebtKind } from './debts';
import { updateReminderSchedule } from './deviceFeatures';
import { dateInZone, dateLabel, money, reportRanges } from './domain';
import type { CardScope, Category, Expense, Goal, Movement, Period } from './domain';
import { CategoryForm, ExpenseForm, GoalForm, MovementForm } from './forms';
import { active } from './ledger';
import type { Conflict, Operation, RecordRow } from './ledger';
import { Avatar, Drawer, Preferences, Privacy, destinations } from './preferences';
import type { Destination } from './preferences';
import { choosePhoto } from './profilePhoto';
import { Expenses, Goals, Overview } from './screens';
import { ExportSettings, ReminderSettings, SyncSettings } from './settingsScreens';
import { Text } from './typeface';
import { Button, Sheet, useTheme } from './ui';
import type { ThemeMode } from './ui';
import { useLedger } from './useLedger';
import { useReminders } from './useReminders';
import { useTabSwipe } from './useTabSwipe';
import { MethodDetails, MethodForm, WalletScreen } from './wallet';

type Item<T> = { id: string; value: T };
type Panel = { kind: 'expense'; item?: Item<Expense>; base?: number; date?: string; methodId?: string } | { kind: 'goal'; item?: Item<Goal>; base?: number }
  | { kind: 'movement'; goalId: string; item?: Item<Movement>; base?: number } | { kind: 'category'; item?: Item<Category>; base?: number }
  | { kind: 'method'; id?: string } | { kind: 'method-details'; id: string }
  | { kind: 'debt'; debtKind: DebtKind; id?: string; base?: number } | { kind: 'debt-details'; id: string }
  | { kind: 'categories' } | { kind: 'account'; fromSettings?: boolean } | { kind: 'conflicts' } | { kind: 'settings' } | { kind: 'privacy' }
  | { kind: 'reminders' } | { kind: 'sync-settings' } | { kind: 'export-settings' };

const dock = destinations.filter(item => ['overview', 'calendar', 'wallet', 'goals'].includes(item.id));

function describeChange(item: Operation | RecordRow | null) {
  if (!item) return 'Sem registro';
  if (!item.value) return 'Exclusão';
  switch (item.kind) {
    case 'expense': return `${money(item.value.amount)} · ${dateLabel(item.value.date)}${item.value.note ? ` · ${item.value.note}` : ''}`;
    case 'movement': return `${item.value.direction === 'deposit' ? 'Aporte' : 'Retirada'} de ${money(item.value.amount)} · ${dateLabel(item.value.date)}`;
    case 'goal': return `${item.value.name} · ${money(item.value.target)}${item.value.deadline ? ` · ${dateLabel(item.value.deadline)}` : ''}`;
    case 'category': return `${item.value.name} · ${item.value.archived ? 'Arquivada' : 'Ativa'}`;
    case 'profile': return item.value.zone;
    case 'payment': return `${item.value.name}${item.value.archived ? ' · Arquivado' : ''}`;
    case 'debt': return `${item.value.name} · ${money(item.value.total)} em ${item.value.count} parcelas`;
    case 'debtPayment': return `Parcela ${item.value.installment} · ${item.value.paidOn ? `Paga em ${dateLabel(item.value.paidOn)}` : 'Pagamento desmarcado'}`;
  }
}

export function Dashboard({ user, onSignedOut, mode, onMode }: { user: Identity; onSignedOut: () => void; mode: ThemeMode; onMode: (mode: ThemeMode) => void }) {
  const { colors, ui } = useTheme();
  const { state, status, sync, version, change, resolve, signOut } = useLedger(user.id);
  const [tab, setTab] = useState<Destination>('overview');
  const [period, setPeriod] = useState<Period>('mes');
  const [offset, setOffset] = useState(0);
  const [categoryId, setCategoryId] = useState('');
  const [periodFilter, setPeriodFilter] = useState(false);
  const [cardFilter, setCardFilter] = useState<CardScope>();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [photo, setPhoto] = useState(() => readProfilePhoto(user.id));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const calculator = useCalculatorSession();
  const categories = active(state, 'category').sort((a, b) => a.value.name.localeCompare(b.value.name, 'pt-BR'));
  const expenses = active(state, 'expense');
  const goals = active(state, 'goal');
  const methods = active(state, 'payment').sort((a, b) => Number(a.value.archived) - Number(b.value.archived));
  const selectedMethod = panel?.kind === 'method' || panel?.kind === 'method-details' ? methods.find(method => method.id === panel.id) : undefined;
  const movements = active(state, 'movement');
  const profile = active(state, 'profile')[0];
  const today = dateInZone(profile?.value.zone ?? 'America/Sao_Paulo');
  const debts = active(state, 'debt');
  const debtPayments = active(state, 'debtPayment').map(item => item.value);
  const reminders = useReminders(user.id, debts, debtPayments, state.loaded && !signingOut);
  const selectedDebt = panel?.kind === 'debt' || panel?.kind === 'debt-details' ? debts.find(item => item.id === panel.id) : undefined;
  const selectedDebtSummary = selectedDebt ? debtSummary(selectedDebt.id, selectedDebt.value, debtPayments, today) : undefined;
  const debtVersion = selectedDebt ? version('debt', selectedDebt.id) : 0;
  const range = reportRanges(period, offset, today).current;
  const close = () => setPanel(null);
  const settings = () => setPanel({ kind: 'settings' });
  const add = () => setPanel({ kind: 'expense' });
  const editExpense = (item: Item<Expense>) => setPanel({ kind: 'expense', item, base: version('expense', item.id) });
  const navigate = (page: Destination) => {
    setDrawerOpen(false);
    setTab(page);
    if (page === 'expenses') { setCategoryId(''); setPeriodFilter(false); setCardFilter(undefined); }
  };
  const { position, ...swipe } = useTabSwipe(dock.findIndex(item => item.id === tab), dock.length,
    state.loaded && !drawerOpen && panel === null, index => navigate(dock[index].id));
  const openSpending = (id: string, card?: CardScope) => {
    setCategoryId(id);
    setPeriodFilter(Boolean(id || card));
    setCardFilter(card);
    setTab('expenses');
  };
  const changePhoto = async (remove = false) => {
    setPhotoBusy(true);
    try {
      const selection = remove ? null : await choosePhoto();
      if (remove || selection) { writeProfilePhoto(user.id, selection); setPhoto(selection); }
    } catch { Alert.alert('Foto indisponível', 'Escolha outra imagem e tente novamente.'); }
    finally { setPhotoBusy(false); }
  };
  const pending = state.pending.length;
  const syncLabel = status === 'offline' ? 'Sem internet' : status === 'error' ? 'Falha na sincronização'
    : status === 'synced' && !pending ? 'Sincronizado' : 'Sincronizando…';

  const exit = () => {
    const leave = async () => {
      setSigningOut(true);
      try { await signOut(); }
      catch { Alert.alert('Não foi possível sair', 'Tente novamente.'); setSigningOut(false); return; }
      await updateReminderSchedule(user.id, null).catch(() => {});
      onSignedOut();
    };
    if (pending || state.conflicts.length) {
      Alert.alert('Sair da conta?', 'As alterações pendentes e os conflitos deste aparelho serão descartados.', [
        { text: 'Cancelar', style: 'cancel' }, { text: 'Sair', style: 'destructive', onPress: leave },
      ]);
    } else void leave();
  };

  const resolveConflict = (conflict: Conflict, choice: 'apply' | 'copy' | 'discard') => {
    try { resolve(conflict, choice); }
    catch { Alert.alert('Não foi possível salvar a escolha', 'Tente novamente.'); }
  };

  return <>
    <View style={[ui.row, styles.topBar]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir menu lateral" onPress={() => setDrawerOpen(true)}
        style={[styles.topIcon, { backgroundColor: colors.paper, borderColor: colors.line }]}><AlignLeft size={21} color={colors.ink} strokeWidth={1.85} /></Pressable>
      <View style={styles.wordmark}>
        <ClarezaMark />
        <Text style={[styles.brand, { color: colors.ink }]}>Clareza</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Abrir conta" onPress={() => setPanel({ kind: 'account' })}>
        <Avatar photo={photo} email={user.email} size={45} />
      </Pressable>
    </View>
    <Animated.View testID="main-tab-surface" style={[styles.scroll, { transform: [{ translateX: position }] }]} {...swipe}>
    <ScrollView key={tab} testID="dashboard-scroll" showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={ui.page} keyboardShouldPersistTaps="handled">
      {(status === 'error' || status === 'offline' || pending > 0) && <Pressable style={styles.status} accessibilityRole="button" accessibilityHint="Tenta sincronizar agora" onPress={sync}>
        <View style={[styles.dot, { backgroundColor: status === 'offline' || status === 'error' ? colors.orange : colors.green }]} />
        <Text accessibilityLiveRegion="polite" style={ui.muted}>{syncLabel}{pending ? ` · ${pending} ${pending === 1 ? 'alteração pendente' : 'alterações pendentes'}` : ''}</Text>
      </Pressable>}
      {state.conflicts.length > 0 && <Button label={`Revisar alterações em conflito (${state.conflicts.length})`} tone="secondary" onPress={() => setPanel({ kind: 'conflicts' })} />}
      {!state.loaded && <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Carregando seus dados</Text>
        {status === 'error' || status === 'offline'
          ? <><Text style={ui.muted}>Conecte-se à internet para baixar o histórico neste aparelho.</Text><Button label="Tentar de novo" onPress={sync} /></>
          : <ActivityIndicator color={colors.green} />}
      </View>}
      {state.loaded && tab === 'overview' && <Overview expenses={expenses} categories={categories} methods={methods} today={today} period={period} offset={offset}
        onPeriod={value => { setPeriod(value); setOffset(0); }} onOffset={setOffset} onAdd={methodId => setPanel({ kind: 'expense', methodId })}
        onEdit={editExpense} onHistory={card => openSpending('', card)} onCategory={openSpending} onCalculator={() => navigate('calculator')} />}
      {state.loaded && tab === 'expenses' && <Expenses
        items={expenses.filter(item => (!periodFilter || (item.value.date >= range.start && item.value.date <= range.end))
          && (!cardFilter || cardFilter.ids.includes(item.value.paymentId ?? '')))}
        categories={categories} methods={methods} categoryId={categoryId} showingPeriod={periodFilter ? `${dateLabel(range.start)} a ${dateLabel(range.end)}` : undefined}
        cardLabel={cardFilter?.label} onClearCard={() => setCardFilter(undefined)}
        onFilter={setCategoryId} onClearPeriod={() => setPeriodFilter(false)} onAdd={add}
        onEdit={item => setPanel({ kind: 'expense', item, base: version('expense', item.id) })} onCategories={() => setPanel({ kind: 'categories' })} />}
      {state.loaded && tab === 'calendar' && <CalendarScreen today={today} selected={day ?? today} onSelect={setDay} items={expenses} categories={categories} methods={methods}
        onEdit={editExpense} onAdd={date => setPanel({ kind: 'expense', date })} />}
      {state.loaded && tab === 'wallet' && <WalletScreen methods={methods} expenses={expenses} onAdd={() => setPanel({ kind: 'method' })}
        onOpen={id => setPanel({ kind: 'method-details', id })} />}
      {state.loaded && tab === 'goals' && <Goals goals={goals} movements={movements} onAdd={() => setPanel({ kind: 'goal' })}
        onEdit={item => setPanel({ kind: 'goal', item, base: version('goal', item.id) })} onMovement={goalId => setPanel({ kind: 'movement', goalId })}
        onEditMovement={item => setPanel({ kind: 'movement', goalId: item.value.goalId, item, base: version('movement', item.id) })} />}
      {state.loaded && (tab === 'loans' || tab === 'installments') && <DebtScreen kind={tab === 'loans' ? 'loan' : 'purchase'} items={debts} payments={debtPayments} today={today}
        onNew={() => setPanel({ kind: 'debt', debtKind: tab === 'loans' ? 'loan' : 'purchase' })}
        onOpen={id => setPanel({ kind: 'debt-details', id })} />}
      {state.loaded && tab === 'calculator' && <CalculatorScreen session={calculator} />}
    </ScrollView>
    </Animated.View>
    <View style={[styles.nav, { backgroundColor: colors.paper, borderColor: colors.line }]}>
      {dock.map(({ id, title, icon: Icon }, index) => {
        const selected = id === tab;
        const tint = selected ? colors.accent : colors.muted;
        return <Fragment key={id}>
          {index === 2 && <Pressable accessibilityRole="button" accessibilityLabel="Adicionar gasto" disabled={!state.loaded} onPress={add}
            style={[styles.fab, { backgroundColor: colors.accent }]}><Plus color={colors.onAccent} size={26} strokeWidth={2.2} /></Pressable>}
          <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => navigate(id)} style={[styles.tab, selected && { backgroundColor: colors.pale }]}>
            <Icon color={tint} size={20} strokeWidth={selected ? 2.1 : 1.65} />
            <Text numberOfLines={1} style={[styles.tabText, { color: tint }]}>{title}</Text>
          </Pressable>
        </Fragment>;
      })}
    </View>
    {drawerOpen && <Drawer email={user.email} photo={photo} active={tab} onNavigate={navigate} onClose={() => setDrawerOpen(false)}
      onSettings={() => { setDrawerOpen(false); setPanel({ kind: 'settings' }); }} />}
    {panel?.kind === 'expense' && <ExpenseForm item={panel.item} categories={categories} methods={methods} today={today} initialDate={panel.date} initialMethod={panel.methodId} onClose={close}
      onSave={value => { change({ kind: 'expense', id: panel.item?.id ?? randomUUID(), value }, panel.base); close(); }}
      onRemove={() => { if (panel.item) change({ kind: 'expense', id: panel.item.id, value: null }, panel.base); close(); }} />}
    {panel?.kind === 'goal' && <GoalForm item={panel.item} onClose={close}
      onSave={value => { change({ kind: 'goal', id: panel.item?.id ?? randomUUID(), value }, panel.base); close(); }} />}
    {panel?.kind === 'movement' && <MovementForm item={panel.item} today={today} goalId={panel.goalId} onClose={close}
      onSave={value => { change({ kind: 'movement', id: panel.item?.id ?? randomUUID(), value }, panel.base); close(); }}
      onRemove={() => { if (panel.item) change({ kind: 'movement', id: panel.item.id, value: null }, panel.base); close(); }} />}
    {panel?.kind === 'category' && <CategoryForm item={panel.item} onClose={() => setPanel({ kind: 'categories' })}
      onSave={value => { change({ kind: 'category', id: panel.item?.id ?? randomUUID(), value }, panel.base); setPanel({ kind: 'categories' }); }} />}
    {panel?.kind === 'categories' && <Sheet title="Categorias" onClose={close}>
      <Button label="Nova categoria" onPress={() => setPanel({ kind: 'category' })} />
      {categories.map(item => <View key={item.id} style={[ui.card, ui.row]}>
        <CategoryIcon name={item.value.name} />
        <View style={styles.flex}>
          <Text style={ui.label}>{item.value.name}</Text>
          {item.value.archived && <Text style={ui.muted}>Arquivada</Text>}
        </View>
        <Button label="Editar" tone="secondary" onPress={() => setPanel({ kind: 'category', item, base: version('category', item.id) })} />
      </View>)}
    </Sheet>}
    {panel?.kind === 'method' && <MethodForm item={selectedMethod} onClose={close} onSave={value => {
      const id = selectedMethod?.id ?? randomUUID();
      change({ kind: 'payment', id, value });
      setPanel({ kind: 'method-details', id });
    }} />}
    {panel?.kind === 'method-details' && selectedMethod && <MethodDetails method={selectedMethod} expenses={expenses} categories={categories}
      onEdit={() => setPanel({ kind: 'method', id: selectedMethod.id })} onEditExpense={editExpense}
      onAdd={() => setPanel({ kind: 'expense', methodId: selectedMethod.id })} onClose={close} />}
    {panel?.kind === 'debt' && <DebtForm kind={panel.debtKind} debt={selectedDebt?.value} today={today} locked={Boolean(selectedDebtSummary?.paidCount)}
      onClose={panel.id ? () => setPanel({ kind: 'debt-details', id: panel.id! }) : close}
      onSave={value => {
        const id = panel.id ?? randomUUID();
        change({ kind: 'debt', id, value }, panel.base);
        setPanel({ kind: 'debt-details', id });
      }} />}
    {panel?.kind === 'debt-details' && selectedDebt && selectedDebtSummary && <DebtDetails debt={selectedDebt.value} summary={selectedDebtSummary} onClose={close}
      onEdit={() => setPanel({ kind: 'debt', id: selectedDebt.id, debtKind: selectedDebt.value.kind, base: debtVersion })}
      onMark={(installment, paid) => change({ kind: 'debtPayment', id: `${selectedDebt.id}:${installment}`,
        value: { debtId: selectedDebt.id, installment, paidOn: paid ? today : null, debtVersion } })} />}
    {panel?.kind === 'settings' && <Preferences mode={mode} onMode={onMode} onAccount={() => setPanel({ kind: 'account', fromSettings: true })}
      onPrivacy={() => setPanel({ kind: 'privacy' })} onReminders={() => setPanel({ kind: 'reminders' })} onSync={() => setPanel({ kind: 'sync-settings' })}
      onExport={() => setPanel({ kind: 'export-settings' })} onClose={close} />}
    {panel?.kind === 'privacy' && <Privacy onBack={() => setPanel({ kind: 'settings' })} />}
    {panel?.kind === 'reminders' && <ReminderSettings lead={reminders.lead} status={reminders.status} onConfigure={reminders.configure} onClose={settings} />}
    {panel?.kind === 'sync-settings' && <SyncSettings lastSyncedAt={state.lastSyncedAt} zone={profile?.value.zone ?? 'America/Sao_Paulo'} pending={pending}
      conflicts={state.conflicts.length} status={syncLabel} busy={status === 'syncing'} onSync={sync} onClose={settings} />}
    {panel?.kind === 'export-settings' && <ExportSettings expenses={expenses} categories={categories} methods={methods} today={today} onClose={settings} />}
    {panel?.kind === 'account' && <Sheet title="Conta" onClose={panel.fromSettings ? () => setPanel({ kind: 'settings' }) : close}>
      <View style={[ui.card, ui.row]}><Avatar photo={photo} email={user.email} size={68} /><View style={styles.flex}>
        {!!user.username && <Text style={ui.heading}>{user.username}</Text>}
        <Text style={ui.body}>{user.email}</Text><Text style={ui.muted}>{syncLabel}</Text>
      </View></View>
      <Button label={photoBusy ? 'Carregando foto…' : 'Escolher foto de perfil'} disabled={photoBusy} onPress={() => { void changePhoto(); }} />
      {photo && <Button label="Remover foto" tone="secondary" disabled={photoBusy} onPress={() => { void changePhoto(true); }} />}
      <Button label="Sincronizar agora" tone="secondary" onPress={sync} />
      <Button label="Sair da conta" tone="danger" onPress={exit} disabled={signingOut} />
    </Sheet>}
    {panel?.kind === 'conflicts' && <Sheet title="Alterações em conflito" onClose={close}>
      {state.conflicts.length === 0 && <Text style={ui.body}>Todas as alterações foram revisadas.</Text>}
      {state.conflicts.map(item => {
        const remote = state.records.find(row => row.id === item.local.id && row.kind === item.local.kind) ?? item.server;
        const deleted = remote !== null && remote.value === null;
        const changedDebt = item.local.kind === 'debtPayment' && item.local.value
          && version('debt', item.local.value.debtId) !== item.local.value.debtVersion;
        return <View key={item.local.opId} style={ui.card}>
          {item.reason && <Text style={ui.error}>{item.reason}</Text>}
          {changedDebt && <Text style={ui.muted}>Abra o cronograma atualizado antes de marcar a parcela novamente.</Text>}
          <Text style={ui.label}>Sua alteração</Text><Text style={ui.body}>{describeChange(item.local)}</Text>
          <Text style={ui.label}>Versão sincronizada</Text><Text style={ui.body}>{describeChange(remote)}</Text>
          <View style={ui.wrap}>
            {!deleted && !changedDebt && <Button label="Reaplicar minha alteração" onPress={() => resolveConflict(item, 'apply')} />}
            {deleted && item.local.value !== null && <Button label="Salvar como novo" onPress={() => resolveConflict(item, 'copy')} />}
            <Button label="Descartar minha alteração" tone="secondary" onPress={() => resolveConflict(item, 'discard')} />
          </View>
        </View>;
      })}
    </Sheet>}
  </>;
}

const styles = StyleSheet.create({
  brand: { fontSize: 23, letterSpacing: -1.05, fontWeight: '800' },
  flex: { flex: 1 },
  scroll: { flex: 1 },
  topBar: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 21, paddingVertical: 8 },
  topIcon: { width: 45, height: 45, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 28, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 6 },
  nav: { alignSelf: 'center', width: '93%', flexDirection: 'row', gap: 3, borderWidth: 1, borderRadius: 29, marginTop: 4, marginBottom: 9, padding: 6, maxWidth: 600 },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', minHeight: 53, borderRadius: 19, paddingHorizontal: 3, gap: 3 },
  tabText: { fontWeight: '700', fontSize: 10, textAlign: 'center' },
  fab: { width: 48, height: 48, borderRadius: 18, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 },
});
