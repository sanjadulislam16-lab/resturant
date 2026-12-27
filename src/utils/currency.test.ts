import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CURRENCY_CODE,
  DEFAULT_CURRENCY_SYMBOL,
  getPdfCurrencyPrefix,
  resolveCurrencyCode,
  resolveCurrencySymbol,
} from './currency';

test('defaults currency code and symbol to BDT and ৳', () => {
  assert.equal(DEFAULT_CURRENCY_CODE, 'BDT');
  assert.equal(DEFAULT_CURRENCY_SYMBOL, '৳');
  assert.equal(resolveCurrencyCode(null), 'BDT');
  assert.equal(resolveCurrencyCode('  '), 'BDT');
  assert.equal(resolveCurrencyCode('bdt'), 'BDT');
  assert.equal(resolveCurrencySymbol(undefined), '৳');
  assert.equal(resolveCurrencySymbol(''), '৳');
  assert.equal(resolveCurrencySymbol('৳'), '৳');
});

test('getPdfCurrencyPrefix converts ৳ and non-ASCII symbols to ASCII BDT prefix for jsPDF', () => {
  assert.equal(getPdfCurrencyPrefix('৳'), 'BDT ');
  assert.equal(getPdfCurrencyPrefix('৳', 'BDT'), 'BDT ');
  assert.equal(getPdfCurrencyPrefix(null), 'BDT ');
  assert.equal(getPdfCurrencyPrefix('€', 'EUR'), 'EUR ');
  assert.equal(getPdfCurrencyPrefix('$', 'USD'), '$');
});
