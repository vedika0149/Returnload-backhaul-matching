import { AdminVehicleView, User, Vehicle, VerificationStatus } from '../types/api';
import { apiRequest } from './client';

export async function fetchUsersForAdmin(
  status?: VerificationStatus
): Promise<User[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await apiRequest<{ users: User[] }>(`/api/admin/users${query}`);
  return data.users;
}

export async function verifyUser(
  userId: string,
  status: 'VERIFIED' | 'REJECTED',
  rejectionReason?: string
): Promise<User> {
  const data = await apiRequest<{ user: User }>(
    `/api/admin/users/${userId}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, rejectionReason }),
    }
  );
  return data.user;
}

export async function fetchVehiclesForAdmin(
  status?: VerificationStatus
): Promise<AdminVehicleView[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await apiRequest<{ vehicles: AdminVehicleView[] }>(
    `/api/admin/vehicles${query}`
  );
  return data.vehicles;
}

export async function verifyVehicle(
  vehicleId: string,
  status: 'VERIFIED' | 'REJECTED',
  rejectionReason?: string
): Promise<Vehicle> {
  const data = await apiRequest<{ vehicle: Vehicle }>(
    `/api/admin/vehicles/${vehicleId}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, rejectionReason }),
    }
  );
  return data.vehicle;
}
