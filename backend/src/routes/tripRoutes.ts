import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requireCsrf } from '../middleware/csrf';
import { requireRole } from '../middleware/requireRole';
import { requireVerified } from '../middleware/requireVerified';
import { createReturnTrip, listDriverTrips } from '../services/tripService';
import {
  createTripSchema,
  tripStatusFilterSchema,
} from '../validators/tripValidators';

export const tripRouter = Router();

tripRouter.use(requireAuth, requireRole('DRIVER'));

tripRouter.post(
  '/',
  requireCsrf,
  requireVerified,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createTripSchema.parse(req.body);
      const trip = await createReturnTrip(req.user!.id, parsed);
      res.status(201).json({ trip });
    } catch (err) {
      next(err);
    }
  }
);

tripRouter.get(
  '/mine',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = tripStatusFilterSchema.parse(req.query.status);
      const trips = await listDriverTrips(req.user!.id, status);
      res.status(200).json({ trips });
    } catch (err) {
      next(err);
    }
  }
);
