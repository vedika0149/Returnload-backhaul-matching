import { pool } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { PublicUser, UserRole, VerificationStatus } from '../types/auth';

export interface AdminVehicleView {
  id: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  vehicleType: string;
  registrationNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number | null;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  createdAt: string;
}

export async function listUsersForAdmin(
  status?: VerificationStatus
): Promise<PublicUser[]> {
  const params: unknown[] = [];
  let where = "WHERE role IN ('DRIVER', 'BUSINESS')";
  if (status) {
    params.push(status);
    where += ` AND verification_status = $1`;
  }

  const result = await pool.query<{
    id: string;
    phone: string;
    name: string;
    role: UserRole;
    verification_status: VerificationStatus;
    rejection_reason: string | null;
  }>(
    `SELECT id, phone, name, role, verification_status, rejection_reason
     FROM users
     ${where}
     ORDER BY created_at DESC`,
    params
  );

  return result.rows.map((r) => ({
    id: r.id,
    phone: r.phone,
    name: r.name,
    role: r.role,
    verificationStatus: r.verification_status,
    rejectionReason: r.rejection_reason,
  }));
}

export async function verifyUserByAdmin(
  userId: string,
  status: 'VERIFIED' | 'REJECTED',
  rejectionReason?: string
): Promise<PublicUser> {
  const reason = status === 'REJECTED' ? (rejectionReason ?? null) : null;

  const result = await pool.query<{
    id: string;
    phone: string;
    name: string;
    role: UserRole;
    verification_status: VerificationStatus;
    rejection_reason: string | null;
  }>(
    `UPDATE users
     SET verification_status = $2,
         rejection_reason = $3
     WHERE id = $1 AND role IN ('DRIVER', 'BUSINESS')
     RETURNING id, phone, name, role, verification_status, rejection_reason`,
    [userId, status, reason]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    role: row.role,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
  };
}

export async function listVehiclesForAdmin(
  status?: VerificationStatus
): Promise<AdminVehicleView[]> {
  const params: unknown[] = [];
  let where = '';
  if (status) {
    params.push(status);
    where = 'WHERE v.verification_status = $1';
  }

  const result = await pool.query<{
    id: string;
    driver_id: string;
    driver_name: string;
    driver_phone: string;
    vehicle_type: string;
    registration_number: string;
    max_weight_kg: string;
    max_volume_cbm: string | null;
    verification_status: VerificationStatus;
    rejection_reason: string | null;
    created_at: string;
  }>(
    `SELECT v.id, v.driver_id, u.name AS driver_name, u.phone AS driver_phone,
            v.vehicle_type, v.registration_number, v.max_weight_kg, v.max_volume_cbm,
            v.verification_status, v.rejection_reason, v.created_at
     FROM vehicles v
     JOIN users u ON u.id = v.driver_id
     ${where}
     ORDER BY v.created_at DESC`,
    params
  );

  return result.rows.map((r) => ({
    id: r.id,
    driverId: r.driver_id,
    driverName: r.driver_name,
    driverPhone: r.driver_phone,
    vehicleType: r.vehicle_type,
    registrationNumber: r.registration_number,
    maxWeightKg: Number(r.max_weight_kg),
    maxVolumeCbm: r.max_volume_cbm !== null ? Number(r.max_volume_cbm) : null,
    verificationStatus: r.verification_status,
    rejectionReason: r.rejection_reason,
    createdAt: r.created_at,
  }));
}

export async function verifyVehicleByAdmin(
  vehicleId: string,
  status: 'VERIFIED' | 'REJECTED',
  rejectionReason?: string
): Promise<{
  id: string;
  driverId: string;
  vehicleType: string;
  registrationNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number | null;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
}> {
  const reason = status === 'REJECTED' ? (rejectionReason ?? null) : null;

  const result = await pool.query<{
    id: string;
    driver_id: string;
    vehicle_type: string;
    registration_number: string;
    max_weight_kg: string;
    max_volume_cbm: string | null;
    verification_status: VerificationStatus;
    rejection_reason: string | null;
  }>(
    `UPDATE vehicles
     SET verification_status = $2,
         rejection_reason = $3
     WHERE id = $1
     RETURNING id, driver_id, vehicle_type, registration_number, max_weight_kg, max_volume_cbm,
               verification_status, rejection_reason`,
    [vehicleId, status, reason]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found.');
  }

  return {
    id: row.id,
    driverId: row.driver_id,
    vehicleType: row.vehicle_type,
    registrationNumber: row.registration_number,
    maxWeightKg: Number(row.max_weight_kg),
    maxVolumeCbm: row.max_volume_cbm !== null ? Number(row.max_volume_cbm) : null,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
  };
}
