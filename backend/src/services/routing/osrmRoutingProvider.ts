import crypto from 'crypto';
import { env } from '../../config/env';
import { pool } from '../../db/pool';
import { AppError } from '../../middleware/errorHandler';
import {
  GeoJsonLineString,
  RouteResult,
  RoutingProvider,
  Waypoint,
} from './routingProvider';

function buildCacheKey(waypoints: Waypoint[]): string {
  const normalized = waypoints
    .map((w) => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`)
    .join(';');
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

interface OsrmResponse {
  code: string;
  routes?: Array<{
    distance: number; // meters
    duration: number; // seconds
    geometry: GeoJsonLineString;
  }>;
}

export class OsrmRoutingProvider implements RoutingProvider {
  async getRoute(waypoints: Waypoint[]): Promise<RouteResult> {
    if (waypoints.length < 2) {
      throw new AppError(400, 'INVALID_ROUTE', 'At least 2 waypoints are required.');
    }

    const cacheKey = buildCacheKey(waypoints);

    try {
      const cached = await pool.query<{
        distance_km: string;
        duration_minutes: number;
        route_geojson: GeoJsonLineString | null;
      }>(
        `SELECT distance_km, duration_minutes, route_geojson
         FROM route_cache
         WHERE cache_key = $1 AND expires_at > now()`,
        [cacheKey]
      );

      if (cached.rows[0]?.route_geojson) {
        return {
          distanceKm: Number(cached.rows[0].distance_km),
          durationMin: cached.rows[0].duration_minutes,
          geometry: cached.rows[0].route_geojson,
        };
      }
    } catch {
      // Cache read failure shouldn't block OSRM call
    }

    const coords = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
    const url = `${env.osrmBaseUrl}/route/v1/driving/${coords}?overview=full&geometries=geojson`;

    let data: OsrmResponse;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`OSRM HTTP ${res.status}`);
      }
      data = (await res.json()) as OsrmResponse;
    } catch {
      throw new AppError(
        502,
        'ROUTING_UNAVAILABLE',
        'Routing service is currently unavailable. Please try again.'
      );
    }

    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route || !route.geometry) {
      throw new AppError(
        502,
        'ROUTING_FAILED',
        'Could not calculate a driving route between these coordinates.'
      );
    }

    const result: RouteResult = {
      distanceKm: Math.round((route.distance / 1000) * 100) / 100,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      geometry: route.geometry,
    };

    try {
      await pool.query(
        `INSERT INTO route_cache (cache_key, distance_km, duration_minutes, route_geojson, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '7 days')
         ON CONFLICT (cache_key) DO UPDATE
           SET distance_km = EXCLUDED.distance_km,
               duration_minutes = EXCLUDED.duration_minutes,
               route_geojson = EXCLUDED.route_geojson,
               expires_at = EXCLUDED.expires_at`,
        [cacheKey, result.distanceKm, result.durationMin, JSON.stringify(result.geometry)]
      );
    } catch {
      // Cache write failure is non-fatal
    }

    return result;
  }
}
