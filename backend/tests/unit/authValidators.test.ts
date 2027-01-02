import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  normalizePhone,
  signupSchema,
} from '../../src/validators/authValidators';

describe('authValidators', () => {
  it('normalizes phone numbers by stripping spaces, dashes, and parentheses', () => {
    expect(normalizePhone(' +91 98765-43210 ')).toBe('+919876543210');
    expect(normalizePhone('(987) 654-3210')).toBe('9876543210');
  });

  it('accepts valid DRIVER and BUSINESS signup payloads', () => {
    const driver = signupSchema.parse({
      phone: '+91 98765 43210',
      name: 'Ramesh Kumar',
      password: 'Password123',
      role: 'DRIVER',
    });
    expect(driver.phone).toBe('+919876543210');
    expect(driver.role).toBe('DRIVER');

    const business = signupSchema.parse({
      phone: '+919876500000',
      name: 'Acme Logistics',
      password: 'Password123',
      role: 'BUSINESS',
    });
    expect(business.role).toBe('BUSINESS');
  });

  it('rejects short passwords and invalid phone numbers', () => {
    expect(() =>
      signupSchema.parse({
        phone: '123',
        name: 'Test',
        password: 'short',
        role: 'DRIVER',
      })
    ).toThrow();
  });

  it('validates login payloads', () => {
    const parsed = loginSchema.parse({
      phone: '+919876543210',
      password: 'Password123',
    });
    expect(parsed.phone).toBe('+919876543210');
  });
});
