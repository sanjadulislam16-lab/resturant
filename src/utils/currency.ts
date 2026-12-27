export const DEFAULT_CURRENCY_CODE = 'BDT';
export const DEFAULT_CURRENCY_SYMBOL = '৳';

export function resolveCurrencyCode(code?: string | null): string {
  const trimmed = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return trimmed || DEFAULT_CURRENCY_CODE;
}

export function resolveCurrencySymbol(symbol?: string | null): string {
  const trimmed = typeof symbol === 'string' ? symbol.trim() : '';
  return trimmed || DEFAULT_CURRENCY_SYMBOL;
}

/**
 * Built-in jsPDF Helvetica cannot render Bengali Unicode glyphs like ৳ (U+09F3).
 * Convert non-ASCII currency symbols to an ASCII prefix so exported PDFs stay readable.
 */
export function getPdfCurrencyPrefix(symbol?: string | null, currencyCode?: string | null): string {
  const resolved = resolveCurrencySymbol(symbol);
  if (resolved === '৳' || resolved.toUpperCase() === 'BDT' || resolved.toLowerCase() === 'tk') {
    return `${resolveCurrencyCode(currencyCode)} `;
  }
  const hasNonAscii = /[^\x20-\x7E]/.test(resolved);
  if (hasNonAscii) {
    return `${resolveCurrencyCode(currencyCode)} `;
  }
  return resolved;
}
