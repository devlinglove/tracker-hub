import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

/** Fits the map to the points once, the first time any arrive (or when `resetKey` changes). */
export function FitBounds({ points, resetKey, maxZoom = 15 }) {
  const map = useMap();
  const fittedFor = useRef(null);

  useEffect(() => {
    if (!points.length || fittedFor.current === resetKey) return;
    fittedFor.current = resetKey;
    if (points.length === 1) {
      map.setView(points[0], maxZoom);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom });
    }
  }, [map, points, resetKey, maxZoom]);

  return null;
}

/** Flies to `target` ([lat, lng]) whenever it changes. */
export function FlyTo({ target, zoom = 16 }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target, Math.max(map.getZoom(), zoom), { duration: 0.8 });
  }, [map, target, zoom]);
  return null;
}

/** Leaflet measures its container once; re-measure after layout changes. */
export function InvalidateSize({ deps = [] }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ...deps]);
  return null;
}

export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Default view (Pakistan) before any vehicles load; integrations default to Asia/Karachi. */
export const DEFAULT_CENTER = [30.3753, 69.3451];
export const DEFAULT_ZOOM = 5;
