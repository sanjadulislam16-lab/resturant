import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { getAdminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, customers, loyaltyPoints } from '../db/schema.ts';

const JWT_SECRET = process.env.SESSION_SECRET || 'saffron-ember-server-signing-secret-2026';

export interface AuthUserContext {
  id: number;
  uid: string;
  email: string;
  name: string;
  roleName: string;
  phone?: string | null;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
}

export function signSessionToken(user: AuthUserContext): string {
  return jwt.sign(
    {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      roleName: user.roleName,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export async function getOrCreateFirebaseUser(uid: string, email: string, name?: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const safeName = name?.trim() || normalizedEmail.split('@')[0] || 'Guest User';

  let [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (!user) {
    const [existingByEmail] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingByEmail) {
      const [updated] = await db
        .update(users)
        .set({
          uid,
          name: existingByEmail.name || safeName,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail.id))
        .returning();
      user = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          name: safeName,
          roleName: 'customer',
        })
        .returning();
      user = created;
    }
  }

  // Ensure matching customer loyalty profile exists (link by userId or matching email)
  let [existingCustomer] = await db
    .select()
    .from(customers)
    .where(eq(customers.userId, user.id))
    .limit(1);

  if (!existingCustomer) {
    const [byEmail] = await db
      .select()
      .from(customers)
      .where(eq(customers.email, normalizedEmail))
      .limit(1);

    if (byEmail) {
      const [linked] = await db
        .update(customers)
        .set({ userId: user.id, name: byEmail.name || user.name })
        .where(eq(customers.id, byEmail.id))
        .returning();
      existingCustomer = linked;
    } else {
      const [createdCust] = await db
        .insert(customers)
        .values({
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || 'Not provided',
          referralCode: `SE-${user.id}${Math.floor(100 + Math.random() * 900)}`,
          membershipTier: 'Bronze',
          totalPoints: 100,
        })
        .returning();
      existingCustomer = createdCust;

      await db.insert(loyaltyPoints).values({
        customerId: existingCustomer.id,
        pointsDelta: 100,
        type: 'earned',
        description: 'Welcome Loyalty Bonus (Google Sign-In)',
      });
    }
  }

  return user;
}

async function resolveTokenToUser(token: string): Promise<AuthUserContext | null> {
  // 1. Try local signed JWT first
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: number;
      uid: string;
      email: string;
      name: string;
      roleName: string;
    };
    const rows = await db.select().from(users).where(eq(users.id, decoded.id)).limit(1);
    if (rows.length > 0 && rows[0].isActive) {
      return {
        id: rows[0].id,
        uid: rows[0].uid,
        email: rows[0].email,
        name: rows[0].name,
        roleName: rows[0].roleName,
        phone: rows[0].phone,
      };
    }
  } catch {
    // Not a local JWT, fall through to Firebase ID Token verification
  }

  // 2. Verify Firebase ID Token
  try {
    const adminAuth = await getAdminAuth();
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const email = decodedFirebase.email || `${decodedFirebase.uid}@firebase.local`;
    const user = await getOrCreateFirebaseUser(decodedFirebase.uid, email, decodedFirebase.name);
    if (!user.isActive) return null;
    return {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      roleName: user.roleName,
      phone: user.phone,
    };
  } catch {
    return null;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const resolved = await resolveTokenToUser(token);
      if (resolved) {
        req.authUser = resolved;
      }
    }
  }
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }
  const token = authHeader.slice(7).trim();
  const resolved = await resolveTokenToUser(token);
  if (!resolved) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
  req.authUser = resolved;
  next();
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.authUser.roleName)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions for this operation' });
    }
    next();
  };
};

// Simple sliding window rate limiter
const hitsMap = new Map<string, number[]>();
export const rateLimit = (maxRequests: number, windowMs: number) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const history = (hitsMap.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    history.push(now);
    hitsMap.set(ip, history);
    next();
  };
};
