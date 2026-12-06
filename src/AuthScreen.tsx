import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail, RefreshCw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text as NativeText, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from './backend';
import { continueWithGoogle } from './googleAuth';
import { ClarezaMark } from './ClarezaMark';
import { Text, useTypeface } from './typeface';
import { Button, Field, useTheme } from './ui';

type Step = 'welcome' | 'signin' | 'signup' | 'email' | 'code';
export type DemoAccess = { enter: () => void; email: string; password: string; code: string };
const googleMark = require('../assets/auth/google-g.png');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Welcome({ onSignIn, onSignUp, demo }: { onSignIn: () => void; onSignUp: () => void; demo?: DemoAccess }) {
  const { colors, ui } = useTheme();
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[ui.page, styles.welcome]}>
    <LinearGradient colors={['#102E27', '#153A31', '#24634E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View pointerEvents="none" style={[styles.arc, styles.arcBack]} /><View pointerEvents="none" style={[styles.arc, styles.arcFront]} />
      <View pointerEvents="none" style={[styles.arc, styles.arcCorner]} />
      <View style={styles.logoTile}><ClarezaMark size={112} /></View>
      <Text style={styles.heroBrand}>Clareza</Text>
    </LinearGradient>
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={[ui.title, styles.welcomeTitle]}>Suas finanças em ordem.</Text>
      <Text style={[ui.body, { color: colors.muted }]}>Organize gastos, cartões e metas. Acesse seu histórico de qualquer aparelho com a sua conta.</Text>
    </View>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Entrar" onPress={onSignIn}
        style={[styles.start, { backgroundColor: colors.accent }]}>
        <Text style={[styles.startLabel, { color: colors.onAccent }]}>Entrar</Text><ArrowRight size={19} color={colors.onAccent} />
      </Pressable>
      <Button label="Criar conta" tone="secondary" onPress={onSignUp} />
      {demo && <Button label="Explorar demonstração" tone="secondary" onPress={demo.enter} />}
    </View>
  </ScrollView>;
}

function GoogleButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const loadedFont = useTypeface();
  return <Pressable accessibilityRole="button" accessibilityLabel="Continuar com o Google" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.google, (pressed || disabled) && styles.dim]}>
    <Image style={styles.googleMark} source={typeof googleMark === 'string' ? { uri: googleMark } : googleMark} />
    <NativeText style={[styles.googleText, { fontFamily: loadedFont ? 'GoogleSans' : undefined }]}>Continuar com o Google</NativeText>
  </Pressable>;
}

