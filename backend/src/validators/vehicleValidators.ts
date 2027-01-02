import { z } from 'zod';

export const VEHICLE_TYPES = [
  'MINI_TRUCK',
  'PICKUP',
  'LCV',
  'TEMPO',
  'CONTAINER_14FT',
] as const;

export const createVehicleSchema = z.object({
  vehicleType: z.enum(VEHICLE_TYPES),
  registrationNumber: z
    .string()
    .trim()
    .min(4, 'Registration number is too short.')
    .max(30)
    .transform((v) => v.toUpperCase().replace(/\s+/g, '')),
  maxWeightKg: z.coerce.number().positive('Max weight must be greater than 0.'),
  maxVolumeCbm: z.coerce
    .number()
    .positive('Max volume must be greater than 0.')
    .optional(),
});
