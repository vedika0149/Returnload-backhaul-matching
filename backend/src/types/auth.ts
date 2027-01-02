export type UserRole = 'DRIVER' | 'BUSINESS' | 'ADMIN';
export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface PublicUser {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
}

export interface JwtPayload {
  sub: string;
  role: UserRole;
}
