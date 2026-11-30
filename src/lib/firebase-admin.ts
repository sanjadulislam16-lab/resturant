import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string | undefined {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }

  const candidatePaths: string[] = [path.resolve(process.cwd(), 'firebase-applet-config.json')];
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidatePaths.push(path.resolve(currentDir, '../../firebase-applet-config.json'));
    candidatePaths.push(path.resolve(currentDir, '../firebase-applet-config.json'));
  } catch {
    // ignore URL resolution edge cases
  }

  for (const configPath of candidatePaths) {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
        if (parsed.projectId) {
          return parsed.projectId;
        }
      }
    } catch {
      // try next path
    }
  }

  return undefined;
}

try {
  if (!getApps().length) {
    const projectId = resolveFirebaseProjectId();
    initializeApp(projectId ? { projectId } : undefined);
  }
} catch (err) {
  console.error('Firebase Admin initialization warning:', err);
}

export const adminAuth = getAuth();