export function AuthScreen({ demo }: { demo?: DemoAccess }) {
  const { ui, colors } = useTheme();
  const [step, setStep] = useState<Step>('welcome');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState('');
  const [verification, setVerification] = useState<{ email: string; from: 'signup' | 'email' } | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const navigate = (next: Step) => {
    setStep(next);
    setPassword('');
    setVisible(false);
    setCode('');
    setError('');
    setNotice('');
  };

  const request = async (fallback: string, action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch { setError(fallback); }
    finally { pending.current = false; setBusy(false); }
  };

  const verify = () => {
    if (!verification || !/^\d{6}$/.test(code)) { setError('Digite os seis números do código.'); return; }
    void request('Código inválido ou vencido. Confira os números ou solicite outro.', async () => {
      const { error } = await supabase!.auth.verifyOtp({ email: verification.email, token: code, type: 'email' });
      if (error) throw error;
    });
  };

  const sendOtp = async (address: string) => {
    const { error } = await supabase!.auth.signInWithOtp({ email: address, options: { shouldCreateUser: false } });
    if (error && error.code !== 'otp_disabled' && error.code !== 'user_not_found') throw error;
  };

  const resend = () => {
    if (!verification) return;
    void request('Não foi possível reenviar. Aguarde um minuto e tente novamente.', async () => {
      if (verification.from === 'signup') {
        const { error } = await supabase!.auth.resend({ type: 'signup', email: verification.email });
        if (error) throw error;
      } else await sendOtp(verification.email);
      setCode('');
      setNotice('Se houver um novo código, ele chegará por e-mail.');
    });
  };

  const showCode = (address: string, from: 'signup' | 'email') => {
    setVerification({ email: address, from });
    navigate('code');
  };

  const submit = () => {
    const address = email.trim().toLowerCase();
    if (!emailPattern.test(address)) { setError('Digite um endereço de e-mail válido.'); return; }
    if (step === 'email') {
      void request('Não foi possível solicitar o código. Aguarde um minuto e tente novamente.', async () => {
        await sendOtp(address);
        showCode(address, 'email');
      });
      return;
    }
    if (step === 'signup') {
      const name = username.trim();
      if (name.length < 2) { setError('Digite um nome de usuário com pelo menos 2 caracteres.'); return; }
      if (password.length < 8) { setError('Use pelo menos 8 caracteres na senha.'); return; }
      void request('Não foi possível criar a conta. Confira os dados e tente novamente.', async () => {
        const { data, error } = await supabase!.auth.signUp({ email: address, password, options: { data: { username: name } } });
        if (error) throw error;
        if (!data.session) showCode(address, 'signup');
      });
      return;
    }
    if (!password) { setError('Digite sua senha ou entre por código.'); return; }
    void request('Não foi possível entrar. Confira o e-mail e a senha ou entre por código.', async () => {
      const { error } = await supabase!.auth.signInWithPassword({ email: address, password });
      if (error?.code === 'email_not_confirmed') { showCode(address, 'signup'); return; }
      if (error) throw error;
    });
  };

  const google = () => {
    if (demo) {
      setError('');
      setNotice('O Google está disponível na versão conectada. Use a conta de demonstração para explorar a prévia.');
      return;
    }
    void request('Não foi possível entrar com o Google. Tente de novo ou use seu e-mail.', continueWithGoogle);
  };

  if (step === 'welcome') return <Welcome onSignIn={() => navigate('signin')} onSignUp={() => navigate('signup')} demo={demo} />;
  const form = step === 'signup' || step === 'signin';
  const title = { signin: 'Entrar', signup: 'Criar conta', email: 'Entrar por código', code: 'Confira seu e-mail' }[step];
  const subtitle = {
    signin: 'Acesse seus gastos e metas sincronizados.',
    signup: 'Crie seu perfil para acessar o histórico em outros aparelhos.',
    email: 'Peça um código temporário para o e-mail da sua conta.',
    code: `Se houver um código de acesso, ele será enviado para ${verification?.email ?? ''}.`,
  }[step];
  const VisibilityIcon = visible ? EyeOff : Eye;

  return <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.page, styles.formScreen]}>
    <View style={ui.row}>
      <Pressable accessibilityRole="button" accessibilityLabel="Voltar" disabled={busy} onPress={() =>
        navigate(step === 'code' ? verification?.from ?? 'signin' : step === 'email' ? 'signin' : 'welcome')}
        style={[styles.iconButton, { backgroundColor: colors.paper, borderColor: colors.line }]}>
        <ArrowLeft size={20} color={colors.accent} />
      </Pressable>
      <View style={styles.wordmark}><ClarezaMark size={33} /><Text style={[styles.brand, { color: colors.ink }]}>Clareza</Text></View>
    </View>
    <View style={styles.formIntro}>
      <Text accessibilityRole="header" style={ui.title}>{title}</Text>
      <Text style={[ui.body, { color: colors.muted }]}>{subtitle}</Text>
    </View>
    <View style={[ui.card, styles.formCard]}>
      {step === 'signup' && <Field label="Nome de usuário" value={username} onChangeText={setUsername} maxLength={40}
        autoComplete="nickname" placeholder="Como quer aparecer?" editable={!busy} />}
      {step === 'code' ? <Field label="Código de seis dígitos" value={code} onChangeText={value => setCode(value.replace(/\D/g, ''))}
        keyboardType="number-pad" autoComplete="one-time-code" placeholder="000000" maxLength={6} editable={!busy}
        returnKeyType="done" onSubmitEditing={verify} />
        : <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email"
          autoCapitalize="none" autoCorrect={false} maxLength={254} placeholder="voce@exemplo.com" editable={!busy}
          returnKeyType={step === 'email' ? 'go' : undefined} onSubmitEditing={step === 'email' ? submit : undefined} />}
      {form && <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none"
        autoCorrect={false} autoComplete={step === 'signup' ? 'new-password' : 'current-password'} maxLength={128} editable={!busy}
        placeholder={step === 'signup' ? 'Pelo menos 8 caracteres' : 'Sua senha'} returnKeyType="go" onSubmitEditing={submit} accessory={
          <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar senha' : 'Mostrar senha'} disabled={busy}
            onPress={() => setVisible(!visible)} style={styles.passwordToggle}><VisibilityIcon color={colors.muted} size={19} /></Pressable>
        } />}
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.muted}>{notice}</Text>}
      {demo && step === 'code' && <Text style={ui.muted}>Código da demonstração: {demo.code}</Text>}
      <Button label={busy ? 'Aguarde…' : step === 'email' ? 'Enviar código' : step === 'code' ? 'Confirmar e entrar' : title}
        onPress={step === 'code' ? verify : submit} disabled={busy} />
      {step === 'signin' && <Pressable accessibilityRole="button" onPress={() => navigate('email')} disabled={busy} style={styles.link}>
        <Mail size={16} color={colors.accent} /><Text style={[ui.label, { color: colors.accent }]}>Entrar com código por e-mail</Text>
      </Pressable>}
      {step === 'code' && <Pressable accessibilityRole="button" onPress={resend} disabled={busy} style={styles.link}>
        <RefreshCw size={15} color={colors.accent} /><Text style={[ui.label, { color: colors.accent }]}>Reenviar código</Text>
      </Pressable>}
    </View>
    {form && <>
      <View style={styles.separator}><View style={[styles.line, { backgroundColor: colors.line }]} /><Text style={ui.muted}>ou</Text>
        <View style={[styles.line, { backgroundColor: colors.line }]} /></View>
      <GoogleButton onPress={google} disabled={busy} />
      <View style={styles.switch}><Text style={ui.muted}>{step === 'signin' ? 'Primeira vez aqui?' : 'Já tem conta?'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={step === 'signin' ? 'Criar conta' : 'Entrar'} disabled={busy}
          onPress={() => navigate(step === 'signin' ? 'signup' : 'signin')} style={styles.link}>
          <Text style={[ui.label, { color: colors.accent }]}>{step === 'signin' ? 'Criar conta' : 'Entrar'}</Text>
        </Pressable>
      </View>
    </>}
    {demo && step === 'signin' && <View style={[ui.card, styles.demo, { backgroundColor: colors.pale }]}>
      <Text style={ui.label}>Conta de demonstração</Text>
      <Text style={ui.muted}>{demo.email} · senha {demo.password}</Text>
    </View>}
    {demo && step === 'signup' && <Text style={ui.muted}>Use dados fictícios. A conta de teste fica disponível nesta sessão da prévia.</Text>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  welcome: { flexGrow: 1, justifyContent: 'center', gap: 22, paddingTop: 12, paddingBottom: 24 },
  hero: { minHeight: 275, borderRadius: 32, padding: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 10 },
  arc: { position: 'absolute', borderWidth: 1, borderColor: '#C4E08848', width: 320, height: 430, borderRadius: 130, transform: [{ rotate: '42deg' }] },
  arcBack: { backgroundColor: '#89BC7526', right: -246, top: -179 },
  arcFront: { right: -220, top: -181 },
  arcCorner: { left: -242, bottom: -280, backgroundColor: '#BFEEDB18' },
  logoTile: { borderColor: '#BFEEDB55', borderWidth: 1, borderRadius: 35, padding: 2, transform: [{ rotate: '-7deg' }] },
  heroBrand: { color: '#F3FFF5', fontSize: 43, fontWeight: '800', letterSpacing: -2 },
  intro: { gap: 8, paddingHorizontal: 3 },
  welcomeTitle: { fontSize: 42, lineHeight: 46, letterSpacing: -2, maxWidth: 315 },
  actions: { gap: 8 },
  start: { minHeight: 54, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  startLabel: { fontSize: 16, fontWeight: '800' },
  formScreen: { flexGrow: 1, paddingTop: 16, gap: 15 },
  formIntro: { paddingTop: 5, gap: 4 },
  formCard: { gap: 13 },
  iconButton: { width: 46, height: 46, borderRadius: 16, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brand: { fontSize: 22, fontWeight: '800', letterSpacing: -0.9 },
  passwordToggle: { width: 47, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  google: { minHeight: 46, borderRadius: 20, borderWidth: 1, borderColor: '#747775', backgroundColor: '#FFFFFF',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, gap: 10 },
  googleText: { color: '#1F1F1F', fontSize: 14, lineHeight: 20 },
  googleMark: { width: 20, height: 20 },
  dim: { opacity: 0.6 },
  switch: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center', justifyContent: 'center' },
  demo: { gap: 3 },
});
