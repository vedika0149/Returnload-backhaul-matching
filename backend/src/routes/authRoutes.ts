import { NextFunction, Request, Response, Router } from 'express';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME, requireAuth } from '../middleware/auth';
import { issueCsrfToken, requireCsrf } from '../middleware/csrf';
import { loginRateLimiter } from '../middleware/rateLimit';
import { getUserById, loginUser, signupUser } from '../services/authService';
import { loginSchema, signupSchema } from '../validators/authValidators';

export const authRouter = Router();

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

authRouter.get('/csrf', issueCsrfToken);

authRouter.post(
  '/signup',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = signupSchema.parse(req.body);
      const { user, token } = await signupUser(parsed);
      setAuthCookie(res, token);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  requireCsrf,
  loginRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const { user, token } = await loginUser(parsed);
      setAuthCookie(res, token);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/logout',
  requireCsrf,
  requireAuth,
  (_req: Request, res: Response) => {
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/',
    });
    res.status(200).json({ message: 'Logged out' });
  }
);

authRouter.get(
  '/me',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await getUserById(req.user!.id);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);
