export type UserRole = 'DRIVER' | 'BUSINESS' | 'ADMIN';
export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface User {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}
