import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNetlifyApiUrl,
  normalizeServerlessApiUrl,
  normalizeVercelApiUrl,
  parseJsonSafe,
} from './apiUrl';

test('normalizes Netlify function paths into /api/* routes', () => {
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api/auth/login'), '/api/auth/login');
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api/bootstrap'), '/api/bootstrap');
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api/api/orders'), '/api/orders');
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api'), '/api');
  assert.equal(normalizeNetlifyApiUrl('/api/orders/track?orderNumber=SE-104201'), '/api/orders/track?orderNumber=SE-104201');
});

test('normalizes Vercel rewrite paths into /api/* routes', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__path=health'), '/api/health');
  assert.equal(normalizeVercelApiUrl('/api/index.mjs?__path=health'), '/api/health');
  assert.equal(normalizeVercelApiUrl('/api/index.mjs?__path=bootstrap'), '/api/bootstrap');
  assert.equal(
    normalizeVercelApiUrl('/api/index?__path=orders/track&orderNumber=SE-104201'),
    '/api/orders/track?orderNumber=SE-104201'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/orders/track?__path=orders/track&orderNumber=SE-104201'),
    '/api/orders/track?orderNumber=SE-104201'
  );
  assert.equal(normalizeVercelApiUrl('/api/index'), '/api');
  assert.equal(normalizeVercelApiUrl('/api/index?__path='), '/api');
  assert.equal(normalizeVercelApiUrl('/api/supabase-status'), '/api/supabase-status');
  assert.equal(
    normalizeServerlessApiUrl('/.netlify/functions/api/supabase-status'),
    '/api/supabase-status'
  );
  assert.equal(
    normalizeServerlessApiUrl('/api/index?__path=menu&category=Burgers'),
    '/api/menu?category=Burgers'
  );
});

test('parseJsonSafe returns parsed JSON and gives clear error on HTML fallback', async () => {
  const okRes = new Response(JSON.stringify({ ok: true, count: 3 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const parsed = await parseJsonSafe<{ ok: boolean; count: number }>(okRes);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.count, 3);

  const htmlRes = new Response('<!doctype html><html><body>SPA</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(
    () => parseJsonSafe(htmlRes),
    /Backend API server is unreachable/
  );
});
