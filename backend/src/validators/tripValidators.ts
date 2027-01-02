import { z } from 'zod';

const latSchema = z.coerce.number().min(-90).max(90);
const lngSchema = z.coerce.number().min(-180).max(180);

export const createTripSchema = z
  .object({
    vehicleId: z.string().uuid('Invalid vehicleId.'),
    originLabel: z.string().trim().min(2).max(255),
    originLat: latSchema,
    originLng: lngSchema,
    destinationLabel: z.string().trim().min(2).max(255),
    destinationLat: latSchema,
    destinationLng: lngSchema,
    departureStart: z.string().datetime({ offset: true }),
    departureEnd: z.string().datetime({ offset: true }),
    availableCapacityKg: z.coerce.number().positive().optional(),
    availableVolumeCbm: z.coerce.number().positive().optional(),
  })
  .refine(
    (data) => new Date(data.departureEnd) > new Date(data.departureStart),
    {
      message: 'departureEnd must be after departureStart.',
      path: ['departureEnd'],
    }
  );

export const tripStatusFilterSchema = z
  .enum(['OPEN', 'BOOKED', 'COMPLETED', 'CANCELLED'])
  .optional();
