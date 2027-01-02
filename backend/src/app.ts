import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Request, Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { pool } from './db/pool';
import { errorHandler } from './middleware/errorHandler';
import { adminRouter } from './routes/adminRoutes';
import { authRouter } from './routes/authRoutes';
import { tripRouter } from './routes/tripRoutes';
import { vehicleRouter } from './routes/vehicleRoutes';

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.frontendOrigin,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query<{ version: string }>(
      'SELECT PostGIS_Version() AS version'
    );
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      postgisVersion: result.rows[0]?.version ?? 'unknown',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database error';
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message,
    });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/vehicles', vehicleRouter);
app.use('/api/trips', tripRouter);
app.use('/api/admin', adminRouter);

app.use(errorHandler);
