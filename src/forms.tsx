import { Text } from './typeface';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { ArrowLeftRight, Banknote, Barcode, CreditCard, ScanLine, Wallet } from 'lucide-react-native';
import { commonPaymentId, dateLabel, expensePaymentType, expensePaymentTypes, parseAmount, validDate } from './domain';
import type { Category, Expense, ExpensePaymentType, Goal, Movement, PaymentMethod } from './domain';
import { Button, Chip, Field, Sheet, useTheme } from './ui';
import { CategoryIcon } from './categoryVisuals';

type Item<T> = { id: string; value: T };
const displayAmount = (amount: number) => (amount / 100).toFixed(2).replace('.', ',');
const paymentIcons = { pix: ScanLine, transfer: ArrowLeftRight, cash: Banknote, boleto: Barcode, digitalWallet: Wallet, credit: CreditCard, debit: CreditCard };

function dateInput(input: string) {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(input) ? input.split('/').reverse().join('-') : input;
}

function confirmDelete(label: string, remove: () => void) {
  Alert.alert(`Excluir ${label}?`, 'A exclusão será sincronizada nos seus aparelhos.', [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Excluir', style: 'destructive', onPress: remove },
  ]);
}

function useSubmit() {
  const [error, setError] = useState('');
  return { error, setError, submit: (operation: () => void) => {
    try { operation(); } catch { setError('Não foi possível salvar neste aparelho. Tente novamente.'); }
  } };
}

export function ExpenseForm({ item, categories, methods, today, initialDate, initialMethod, onSave, onRemove, onClose }: {
  item?: Item<Expense>; categories: Item<Category>[]; methods: Item<PaymentMethod>[]; today: string; initialDate?: string; initialMethod?: string;
  onSave: (value: Expense) => void; onRemove: () => void; onClose: () => void;
}) {
  const { ui, colors } = useTheme();
  const choices = categories.filter(row => !row.value.archived || row.id === item?.value.categoryId);
  const [amount, setAmount] = useState(item ? displayAmount(item.value.amount) : '');
  const [date, setDate] = useState(dateLabel(item?.value.date ?? initialDate ?? today));
  const [categoryId, setCategory] = useState(item?.value.categoryId ?? '');
  const [note, setNote] = useState(item?.value.note ?? '');
  const [payment, setPayment] = useState(() => {
    const id = item ? item.value.paymentId ?? null : initialMethod ?? null;
    return { id, type: item?.value.paymentType ?? expensePaymentType(methods.find(method => method.id === id)?.value) };
  });
  const { error, setError, submit } = useSubmit();
  const save = () => {
    const cents = parseAmount(amount);
    const day = dateInput(date);
    if (!cents) return setError('Informe um valor válido, por exemplo 42,90.');
    if (!validDate(day) || day > today) return setError('Informe uma data válida até hoje.');
    if (!choices.some(choice => choice.id === categoryId)) return setError('Escolha uma categoria.');
    submit(() => onSave({ amount: cents, date: day, categoryId, note: note.trim(), paymentId: payment.id, paymentType: payment.type }));
  };
  return <Sheet title={item ? 'Editar gasto' : 'Novo gasto'} onClose={onClose}>
    <View style={[ui.card, { backgroundColor: colors.pale }]}>
      <Field label="Valor em reais" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" maxLength={18}
        style={[styles.amount, { color: colors.ink }]} />
    </View>
    <View style={ui.card}>
      <Text style={ui.label}>Categoria</Text>
      <View style={ui.wrap}>{choices.map(choice => <Chip key={choice.id} label={choice.value.name} active={categoryId === choice.id} onPress={() => setCategory(choice.id)}
        icon={() => <CategoryIcon name={choice.value.name} size={23} />} />)}</View>
      {choices.length === 0 && <Text style={ui.muted}>Crie ou reative uma categoria na aba Gastos.</Text>}
    </View>
    <View style={ui.card}>
      <Text style={ui.label}>Meio de pagamento</Text>
      <View testID="expense-payment-options" style={ui.wrap}>
        {(Object.keys(expensePaymentTypes) as ExpensePaymentType[]).map(type => {
          const Icon = paymentIcons[type];
          return <Chip key={type} label={expensePaymentTypes[type]} active={payment.type === type}
            icon={color => <Icon size={15} color={color} />} onPress={() => setPayment(current =>
              current.type === type ? { id: null, type: null } : { id: commonPaymentId(type, methods), type })} />;
        })}
      </View>
    </View>
    <View style={ui.card}>
      <Field label="Data" value={date} onChangeText={setDate} placeholder="DD/MM/AAAA" maxLength={10} />
      <Field label="Descrição (opcional)" value={note} onChangeText={setNote} maxLength={240} placeholder="Compras da semana" />
    </View>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar gasto" onPress={save} />
    {item && <Button label="Excluir gasto" tone="danger" onPress={() => confirmDelete('gasto', () => submit(onRemove))} />}
  </Sheet>;
}

