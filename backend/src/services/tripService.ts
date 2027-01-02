import { pool } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { getRoutingProvider } from './routing';
import { GeoJsonLineString } from './routing/routingProvider';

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
  status: string;
  createdAt: string;
}

interface TripRow {
  id: string;
  driver_id: string;
  vehicle_id: string;
  origin_label: string;
  origin_lat: number;
  origin_lng: number;
  destination_label: string;
  destination_lat: number;
  destination_lng: number;
  route_geojson: string | GeoJsonLineString;
  base_distance_km: string;
  base_duration_min: number;
  available_capacity_kg: string;
  available_volume_cbm: string | null;
  departure_start: string;
  departure_end: string;
  status: string;
  created_at: string;
}

function toReturnTrip(row: TripRow): ReturnTrip {
  const routeGeoJson =
    typeof row.route_geojson === 'string'
      ? (JSON.parse(row.route_geojson) as GeoJsonLineString)
      : row.route_geojson;

  return {
    id: row.id,
    driverId: row.driver_id,
    vehicleId: row.vehicle_id,
    originLabel: row.origin_label,
    originLat: Number(row.origin_lat),
    originLng: Number(row.origin_lng),
    destinationLabel: row.destination_label,
    destinationLat: Number(row.destination_lat),
    destinationLng: Number(row.destination_lng),
    routeGeoJson,
    baseDistanceKm: Number(row.base_distance_km),
    baseDurationMin: row.base_duration_min,
    availableCapacityKg: Number(row.available_capacity_kg),
    availableVolumeCbm:
      row.available_volume_cbm !== null ? Number(row.available_volume_cbm) : null,
    departureStart: row.departure_start,
    departureEnd: row.departure_end,
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function createReturnTrip(
  driverId: string,
  input: {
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
    availableVolumeCbm?: number;
  }
): Promise<ReturnTrip> {
  const vehicleRes = await pool.query<{
    id: string;
    driver_id: string;
    verification_status: string;
    max_weight_kg: string;
    max_volume_cbm: string | null;
  }>(
    `SELECT id, driver_id, verification_status, max_weight_kg, max_volume_cbm
     FROM vehicles
     WHERE id = $1`,
    [input.vehicleId]
  );

  const vehicle = vehicleRes.rows[0];
  if (!vehicle || vehicle.driver_id !== driverId) {
    throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found.');
  }

  if (vehicle.verification_status !== 'VERIFIED') {
    throw new AppError(
      403,
      'VEHICLE_NOT_VERIFIED',
      'This vehicle must be verified by an admin before posting a return trip.'
    );
  }

  const maxWeightKg = Number(vehicle.max_weight_kg);
  const capacityKg = input.availableCapacityKg ?? maxWeightKg;
  if (capacityKg > maxWeightKg) {
    throw new AppError(
      400,
      'CAPACITY_EXCEEDS_VEHICLE',
      `Available capacity cannot exceed vehicle max weight (${maxWeightKg} kg).`
    );
  }

  const route = await getRoutingProvider().getRoute([
    { lat: input.originLat, lng: input.originLng },
    { lat: input.destinationLat, lng: input.destinationLng },
  ]);

  const volumeCbm =
    input.availableVolumeCbm ??
    (vehicle.max_volume_cbm !== null ? Number(vehicle.max_volume_cbm) : null);

  const insertRes = await pool.query<TripRow>(
    `INSERT INTO return_trips (
       driver_id, vehicle_id,
       origin_label, origin_point,
       destination_label, destination_point,
       route_geometry, base_distance_km, base_duration_min,
       available_capacity_kg, available_volume_cbm,
       departure_start, departure_end, status
     )
     VALUES (
       $1, $2,
       $3, ST_SetSRID(ST_MakePoint($4, $5), 4326),
       $6, ST_SetSRID(ST_MakePoint($7, $8), 4326),
       ST_SetSRID(ST_GeomFromGeoJSON($9), 4326), $10, $11,
       $12, $13,
       $14, $15, 'OPEN'
     )
     RETURNING
       id, driver_id, vehicle_id,
       origin_label, ST_Y(origin_point) AS origin_lat, ST_X(origin_point) AS origin_lng,
       destination_label, ST_Y(destination_point) AS destination_lat, ST_X(destination_point) AS destination_lng,
       ST_AsGeoJSON(route_geometry) AS route_geojson,
       base_distance_km, base_duration_min,
       available_capacity_kg, available_volume_cbm,
       departure_start, departure_end, status, created_at`,
    [
      driverId,
      input.vehicleId,
      input.originLabel,
      input.originLng,
      input.originLat,
      input.destinationLabel,
      input.destinationLng,
      input.destinationLat,
      JSON.stringify(route.geometry),
      route.distanceKm,
      route.durationMin,
      capacityKg,
      volumeCbm,
      input.departureStart,
      input.departureEnd,
    ]
  );

  return toReturnTrip(insertRes.rows[0]);
}

export async function listDriverTrips(
  driverId: string,
  status?: string
): Promise<ReturnTrip[]> {
  const params: unknown[] = [driverId];
  let statusClause = '';
  if (status) {
    params.push(status);
    statusClause = 'AND status = $2';
  }

  const result = await pool.query<TripRow>(
    `SELECT
       id, driver_id, vehicle_id,
       origin_label, ST_Y(origin_point) AS origin_lat, ST_X(origin_point) AS origin_lng,
       destination_label, ST_Y(destination_point) AS destination_lat, ST_X(destination_point) AS destination_lng,
       ST_AsGeoJSON(route_geometry) AS route_geojson,
       base_distance_km, base_duration_min,
       available_capacity_kg, available_volume_cbm,
       departure_start, departure_end, status, created_at
     FROM return_trips
     WHERE driver_id = $1 ${statusClause}
     ORDER BY created_at DESC`,
    params
  );

  return result.rows.map(toReturnTrip);
}
