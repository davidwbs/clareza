export function httpsOrigin(input: string | undefined) {
  if (!input || /[\s\\]/.test(input)) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    return url.origin;
  } catch { return null; }
}

export function makeApiFetch(origin: string, transport = fetch, timeout = 20_000): typeof fetch {
  return (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input.toString() : input.url);
    if (url.origin !== origin || url.username || url.password) return Promise.reject(new Error('Origem da API inválida'));
    const signal = init?.signal ?? (typeof input !== 'string' && !(input instanceof URL) ? input.signal : undefined);
    const deadline = AbortSignal.timeout(timeout);
    return transport(input, { ...init, redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
  };
}
