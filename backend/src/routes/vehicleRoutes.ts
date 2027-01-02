import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requireCsrf } from '../middleware/csrf';
import { requireRole } from '../middleware/requireRole';
import { createVehicle, listDriverVehicles } from '../services/vehicleService';
import { createVehicleSchema } from '../validators/vehicleValidators';

export const vehicleRouter = Router();

vehicleRouter.use(requireAuth, requireRole('DRIVER'));

vehicleRouter.post(
  '/',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createVehicleSchema.parse(req.body);
      const vehicle = await createVehicle(req.user!.id, parsed);
      res.status(201).json({ vehicle });
    } catch (err) {
      next(err);
    }
  }
);

vehicleRouter.get(
  '/mine',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const vehicles = await listDriverVehicles(req.user!.id);
      res.status(200).json({ vehicles });
    } catch (err) {
      next(err);
    }
  }
);
