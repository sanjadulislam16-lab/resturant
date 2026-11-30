export function normalizeQrBaseUrl(rawUrl: string, fallbackOrigin: string): string {
  const candidate = rawUrl.trim() || fallbackOrigin.trim();
  if (!candidate) return '';
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`
    );
    return parsed.origin;
  } catch {
    return fallbackOrigin.replace(/\/+$/, '');
  }
}

export function buildTableQrUrl(baseUrl: string, tableNumber: string, fallbackOrigin = ''): string {
  const origin = normalizeQrBaseUrl(baseUrl, fallbackOrigin);
  const cleanTable = encodeURIComponent(tableNumber.trim().toUpperCase());
  return origin ? `${origin}/?table=${cleanTable}` : `/?table=${cleanTable}`;
}

export function isVercelProtectedPreviewOrigin(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    if (!hostname.endsWith('.vercel.app')) return false;
    const subdomain = hostname.slice(0, -'.vercel.app'.length);
    // Vercel deployment/preview URLs contain a 9-char deployment hash segment (e.g. resturant-kktqpmq3h-sun66)
    return /^.+-[a-z0-9]{8,12}-[a-z0-9-]+$/i.test(subdomain);
  } catch {
    return false;
  }
}
