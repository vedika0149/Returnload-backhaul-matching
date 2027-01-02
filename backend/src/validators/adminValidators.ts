import { z } from 'zod';

export const verificationFilterSchema = z
  .enum(['PENDING', 'VERIFIED', 'REJECTED'])
  .optional();

export const verifyDecisionSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().trim().max(500).optional(),
});
