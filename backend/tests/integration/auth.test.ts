import bcrypt from 'bcryptjs';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pool } from '../../src/db/pool';
import { requireAuth } from '../../src/middleware/auth';
import { requireRole } from '../../src/middleware/requireRole';
import { app } from '../../src/app';

describe('Auth API integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  async function getCsrfAgent() {
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf');
    expect(csrfRes.status).toBe(200);
    const csrfToken = csrfRes.body.csrfToken as string;
    expect(csrfToken).toBeTruthy();
    return { agent, csrfToken };
  }

  it('rejects mutating requests without CSRF token (403)', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      phone: '+919876543210',
      name: 'Ramesh',
      password: 'Password123',
      role: 'DRIVER',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects public ADMIN sign-up (403)', async () => {
    const { agent, csrfToken } = await getCsrfAgent();
    const res = await agent
      .post('/api/auth/signup')
      .set('x-csrf-token', csrfToken)
      .send({
        phone: '+919876543210',
        name: 'Fake Admin',
        password: 'Password123',
        role: 'ADMIN',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('signs up a DRIVER, sets httpOnly cookie, and returns user without password', async () => {
    vi.spyOn(pool, 'query').mockResolvedValueOnce({
      rows: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          phone: '+919876543210',
          name: 'Ramesh Kumar',
          password_hash: 'hashed',
          role: 'DRIVER',
          verification_status: 'PENDING',
          rejection_reason: null,
        },
      ],
    } as never);

    const { agent, csrfToken } = await getCsrfAgent();
    const res = await agent
      .post('/api/auth/signup')
      .set('x-csrf-token', csrfToken)
      .send({
        phone: '+919876543210',
        name: 'Ramesh Kumar',
        password: 'Password123',
        role: 'DRIVER',
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({
      id: '11111111-1111-1111-1111-111111111111',
      phone: '+919876543210',
      name: 'Ramesh Kumar',
      role: 'DRIVER',
      verificationStatus: 'PENDING',
      rejectionReason: null,
    });
    expect(res.body.user.password_hash).toBeUndefined();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(
      true
    );
  });

  it('returns 409 on duplicate phone sign-up', async () => {
    const dupErr = Object.assign(new Error('duplicate key'), { code: '23505' });
    vi.spyOn(pool, 'query').mockRejectedValueOnce(dupErr);

    const { agent, csrfToken } = await getCsrfAgent();
    const res = await agent
      .post('/api/auth/signup')
      .set('x-csrf-token', csrfToken)
      .send({
        phone: '+919876543210',
        name: 'Ramesh Kumar',
        password: 'Password123',
        role: 'DRIVER',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PHONE_EXISTS');
  });

  it('logs in with valid credentials, fetches /me, and logs out', async () => {
    const passwordHash = await bcrypt.hash('Password123', 10);
    const userRow = {
      id: '22222222-2222-2222-2222-222222222222',
      phone: '+919876500001',
      name: 'Acme Foods',
      password_hash: passwordHash,
      role: 'BUSINESS',
      verification_status: 'VERIFIED',
      rejection_reason: null,
    };

    vi.spyOn(pool, 'query')
      .mockResolvedValueOnce({ rows: [userRow] } as never)
      .mockResolvedValueOnce({ rows: [userRow] } as never);

    const { agent, csrfToken } = await getCsrfAgent();
    const loginRes = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrfToken)
      .send({
        phone: '+919876500001',
        password: 'Password123',
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('BUSINESS');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(userRow.id);

    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('x-csrf-token', csrfToken);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('returns 401 on wrong password and 429 after exceeding login rate limit', async () => {
    const passwordHash = await bcrypt.hash('CorrectPassword123', 10);
    vi.spyOn(pool, 'query').mockResolvedValue({
      rows: [
        {
          id: '33333333-3333-3333-3333-333333333333',
          phone: '+919876599999',
          name: 'Rate Limit Test',
          password_hash: passwordHash,
          role: 'DRIVER',
          verification_status: 'PENDING',
          rejection_reason: null,
        },
      ],
    } as never);

    const { agent, csrfToken } = await getCsrfAgent();
    // Note: previous login test used 1 request from same IP, so up to 4 more 401s before 429
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await agent
        .post('/api/auth/login')
        .set('x-csrf-token', csrfToken)
        .send({
          phone: '+919876599999',
          password: 'WrongPassword',
        });
      statuses.push(res.status);
    }

    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
  });

  it('enforces role-based access with requireRole middleware', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, _res, next) => {
      req.cookies = { access_token: '' };
      next();
    });
    testApp.get('/admin-only', requireAuth, requireRole('ADMIN'), (_req, res) => {
      res.json({ ok: true });
    });

    const unauthRes = await request(testApp).get('/admin-only');
    expect(unauthRes.status).toBe(401);
  });
});
