import NetInfo from '@react-native-community/netinfo';
import type { Session, User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AuthScreen } from './src/AuthScreen';
import type { DemoAccess } from './src/AuthScreen';
import { ClarezaMark } from './src/ClarezaMark';
import { Dashboard } from './src/Dashboard';
import { offlineUser, preparePrivateStorage, readTheme, storeOfflineUser, supabase, writeTheme } from './src/backend';
import type { Identity } from './src/backend';
import { clearExpiredExports } from './src/deviceFeatures';
import { Text, TypefaceProvider } from './src/typeface';
import { Button, ThemeProvider, useTheme } from './src/ui';
import type { ThemeMode } from './src/ui';

function identityFor(user: User): Identity {
  const name = user.user_metadata?.username ?? user.user_metadata?.full_name;
  return { id: user.id, email: user.email, username: typeof name === 'string' ? name.trim().slice(0, 40) : undefined };
}

export default function App({ demo }: { demo?: DemoAccess } = {}) {
  const [mode, setMode] = useState<ThemeMode>('light');
  useEffect(() => {
    void readTheme().then(saved => { if (saved) setMode(saved); }).catch(() => {});
  }, []);
  const changeMode = (next: ThemeMode) => {
    setMode(next);
    void writeTheme(next).catch(() => {});
  };
  return <TypefaceProvider><ThemeProvider mode={mode}><AppContent mode={mode} onMode={changeMode} demo={demo} /></ThemeProvider></TypefaceProvider>;
}

function AppContent({ mode, onMode, demo }: { mode: ThemeMode; onMode: (mode: ThemeMode) => void; demo?: DemoAccess }) {
  const { colors, ui } = useTheme();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [cachedUser, setCachedUser] = useState<Identity | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let mounted = true;
    try { clearExpiredExports(); } catch { /* Export cleanup is retried on the next launch. */ }
    void offlineUser().then(value => {
      if (mounted) setCachedUser(current => current === undefined ? value : current);
    }).catch(() => { if (mounted) setCachedUser(current => current ?? null); });
    const network = NetInfo.addEventListener(state => setOffline(state.isConnected === false || state.isInternetReachable === false));
    const { data: auth } = client.auth.onAuthStateChange((event, value) => {
      setSession(value);
      if (event === 'SIGNED_OUT') {
        setCachedUser(null);
        void storeOfflineUser(null).catch(() => {});
      }
      if (value && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        const identity = identityFor(value.user);
        setCachedUser(identity);
        void storeOfflineUser(identity).catch(() => {});
      }
    });
    const refresh = (value: string) => {
      if (value === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    };
    refresh(AppState.currentState);
    const listener = AppState.addEventListener('change', refresh);
    return () => {
      mounted = false;
      auth.subscription.unsubscribe();
      listener.remove();
      network();
      void client.auth.stopAutoRefresh();
    };
  }, []);

  const visibleUser = session?.user ? identityFor(session.user) : offline ? cachedUser : null;

  return <SafeAreaProvider>
    <SafeAreaView style={ui.fill}>
      <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />
      {!supabase ? <View style={[ui.page, styles.login]}>
        <View style={styles.wordmark}><ClarezaMark /><Text style={[styles.brand, { color: colors.ink }]}>Clareza</Text></View>
        <Text style={ui.title}>Configuração necessária</Text>
        <Text style={ui.body}>Preencha a URL e a chave publicável do Supabase e reinicie o aplicativo.</Text>
      </View> : visibleUser ? <PrivateDashboard key={visibleUser.id} user={visibleUser} mode={mode} onMode={onMode} onSignedOut={() => setCachedUser(null)} />
        : session === undefined || (offline && cachedUser === undefined) ? <ActivityIndicator style={styles.loader} color={colors.green} /> : <AuthScreen demo={demo} />}
    </SafeAreaView>
  </SafeAreaProvider>;
}

function PrivateDashboard(props: Parameters<typeof Dashboard>[0]) {
  const { ui, colors } = useTheme();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    try { preparePrivateStorage(); setStatus('ready'); }
    catch { setStatus('error'); }
  }, [attempt]);
  if (status === 'ready') return <Dashboard {...props} />;
  if (status === 'loading') return <ActivityIndicator style={styles.loader} color={colors.green} />;
  return <View style={[ui.page, styles.login]}>
    <Text accessibilityRole="header" style={ui.heading}>Armazenamento protegido indisponível</Text>
    <Text style={ui.body}>Abra o Clareza em uma versão instalada com suporte a SQLCipher. Seus dados locais serão preservados para uma nova tentativa.</Text>
    <Button label="Tentar novamente" onPress={() => { setStatus('loading'); setAttempt(value => value + 1); }} />
  </View>;
}

const styles = StyleSheet.create({
  login: { paddingTop: 55 },
  loader: { flex: 1 },
  brand: { fontSize: 23, letterSpacing: -1.05, fontWeight: '800' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
