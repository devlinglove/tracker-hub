import L from 'leaflet';
import { stateOf } from '../utils/fleet';

const iconCache = new Map();

/**
 * Round marker coloured by vehicle state. Moving vehicles get an arrow
 * pointing along their heading. Icons are cached per state + heading bucket.
 */
export function vehicleIcon(state, heading = 0, selected = false) {
  const moving = state === 'moving';
  const bucket = moving ? Math.round((heading || 0) / 15) * 15 : 0;
  const key = `${state}|${bucket}|${selected}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const { color } = stateOf(state);
  const size = selected ? 30 : 24;
  const ring = selected ? '#8E44AD' : '#FFFFFF';
  const arrow = moving
    ? `<svg viewBox="0 0 24 24" width="${size - 10}" height="${size - 10}" style="transform:rotate(${bucket}deg)"><path d="M12 3l6 16-6-3.5L6 19z" fill="#fff"/></svg>`
    : `<span style="width:6px;height:6px;border-radius:50%;background:#fff"></span>`;

  const icon = L.divIcon({
    className: 'th-vehicle-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid ${ring};box-shadow:0 1px 4px rgba(0,0,0,.4);display:grid;place-items:center">${arrow}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

/** Cluster bubble in the brand purple, sized by how many vehicles it holds. */
export function clusterIcon(cluster) {
  const count = cluster.getChildCount();
  const size = count < 10 ? 34 : count < 100 ? 42 : 52;
  return L.divIcon({
    className: 'th-cluster-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:rgba(142,68,173,.9);color:#fff;font:600 13px Inter,sans-serif;display:grid;place-items:center;border:4px solid rgba(142,68,173,.3);background-clip:padding-box">${count}</div>`,
    iconSize: [size, size],
  });
}
