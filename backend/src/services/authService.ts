import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { pool } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { PublicUser, UserRole, VerificationStatus } from '../types/auth';

interface UserRow {
  id: string;
  phone: string;
  name: string;
  password_hash: string;
  role: UserRole;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
}

function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    role: row.role,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
  };
}

export function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function signupUser(input: {
  phone: string;
  name: string;
  password: string;
  role: UserRole;
}): Promise<{ user: PublicUser; token: string }> {
  if (input.role === 'ADMIN') {
    throw new AppError(
      403,
      'FORBIDDEN',
      'ADMIN accounts cannot be created via public sign-up.'
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (phone, name, password_hash, role, verification_status)
       VALUES ($1, $2, $3, $4, 'PENDING')
       RETURNING id, phone, name, password_hash, role, verification_status, rejection_reason`,
      [input.phone, input.name, passwordHash, input.role]
    );

    const user = toPublicUser(result.rows[0]);
    const token = signAccessToken(user.id, user.role);
    return { user, token };
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
      throw new AppError(
        409,
        'PHONE_EXISTS',
        'A user with this phone number is already registered.'
      );
    }
    throw err;
  }
}

export async function loginUser(input: {
  phone: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const result = await pool.query<UserRow>(
    `SELECT id, phone, name, password_hash, role, verification_status, rejection_reason
     FROM users
     WHERE phone = $1`,
    [input.phone]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid phone number or password.');
  }

  const passwordMatches = await bcrypt.compare(input.password, row.password_hash);
  if (!passwordMatches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid phone number or password.');
  }

  const user = toPublicUser(row);
  const token = signAccessToken(user.id, user.role);
  return { user, token };
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const result = await pool.query<UserRow>(
    `SELECT id, phone, name, password_hash, role, verification_status, rejection_reason
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(401, 'UNAUTHORIZED', 'User account not found.');
  }

  return toPublicUser(row);
}
