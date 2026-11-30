export function normalizeNetlifyApiUrl(url: string): string {
  const fnPrefix = '/.netlify/functions/api';
  if (!url.startsWith(fnPrefix)) {
    return url;
  }
  const rest = url.slice(fnPrefix.length) || '/';
  if (rest === '/' || rest === '') {
    return '/api';
  }
  if (rest.startsWith('/api/') || rest === '/api') {
    return rest;
  }
  return `/api${rest.startsWith('/') ? rest : `/${rest}`}`;
}

export function normalizeVercelApiUrl(url: string): string {
  if (!url.startsWith('/api/index') && !url.includes('__path=')) {
    return url;
  }
  const parsed = new URL(url, 'http://localhost');
  if (
    parsed.pathname === '/api/index' ||
    parsed.pathname === '/api/index/' ||
    parsed.pathname === '/api/index.mjs'
  ) {
    const rawPath = (parsed.searchParams.get('__path') || '').replace(/^\/+/, '');
    parsed.searchParams.delete('__path');
    const targetPath = rawPath
      ? rawPath === 'api' || rawPath.startsWith('api/')
        ? `/${rawPath}`
        : `/api/${rawPath}`
      : '/api';
    const qs = parsed.searchParams.toString();
    return qs ? `${targetPath}?${qs}` : targetPath;
  }
  if (parsed.searchParams.has('__path')) {
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    return qs ? `${parsed.pathname}?${qs}` : parsed.pathname;
  }
  return url;
}

export function normalizeServerlessApiUrl(url: string): string {
  return normalizeVercelApiUrl(normalizeNetlifyApiUrl(url));
}

export async function parseJsonSafe<T = Record<string, unknown>>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {} as T;
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Backend API server is unreachable (received HTML instead of JSON). Verify API deployment and environment variables.'
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Invalid JSON response from server (${res.status}).`);
  }
}
