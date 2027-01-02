import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { JwtPayload, UserRole } from '../types/auth';
import { AppError } from './errorHandler';

export const AUTH_COOKIE_NAME = 'access_token';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
      };
    }
  }
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof token !== 'string' || !token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    if (!decoded.sub || !decoded.role) {
      next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token.'));
      return;
    }
    req.user = {
      id: decoded.sub,
      role: decoded.role,
    };
    next();
  } catch {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token.'));
  }
}
