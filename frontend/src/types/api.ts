export type UserRole = 'DRIVER' | 'BUSINESS' | 'ADMIN';
export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type VehicleType =
  | 'MINI_TRUCK'
  | 'PICKUP'
  | 'LCV'
  | 'TEMPO'
  | 'CONTAINER_14FT';

export interface User {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
}

export interface Vehicle {
  id: string;
  driverId: string;
  vehicleType: VehicleType;
  registrationNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number | null;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  createdAt: string;
}

export interface AdminVehicleView extends Vehicle {
  driverName: string;
  driverPhone: string;
}

export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: [number, number][];
}

export interface ReturnTrip {
  id: string;
  driverId: string;
  vehicleId: string;
  originLabel: string;
  originLat: number;
  originLng: number;
  destinationLabel: string;
  destinationLat: number;
  destinationLng: number;
  routeGeoJson: GeoJsonLineString;
  baseDistanceKm: number;
  baseDurationMin: number;
  availableCapacityKg: number;
  availableVolumeCbm: number | null;
  departureStart: string;
  departureEnd: string;
  status: 'OPEN' | 'BOOKED' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}
