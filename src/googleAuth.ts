import * as WebBrowser from 'expo-web-browser';
import { supabase } from './backend';

const callback = 'app.clareza.gastos://auth/callback';

export async function continueWithGoogle() {
  if (typeof TextEncoder === 'undefined' || typeof btoa !== 'function') throw new Error('PKCE unavailable');
  const { data, error } = await supabase!.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callback, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) throw error ?? new Error('Missing sign-in URL');
  const result = await WebBrowser.openAuthSessionAsync(data.url, callback);
  if (result.type === 'cancel' || result.type === 'dismiss') return;
  if (result.type !== 'success') throw new Error('Google sign-in did not complete');
  const url = new URL(result.url);
  if (`${url.protocol}//${url.host}${url.pathname}` !== callback || url.username || url.password || url.hash) {
    throw new Error('Unexpected sign-in callback');
  }
  const [code, ...duplicates] = url.searchParams.getAll('code');
  if (!code || duplicates.length || url.searchParams.has('error')) throw new Error('Invalid authorization code');
  const { error: exchangeError } = await supabase!.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}
