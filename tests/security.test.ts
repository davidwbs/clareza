import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areAllowedImageDimensions, hasImageHeader, isAllowedImage, isProfilePhoto } from '../src/imagePolicy.ts';
import { httpsOrigin, makeApiFetch } from '../src/transport.ts';
import { expensesCsv } from '../src/settingsData.ts';

test('API configuration accepts an HTTPS origin and rejects paths and credentials', () => {
  assert.equal(httpsOrigin('https://sample.supabase.co/'), 'https://sample.supabase.co');
  assert.equal(httpsOrigin('http://sample.supabase.co'), null);
  assert.equal(httpsOrigin('https://example.invalid/path'), null);
  assert.equal(httpsOrigin('https://sample.supabase.co?query=1'), null);
  assert.equal(httpsOrigin('https://test-user@sample.supabase.co'), null);
});

test('API transport limits requests to the configured origin and disables redirects', async () => {
  const origin = 'https://sample.supabase.co';
  const calls: RequestInit[] = [];
  const request = makeApiFetch(origin, async (_input, init) => {
    if (init) calls.push(init);
    return new Response('ok');
  });
  await assert.rejects(request('https://other.example.invalid/rest/v1'), /Origem/);
  assert.equal(calls.length, 0);
  const controller = new AbortController();
  assert.equal(await (await request(origin + '/rest/v1', { signal: controller.signal })).text(), 'ok');
  assert.equal(calls[0]?.redirect, 'error');
  controller.abort();
  assert.equal(calls[0]?.signal?.aborted, true);
});

test('API transport aborts stalled requests', async () => {
  const origin = 'https://sample.supabase.co';
  const request = makeApiFetch(origin, (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
  }), 5);
  // Node's timeout signal does not itself keep the test process running.
  const keepAlive = setTimeout(() => {}, 250);
  try { await assert.rejects(request(origin), { name: 'TimeoutError' }); }
  finally { clearTimeout(keepAlive); }
});

test('profile images are limited by type, bytes and dimensions and stored as JPEG data', () => {
  assert.equal(isAllowedImage('image/jpeg', 'foto.jpg', 100), true);
  assert.equal(isAllowedImage(undefined, 'foto.HEIC', 100), true);
  assert.equal(isAllowedImage('image/svg+xml', 'foto.svg', 100), false);
  assert.equal(isAllowedImage('image/jpeg', 'foto.jpg', 21 * 1024 * 1024), false);
  assert.equal(hasImageHeader(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(hasImageHeader(new TextEncoder().encode('Arquivo de texto comum')), false);
  assert.equal(areAllowedImageDimensions(1200, 900), true);
  assert.equal(areAllowedImageDimensions(100_000, 100_000), false);
  assert.equal(isProfilePhoto('data:image/jpeg;base64,/9j/2Q=='), true);
  assert.equal(isProfilePhoto('https://example.invalid/foto.jpg'), false);
});

test('CSV protects formula prefixes that normalize from full-width input', () => {
  const csv = expensesCsv([{ date: '2026-05-01', categoryId: 'one', amount: 525, note: '＝2+2' }], new Map(), new Map());
  assert.match(csv, /"'＝2\+2"/);
});
