import { RouteResult, RoutingProvider, Waypoint } from './routingProvider';

function haversineKm(a: Waypoint, b: Waypoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Deterministic offline routing provider for tests.
 * Uses straight-line segments with a 1.2x road factor at ~50 km/h.
 */
export class FakeRoutingProvider implements RoutingProvider {
  async getRoute(waypoints: Waypoint[]): Promise<RouteResult> {
    if (waypoints.length < 2) {
      throw new Error('At least 2 waypoints are required.');
    }

    let totalKm = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      totalKm += haversineKm(waypoints[i], waypoints[i + 1]) * 1.2;
    }

    const distanceKm = Math.round(totalKm * 100) / 100;
    const durationMin = Math.max(1, Math.round((distanceKm / 50) * 60));

    return {
      distanceKm,
      durationMin,
      geometry: {
        type: 'LineString',
        coordinates: waypoints.map((w) => [w.lng, w.lat]),
      },
    };
  }
}
