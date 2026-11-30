import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTableQrUrl,
  DEFAULT_PUBLIC_APP_ORIGIN,
  isNonPublicAppOrigin,
  isVercelProtectedPreviewOrigin,
  normalizeQrBaseUrl,
  resolveDefaultQrBaseUrl,
  resolvePublicAppOrigin,
} from './qrUrl';

test('normalizeQrBaseUrl cleans paths and ensures valid origin', () => {
  assert.equal(
    normalizeQrBaseUrl('https://thesun-resturant.vercel.app/admin/', 'http://localhost:3000'),
    'https://thesun-resturant.vercel.app'
  );
  assert.equal(
    normalizeQrBaseUrl('thesun-resturant.vercel.app', 'http://localhost:3000'),
    'https://thesun-resturant.vercel.app'
  );
  assert.equal(normalizeQrBaseUrl('   ', 'http://localhost:3000'), 'http://localhost:3000');
});

test('buildTableQrUrl formats table query cleanly', () => {
  assert.equal(
    buildTableQrUrl('https://thesun-resturant.vercel.app', 't01'),
    'https://thesun-resturant.vercel.app/?table=T01'
  );
});

test('isVercelProtectedPreviewOrigin and isNonPublicAppOrigin detect non-public URLs', () => {
  assert.equal(
    isVercelProtectedPreviewOrigin('https://resturant-kktqpmq3h-sun66.vercel.app'),
    true
  );
  assert.equal(
    isNonPublicAppOrigin('https://ais-dev-example.us-west2.run.app'),
    true
  );
  assert.equal(isNonPublicAppOrigin('http://localhost:3000'), true);
  assert.equal(isVercelProtectedPreviewOrigin('https://thesun-resturant.vercel.app'), false);
  assert.equal(isNonPublicAppOrigin('https://thesun-resturant.vercel.app'), false);
});

test('resolvePublicAppOrigin prefers PUBLIC_APP_URL or VERCEL_PROJECT_PRODUCTION_URL and falls back to live site', () => {
  assert.equal(
    resolvePublicAppOrigin({ VERCEL_PROJECT_PRODUCTION_URL: 'thesun-resturant.vercel.app' }),
    'https://thesun-resturant.vercel.app'
  );
  assert.equal(
    resolvePublicAppOrigin({ PUBLIC_APP_URL: 'https://menu.example.com/path' }),
    'https://menu.example.com'
  );
  assert.equal(resolvePublicAppOrigin({ URL: 'http://localhost:3000' }), DEFAULT_PUBLIC_APP_ORIGIN);
});

test('resolveDefaultQrBaseUrl avoids Vercel preview, localhost, and old aliases in favor of thesun-resturant.vercel.app', () => {
  assert.equal(
    resolveDefaultQrBaseUrl({
      currentOrigin: 'https://resturant-kktqpmq3h-sun66.vercel.app',
      serverPublicOrigin: 'https://thesun-resturant.vercel.app',
      savedOrigin: null,
    }),
    'https://thesun-resturant.vercel.app'
  );

  assert.equal(
    resolveDefaultQrBaseUrl({
      currentOrigin: 'http://localhost:3000',
      serverPublicOrigin: null,
      savedOrigin: 'http://localhost:3000',
    }),
    'https://thesun-resturant.vercel.app'
  );

  assert.equal(
    resolveDefaultQrBaseUrl({
      currentOrigin: 'https://resturant-khaki-rho.vercel.app',
      serverPublicOrigin: 'https://thesun-resturant.vercel.app',
      savedOrigin: null,
    }),
    'https://thesun-resturant.vercel.app'
  );

  assert.equal(
    resolveDefaultQrBaseUrl({
      currentOrigin: 'https://thesun-resturant.vercel.app',
      serverPublicOrigin: 'https://thesun-resturant.vercel.app',
      savedOrigin: 'https://custom-menu.com',
    }),
    'https://custom-menu.com'
  );
});