export function CategoryForm({ item, onSave, onClose }: { item?: Item<Category>; onSave: (value: Category) => void; onClose: () => void }) {
  const { ui } = useTheme();
  const [name, setName] = useState(item?.value.name ?? '');
  const [archived, setArchived] = useState(item?.value.archived ?? false);
  const { error, setError, submit } = useSubmit();
  return <Sheet title={item ? 'Editar categoria' : 'Nova categoria'} onClose={onClose}>
    <Field label="Nome" value={name} onChangeText={setName} maxLength={40} placeholder="Educação" />
    {item && <View style={ui.wrap}>
      <Chip label="Ativa" active={!archived} onPress={() => setArchived(false)} />
      <Chip label="Arquivada" active={archived} onPress={() => setArchived(true)} />
    </View>}
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar categoria" onPress={() => {
      if (!name.trim()) return setError('Informe o nome da categoria.');
      submit(() => onSave({ name: name.trim(), archived }));
    }} />
  </Sheet>;
}

const styles = StyleSheet.create({
  amount: { fontSize: 34, letterSpacing: -1.5, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, fontVariant: ['tabular-nums'] },
});

export function GoalForm({ item, onSave, onClose }: { item?: Item<Goal>; onSave: (value: Goal) => void; onClose: () => void }) {
  const { ui } = useTheme();
  const [name, setName] = useState(item?.value.name ?? '');
  const [amount, setAmount] = useState(item ? displayAmount(item.value.target) : '');
  const [date, setDate] = useState(item?.value.deadline ? dateLabel(item.value.deadline) : '');
  const { error, setError, submit } = useSubmit();
  const save = () => {
    const target = parseAmount(amount);
    const deadline = date.trim() ? dateInput(date.trim()) : null;
    if (!name.trim() || !target) return setError('Informe um nome e um valor válido para a meta.');
    if (deadline !== null && !validDate(deadline)) return setError('Informe um prazo válido ou deixe o campo vazio.');
    submit(() => onSave({ name: name.trim(), target, deadline }));
  };
  return <Sheet title={item ? 'Editar meta' : 'Nova meta'} onClose={onClose}>
    <Field label="Nome da meta" value={name} onChangeText={setName} placeholder="Reserva de emergência" maxLength={60} />
    <Field label="Quanto quer juntar?" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" maxLength={18} />
    <Field label="Prazo (opcional)" value={date} onChangeText={setDate} placeholder="DD/MM/AAAA" maxLength={10} />
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar meta" onPress={save} />
  </Sheet>;
}

export function MovementForm({ item, goalId, today, onSave, onRemove, onClose }: {
  item?: Item<Movement>; goalId: string; today: string;
  onSave: (value: Movement) => void; onRemove: () => void; onClose: () => void;
}) {
  const { ui } = useTheme();
  const [direction, setDirection] = useState(item?.value.direction ?? 'deposit');
  const [amount, setAmount] = useState(item ? displayAmount(item.value.amount) : '');
  const [date, setDate] = useState(dateLabel(item?.value.date ?? today));
  const { error, setError, submit } = useSubmit();
  const save = () => {
    const cents = parseAmount(amount);
    const day = dateInput(date);
    if (!cents) return setError('Informe um valor válido.');
    if (!validDate(day) || day > today) return setError('Informe uma data válida até hoje.');
    submit(() => onSave({ goalId, direction, amount: cents, date: day }));
  };
  return <Sheet title={item ? 'Editar movimentação' : 'Nova movimentação'} onClose={onClose}>
    <View style={ui.wrap}>
      <Chip label="Aporte" active={direction === 'deposit'} onPress={() => setDirection('deposit')} />
      <Chip label="Retirada" active={direction === 'withdrawal'} onPress={() => setDirection('withdrawal')} />
    </View>
    <Field label="Valor em reais" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" maxLength={18} />
    <Field label="Data" value={date} onChangeText={setDate} placeholder="DD/MM/AAAA" maxLength={10} />
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    <Button label="Salvar movimentação" onPress={save} />
    {item && <Button label="Excluir movimentação" tone="danger" onPress={() => confirmDelete('movimentação', () => submit(onRemove))} />}
  </Sheet>;
}
