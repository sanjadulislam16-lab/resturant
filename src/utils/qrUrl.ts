export const DEFAULT_PUBLIC_APP_ORIGIN = 'https://thesun-resturant.vercel.app';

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
    // Vercel deployment/preview URLs contain an 8-12 char deployment hash segment (e.g. resturant-kktqpmq3h-sun66)
    return /^.+-[a-z0-9]{8,12}-[a-z0-9-]+$/i.test(subdomain);
  } catch {
    return false;
  }
}

export function isNonPublicAppOrigin(url: string): boolean {
  if (!url.trim()) return true;
  if (isVercelProtectedPreviewOrigin(url)) return true;
  try {
    const { hostname } = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.run.app') ||
      hostname.endsWith('.webcontainer.io') ||
      hostname.endsWith('.stackblitz.io')
    );
  } catch {
    return true;
  }
}

export function resolvePublicAppOrigin(env: Record<string, string | undefined>): string | null {
  const candidates = [
    env.PUBLIC_APP_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.DEPLOY_PRIME_URL && !isNonPublicAppOrigin(env.DEPLOY_PRIME_URL) ? env.DEPLOY_PRIME_URL : undefined,
    env.URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      if (!isNonPublicAppOrigin(parsed.origin)) {
        return parsed.origin;
      }
    } catch {
      // skip invalid URLs
    }
  }
  return DEFAULT_PUBLIC_APP_ORIGIN;
}

export function resolveDefaultQrBaseUrl(options: {
  currentOrigin: string;
  serverPublicOrigin?: string | null;
  savedOrigin?: string | null;
}): string {
  const { currentOrigin, serverPublicOrigin, savedOrigin } = options;
  if (savedOrigin?.trim()) {
    const normalizedSaved = normalizeQrBaseUrl(savedOrigin, currentOrigin);
    if (normalizedSaved && !isNonPublicAppOrigin(normalizedSaved)) {
      return normalizedSaved;
    }
  }

  const normalizedServerOrigin = serverPublicOrigin?.trim()
    ? normalizeQrBaseUrl(serverPublicOrigin, DEFAULT_PUBLIC_APP_ORIGIN)
    : '';
  const preferredPublicOrigin =
    normalizedServerOrigin && !isNonPublicAppOrigin(normalizedServerOrigin)
      ? normalizedServerOrigin
      : DEFAULT_PUBLIC_APP_ORIGIN;

  if (!currentOrigin.trim() || isNonPublicAppOrigin(currentOrigin)) {
    return preferredPublicOrigin;
  }

  const normalizedCurrent = normalizeQrBaseUrl(currentOrigin, preferredPublicOrigin);
  try {
    const currentHost = new URL(normalizedCurrent).hostname;
    const preferredHost = new URL(preferredPublicOrigin).hostname;
    // If currently opened on a different Vercel alias (e.g. resturant-khaki-rho.vercel.app), prefer the canonical public domain
    if (currentHost.endsWith('.vercel.app') && currentHost !== preferredHost) {
      return preferredPublicOrigin;
    }
  } catch {
    return preferredPublicOrigin;
  }

  return normalizedCurrent;
}

