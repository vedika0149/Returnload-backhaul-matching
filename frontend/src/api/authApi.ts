import { User } from '../types/api';
import { apiRequest } from './client';

export interface SignupInput {
  phone: string;
  name: string;
  password: string;
  role: 'DRIVER' | 'BUSINESS';
}

export interface LoginInput {
  phone: string;
  password: string;
}

export async function signup(input: SignupInput): Promise<User> {
  const data = await apiRequest<{ user: User }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function login(input: LoginInput): Promise<User> {
  const data = await apiRequest<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function logout(): Promise<void> {
  await apiRequest<{ message: string }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function fetchCurrentUser(): Promise<User> {
  const data = await apiRequest<{ user: User }>('/api/auth/me');
  return data.user;
}
