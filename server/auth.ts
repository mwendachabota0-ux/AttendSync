import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET;
const JWT_EXPIRES_IN = '2h';

export function issueToken(payload: object) {
  if (!JWT_SECRET) throw new Error('Set SESSION_SECRET or JWT_SECRET before issuing login tokens.');
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string) {
  if (!JWT_SECRET) throw new Error('Set SESSION_SECRET or JWT_SECRET before verifying login tokens.');
  return jwt.verify(token, JWT_SECRET);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  try {
    const token = authHeader.split(' ')[1];
    (req as any).user = verifyToken(token);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
