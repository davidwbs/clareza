import { useState } from 'react';
import { View } from 'react-native';
import { Text } from './typeface';
import { dateLabel, reportRanges, validDate } from './domain';
import type { Category, Expense, PaymentMethod } from './domain';
import { remindersAreSimulated, saveCsvFile } from './deviceFeatures';
import { expensesCsv } from './settingsData';
import type { ReminderLead } from './settingsData';
import type { ReminderStatus } from './useReminders';
import { Button, Chip, Field, Sheet, useTheme } from './ui';

const choices: { label: string; lead: ReminderLead | null }[] = [
  { label: 'Desativado', lead: null }, { label: 'No dia', lead: 0 },
  { label: '1 dia antes', lead: 1 }, { label: '3 dias antes', lead: 3 },
];

export function ReminderSettings({ lead, status, onConfigure, onClose }: {
  lead: ReminderLead | null | undefined; status: ReminderStatus;
  onConfigure: (lead: ReminderLead | null) => Promise<boolean>; onClose: () => void;
}) {
  const { ui } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const configure = async (next: ReminderLead | null) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await onConfigure(next); }
    catch { setError('Não foi possível salvar os lembretes. Tente novamente.'); }
    finally { setBusy(false); }
  };
  return <Sheet title="Lembretes de vencimento" onClose={onClose}>
    <View style={ui.card}>
      <Text style={ui.body}>Escolha quando avisar sobre parcelas em aberto. Os avisos são programados para cerca de 9h no horário deste aparelho.</Text>
      {lead === undefined ? <Text style={ui.muted}>Carregando…</Text> : <View style={ui.wrap}>
        {choices.map(item => <Chip key={item.label} label={item.label} active={item.lead === lead}
          onPress={() => { void configure(item.lead); }} />)}
      </View>}
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {status === 'blocked' && <Text accessibilityLiveRegion="polite" style={ui.error}>Permita as notificações do Clareza nos ajustes do aparelho e escolha o prazo novamente.</Text>}
      {status === 'error' && <Text accessibilityLiveRegion="polite" style={ui.error}>Não foi possível atualizar os avisos. Escolha o prazo novamente para tentar de novo.</Text>}
      {status === 'scheduled' && <Text accessibilityLiveRegion="polite" style={ui.muted}>Lembretes ativos neste aparelho.</Text>}
      {remindersAreSimulated && <Text style={ui.muted}>Nesta prévia, os lembretes são simulados.</Text>}
    </View>
  </Sheet>;
}

export function SyncSettings({ lastSyncedAt, zone, pending, conflicts, status, busy, onSync, onClose }: {
  lastSyncedAt?: string; zone: string; pending: number; conflicts: number; status: string;
  busy: boolean; onSync: () => void; onClose: () => void;
}) {
  const { ui } = useTheme();
  const lastSync = lastSyncedAt ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: zone })
    .format(new Date(lastSyncedAt)) : 'Aguardando a primeira sincronização';
  return <Sheet title="Dados e sincronização" onClose={onClose}>
    <View style={ui.card}>
      <Text accessibilityLiveRegion="polite" style={ui.heading}>{status}</Text>
      <View style={ui.divider}><Text style={ui.muted}>Última sincronização</Text><Text style={ui.body}>{lastSync}</Text></View>
      <View style={[ui.row, ui.divider]}><Text style={ui.muted}>Alterações aguardando envio</Text><Text style={ui.label}>{pending}</Text></View>
      {conflicts > 0 && <View style={[ui.row, ui.divider]}><Text style={ui.muted}>Alterações para revisar</Text><Text style={ui.label}>{conflicts}</Text></View>}
    </View>
    <Button label={busy ? 'Sincronizando…' : 'Sincronizar agora'} disabled={busy} onPress={onSync} />
  </Sheet>;
}

type ExportRange = 'month' | 'custom' | 'all';
const toDateKey = (input: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(input) ? input.split('/').reverse().join('-') : input;

export function ExportSettings({ expenses, categories, methods, today, onClose }: {
  expenses: readonly { value: Expense }[]; categories: readonly { id: string; value: Category }[];
  methods: readonly { id: string; value: PaymentMethod }[]; today: string; onClose: () => void;
}) {
  const { ui } = useTheme();
  const month = reportRanges('mes', 0, today).current;
  const [range, setRange] = useState<ExportRange>('month');
  const [from, setFrom] = useState(dateLabel(month.start));
  const [to, setTo] = useState(dateLabel(today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = range === 'custom' ? toDateKey(from.trim()) : month.start;
  const end = range === 'custom' ? toDateKey(to.trim()) : month.end;
  const valid = validDate(start) && validDate(end) && start <= end;
  const records = expenses.map(item => item.value).filter(item => range === 'all' || (valid && item.date >= start && item.date <= end));
  const exportFile = async () => {
    setBusy(true);
    setError('');
    try {
      const filename = range === 'all' ? 'clareza-gastos-todos.csv' : `clareza-gastos-${start}-${end}.csv`;
      const csv = expensesCsv(records, new Map(categories.map(item => [item.id, item.value.name])), new Map(methods.map(item => [item.id, item.value.name])));
      await saveCsvFile(filename, csv);
    } catch { setError('Não foi possível gerar o arquivo. Tente novamente.'); }
    finally { setBusy(false); }
  };
  return <Sheet title="Exportar gastos" onClose={onClose}>
    <View style={ui.card}>
      <Text style={ui.label}>Período</Text>
      <View style={ui.wrap}>
        <Chip label="Mês atual" active={range === 'month'} onPress={() => setRange('month')} />
        <Chip label="Personalizado" active={range === 'custom'} onPress={() => setRange('custom')} />
        <Chip label="Todo o histórico" active={range === 'all'} onPress={() => setRange('all')} />
      </View>
      {range === 'custom' && <>
        <Field label="De" value={from} onChangeText={setFrom} placeholder="DD/MM/AAAA" maxLength={10} />
        <Field label="Até" value={to} onChangeText={setTo} placeholder="DD/MM/AAAA" maxLength={10} />
      </>}
      {range === 'custom' && !valid ? <Text style={ui.error}>Informe datas válidas em ordem.</Text> : <Text style={ui.muted}>
        {records.length === 1 ? '1 lançamento no período' : `${records.length} lançamentos no período`}
      </Text>}
    </View>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label={busy ? 'Gerando arquivo…' : 'Exportar CSV'} disabled={busy || !records.length} onPress={() => { void exportFile(); }} />
  </Sheet>;
}
