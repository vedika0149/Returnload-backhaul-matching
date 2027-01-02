import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { GeoJsonLineString } from '../types/api';

export interface LatLng {
  lat: number;
  lng: number;
}

interface MapPickerProps {
  origin: LatLng | null;
  destination: LatLng | null;
  activePin?: 'origin' | 'destination';
  onSelectPoint?: (pin: 'origin' | 'destination', coords: LatLng) => void;
  routeGeoJson?: GeoJsonLineString | null;
  height?: number;
}

export function MapPicker({
  origin,
  destination,
  activePin = 'origin',
  onSelectPoint,
  routeGeoJson,
  height = 280,
}: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const activePinRef = useRef(activePin);
  const onSelectRef = useRef(onSelectPoint);

  activePinRef.current = activePin;
  onSelectRef.current = onSelectPoint;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([18.8, 73.3], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onSelectRef.current) {
        onSelectRef.current(activePinRef.current, {
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        });
      }
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [];

    if (origin) {
      L.circleMarker([origin.lat, origin.lng], {
        radius: 8,
        color: '#065f46',
        fillColor: '#10b981',
        fillOpacity: 0.9,
      })
        .bindTooltip('Origin', { permanent: false })
        .addTo(group);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      L.circleMarker([destination.lat, destination.lng], {
        radius: 8,
        color: '#991b1b',
        fillColor: '#ef4444',
        fillOpacity: 0.9,
      })
        .bindTooltip('Destination', { permanent: false })
        .addTo(group);
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (routeGeoJson && routeGeoJson.coordinates.length > 1) {
      const latLngs: L.LatLngExpression[] = routeGeoJson.coordinates.map(
        ([lng, lat]) => [lat, lng]
      );
      L.polyline(latLngs, { color: '#2563eb', weight: 4 }).addTo(group);
      boundsPoints.push(...latLngs);
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [24, 24] });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 10);
    }
  }, [origin, destination, routeGeoJson]);

  return (
    <div
      ref={containerRef}
      style={{
        height: `${height}px`,
        width: '100%',
        borderRadius: '8px',
        border: '1px solid #d1d5db',
      }}
    />
  );
}
