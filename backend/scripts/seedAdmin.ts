import bcrypt from 'bcryptjs';
import { env } from '../src/config/env';
import { pool } from '../src/db/pool';

function normalizePhone(raw: string): string {
  return raw.replace(/[\s()-]/g, '');
}

async function seedAdmin(): Promise<void> {
  if (!env.adminSeedPassword || env.adminSeedPassword.length < 8) {
    throw new Error(
      'ADMIN_SEED_PASSWORD must be set in .env (minimum 8 characters).'
    );
  }

  const phone = normalizePhone(env.adminSeedPhone);
  const passwordHash = await bcrypt.hash(env.adminSeedPassword, 10);

  const result = await pool.query<{ id: string; phone: string }>(
    `INSERT INTO users (phone, name, password_hash, role, verification_status)
     VALUES ($1, $2, $3, 'ADMIN', 'VERIFIED')
     ON CONFLICT (phone) DO NOTHING
     RETURNING id, phone`,
    [phone, env.adminSeedName, passwordHash]
  );

  if (result.rowCount && result.rowCount > 0) {
    console.log(`Seeded ADMIN user: ${result.rows[0].phone} (${result.rows[0].id})`);
  } else {
    console.log(`ADMIN user with phone ${phone} already exists; skipping.`);
  }
}

seedAdmin()
  .catch((err) => {
    console.error('Admin seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
