import { z } from 'zod';

export function normalizePhone(raw: string): string {
  return raw.trim().replace(/[\s()-]/g, '');
}

const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((val) => /^\+?[1-9]\d{7,14}$/.test(val), {
    message: 'Phone number must be 8 to 15 digits (optional leading +).',
  });

export const signupSchema = z.object({
  phone: phoneSchema,
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128),
  role: z.enum(['DRIVER', 'BUSINESS', 'ADMIN']),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'Password is required.'),
});
