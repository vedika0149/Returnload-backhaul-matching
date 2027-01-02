import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { requireCsrf } from '../middleware/csrf';
import { requireRole } from '../middleware/requireRole';
import {
  listUsersForAdmin,
  listVehiclesForAdmin,
  verifyUserByAdmin,
  verifyVehicleByAdmin,
} from '../services/adminService';
import {
  verificationFilterSchema,
  verifyDecisionSchema,
} from '../validators/adminValidators';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get(
  '/users',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = verificationFilterSchema.parse(req.query.status);
      const users = await listUsersForAdmin(status);
      res.status(200).json({ users });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/users/:userId/verify',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyDecisionSchema.parse(req.body);
      const user = await verifyUserByAdmin(
        String(req.params.userId),
        parsed.status,
        parsed.rejectionReason
      );
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/vehicles',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = verificationFilterSchema.parse(req.query.status);
      const vehicles = await listVehiclesForAdmin(status);
      res.status(200).json({ vehicles });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/vehicles/:vehicleId/verify',
  requireCsrf,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyDecisionSchema.parse(req.body);
      const vehicle = await verifyVehicleByAdmin(
        String(req.params.vehicleId),
        parsed.status,
        parsed.rejectionReason
      );
      res.status(200).json({ vehicle });
    } catch (err) {
      next(err);
    }
  }
);
