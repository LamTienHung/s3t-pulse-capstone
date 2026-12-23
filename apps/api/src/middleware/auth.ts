import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebaseAdmin';

// Firebase Bearer ID-token guard: any failure → 401 Unauthorized
export async function verifyFirebaseToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    res.status(401).json({ error: 'Missing Bearer token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: typeof decoded.name === 'string' ? decoded.name : null,
    };
    next();
  } catch {
    // Expired, revoked, malformed or wrong-project tokens all end here
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}