import { NextFunction, Request, Response } from 'express';
import { pool } from '../db/pool';
import { AppError } from './errorHandler';

export async function requireVerified(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    return;
  }

  try {
    const result = await pool.query<{ verification_status: string }>(
      'SELECT verification_status FROM users WHERE id = $1',
      [req.user.id]
    );
    const status = result.rows[0]?.verification_status;
    if (status !== 'VERIFIED') {
      next(
        new AppError(
          403,
          'ACCOUNT_NOT_VERIFIED',
          'Your account must be verified by an admin before performing this action.'
        )
      );
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}
