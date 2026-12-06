import { CarFront, CircleEllipsis, GraduationCap, HeartPulse, House, Plane, ShoppingBag, Ticket, Utensils } from 'lucide-react-native';
import { View } from 'react-native';
import { useTheme } from './ui';

export function searchKey(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const appearances = [
  { terms: /alimenta|comida|restaurante|mercado/, Icon: Utensils, light: '#975326', dark: '#FFC799', background: '#FAE9D7' },
  { terms: /moradia|casa|aluguel/, Icon: House, light: '#23644F', dark: '#A4E6C4', background: '#DAEDE1' },
  { terms: /transporte|mobilidade|veiculo|combustivel/, Icon: CarFront, light: '#315C8B', dark: '#A7D3FF', background: '#E0EBF8' },
  { terms: /saude|farmac|medic/, Icon: HeartPulse, light: '#A14166', dark: '#FFC1DA', background: '#F9E6ED' },
  { terms: /lazer|entretenimento|assinatura/, Icon: Ticket, light: '#704998', dark: '#E4C5FF', background: '#EEE5F8' },
  { terms: /educa|estudo|curso/, Icon: GraduationCap, light: '#426251', dark: '#B2E2C6', background: '#E5EFE0' },
  { terms: /viage|turismo/, Icon: Plane, light: '#34677A', dark: '#ABDAEA', background: '#E0F0F3' },
  { terms: /compra|roupa/, Icon: ShoppingBag, light: '#8C5245', dark: '#F9C4B8', background: '#F6E5DF' },
];

export function CategoryIcon({ name, size = 40 }: { name: string; size?: number }) {
  const { colors, dark } = useTheme();
  const appearance = appearances.find(item => item.terms.test(searchKey(name)));
  const Icon = appearance?.Icon ?? CircleEllipsis;
  const tint = (dark ? appearance?.dark : appearance?.light) ?? colors.accent;
  const backgroundColor = dark ? `${tint}23` : appearance?.background ?? colors.pale;
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size * 0.36, alignItems: 'center', justifyContent: 'center', backgroundColor }}>
    <Icon size={Math.round(size * 0.48)} color={tint} strokeWidth={1.85} />
  </View>;
}

