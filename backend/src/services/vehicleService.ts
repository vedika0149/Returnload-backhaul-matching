import { pool } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { VerificationStatus } from '../types/auth';

export interface Vehicle {
  id: string;
  driverId: string;
  vehicleType: string;
  registrationNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number | null;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  createdAt: string;
}

interface VehicleRow {
  id: string;
  driver_id: string;
  vehicle_type: string;
  registration_number: string;
  max_weight_kg: string;
  max_volume_cbm: string | null;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  created_at: string;
}

function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    driverId: row.driver_id,
    vehicleType: row.vehicle_type,
    registrationNumber: row.registration_number,
    maxWeightKg: Number(row.max_weight_kg),
    maxVolumeCbm: row.max_volume_cbm !== null ? Number(row.max_volume_cbm) : null,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
  };
}

export async function createVehicle(
  driverId: string,
  input: {
    vehicleType: string;
    registrationNumber: string;
    maxWeightKg: number;
    maxVolumeCbm?: number;
  }
): Promise<Vehicle> {
  try {
    const result = await pool.query<VehicleRow>(
      `INSERT INTO vehicles (driver_id, vehicle_type, registration_number, max_weight_kg, max_volume_cbm)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, driver_id, vehicle_type, registration_number, max_weight_kg, max_volume_cbm,
                 verification_status, rejection_reason, created_at`,
      [
        driverId,
        input.vehicleType,
        input.registrationNumber,
        input.maxWeightKg,
        input.maxVolumeCbm ?? null,
      ]
    );
    return toVehicle(result.rows[0]);
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
      throw new AppError(
        409,
        'REGISTRATION_EXISTS',
        'A vehicle with this registration number is already registered.'
      );
    }
    throw err;
  }
}

export async function listDriverVehicles(driverId: string): Promise<Vehicle[]> {
  const result = await pool.query<VehicleRow>(
    `SELECT id, driver_id, vehicle_type, registration_number, max_weight_kg, max_volume_cbm,
            verification_status, rejection_reason, created_at
     FROM vehicles
     WHERE driver_id = $1
     ORDER BY created_at DESC`,
    [driverId]
  );
  return result.rows.map(toVehicle);
}
