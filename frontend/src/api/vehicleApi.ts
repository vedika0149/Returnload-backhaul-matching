import { Vehicle, VehicleType } from '../types/api';
import { apiRequest } from './client';

export interface CreateVehicleInput {
  vehicleType: VehicleType;
  registrationNumber: string;
  maxWeightKg: number;
  maxVolumeCbm?: number;
}

export async function createVehicle(input: CreateVehicleInput): Promise<Vehicle> {
  const data = await apiRequest<{ vehicle: Vehicle }>('/api/vehicles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.vehicle;
}

export async function fetchMyVehicles(): Promise<Vehicle[]> {
  const data = await apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles/mine');
  return data.vehicles;
}
