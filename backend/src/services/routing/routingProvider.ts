export interface Waypoint {
  lat: number;
  lng: number;
}

export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [lng, lat]
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  geometry: GeoJsonLineString;
}

export interface RoutingProvider {
  getRoute(waypoints: Waypoint[]): Promise<RouteResult>;
}
