import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTableQrUrl,
  isVercelProtectedPreviewOrigin,
  normalizeQrBaseUrl,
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

test('isVercelProtectedPreviewOrigin distinguishes preview URLs from production domains', () => {
  assert.equal(
    isVercelProtectedPreviewOrigin('https://resturant-kktqpmq3h-sun66.vercel.app'),
    true
  );
  assert.equal(
    isVercelProtectedPreviewOrigin('https://thesun-resturant.vercel.app'),
    false
  );
  assert.equal(
    isVercelProtectedPreviewOrigin('http://localhost:3000'),
    false
  );
});
