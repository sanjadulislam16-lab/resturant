export interface ResolvedDbTarget {
  mode: 'connection_string' | 'params';
  connectionString?: string;
  isLocal?: boolean;
  warning?: string;
  error?: string;
}

export function validatePostgresUrl(
  raw: string
): { valid: true; url: string } | { valid: false; reason: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Empty connection string' };
  }
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) {
    if (trimmed.startsWith('sb_')) {
      return {
        valid: false,
        reason:
          'Received a Supabase API key (sb_...) instead of a PostgreSQL connection string (postgresql://...).',
      };
    }
    return {
      valid: false,
      reason: 'Connection string must start with postgresql:// or postgres://.',
    };
  }
  if (/\[YOUR-PASSWORD\]|<PROJECT_REF>|<REGION>|<[^>]+>/i.test(trimmed)) {
    return {
      valid: false,
      reason: 'Connection string still contains unreplaced placeholders (<...> or [YOUR-PASSWORD]).',
    };
  }

  // Safely URL-encode literal '@' characters inside password if userinfo contains multiple '@'
  let normalized = trimmed;
  const schemeIdx = normalized.indexOf('://');
  const afterScheme = normalized.slice(schemeIdx + 3);
  const slashIdx = afterScheme.indexOf('/');
  const authority = slashIdx >= 0 ? afterScheme.slice(0, slashIdx) : afterScheme;
  const atCount = (authority.match(/@/g) || []).length;
  if (atCount > 1) {
    const lastAt = authority.lastIndexOf('@');
    const userInfo = authority.slice(0, lastAt);
    const hostPort = authority.slice(lastAt + 1);
    const colonIdx = userInfo.indexOf(':');
    if (colonIdx >= 0) {
      const user = userInfo.slice(0, colonIdx);
      const pass = userInfo.slice(colonIdx + 1).replace(/@/g, '%40');
      const fixedAuthority = `${user}:${pass}@${hostPort}`;
      normalized = `${normalized.slice(0, schemeIdx + 3)}${fixedAuthority}${
        slashIdx >= 0 ? afterScheme.slice(slashIdx) : ''
      }`;
    }
  }

  try {
    const parsed = new URL(normalized);
    if (!parsed.hostname || parsed.hostname === 'base') {
      return { valid: false, reason: 'Connection string is missing a valid database hostname.' };
    }
    return { valid: true, url: normalized };
  } catch {
    return { valid: false, reason: 'Malformed PostgreSQL URL.' };
  }
}

export function resolveDbTarget(env: Record<string, string | undefined>): ResolvedDbTarget {
  const rawConnection = (
    env.DATABASE_URL ||
    env.SUPABASE_DB_URL ||
    env.POSTGRES_URL ||
    env.POSTGRESQL_URL ||
    ''
  ).trim();
  const hasSqlParams = Boolean(env.SQL_HOST && env.SQL_DB_NAME && env.SQL_USER);

  if (rawConnection) {
    const check = validatePostgresUrl(rawConnection);
    if (check.valid) {
      const isLocal =
        check.url.includes('localhost') ||
        check.url.includes('127.0.0.1') ||
        env.PGSSLMODE === 'disable';
      let connectionString = check.url;
      if (!isLocal) {
        try {
          const parsed = new URL(connectionString);
          if (parsed.searchParams.has('sslmode')) {
            parsed.searchParams.delete('sslmode');
          }
          if (parsed.hostname.endsWith('.pooler.supabase.com') && parsed.port === '5432') {
            parsed.port = '6543';
          }
          connectionString = parsed.toString();
        } catch {
          // Keep normalized URL if URL parsing fails
        }
      }
      return {
        mode: 'connection_string',
        connectionString,
        isLocal,
      };
    }

    if (hasSqlParams) {
      return {
        mode: 'params',
        warning: `[DB] Ignoring invalid DATABASE_URL (${check.reason}); falling back to SQL_HOST.`,
      };
    }

    return {
      mode: 'connection_string',
      connectionString: rawConnection,
      error: `[DB] Invalid DATABASE_URL: ${check.reason}`,
    };
  }

  return { mode: 'params' };
}
