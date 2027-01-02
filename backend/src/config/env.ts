import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/returnload',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  loginRateLimitMax: Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 5),
  adminSeedPhone: process.env.ADMIN_SEED_PHONE ?? '+919000000000',
  adminSeedName: process.env.ADMIN_SEED_NAME ?? 'ReturnLoad Admin',
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD ?? '',
  osrmBaseUrl:
    process.env.OSRM_BASE_URL ?? 'https://router.project-osrm.org',
};
