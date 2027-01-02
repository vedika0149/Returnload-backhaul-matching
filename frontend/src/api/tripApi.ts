import { ReturnTrip } from '../types/api';
import { apiRequest } from './client';

export interface CreateTripInput {
  vehicleId: string;
  originLabel: string;
  originLat: number;
  originLng: number;
  destinationLabel: string;
  destinationLat: number;
  destinationLng: number;
  departureStart: string;
  departureEnd: string;
  availableCapacityKg?: number;
}

export async function createTrip(input: CreateTripInput): Promise<ReturnTrip> {
  const data = await apiRequest<{ trip: ReturnTrip }>('/api/trips', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.trip;
}

export async function fetchMyTrips(status?: string): Promise<ReturnTrip[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await apiRequest<{ trips: ReturnTrip[] }>(`/api/trips/mine${query}`);
  return data.trips;
}
