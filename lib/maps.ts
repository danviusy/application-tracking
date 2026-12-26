export const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

// Advanced markers require a Map ID. DEMO_MAP_ID works for development.
export const GOOGLE_MAPS_MAP_ID =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";

export const WORLD_CENTER = { lat: 20, lng: 0 };

// The whole world exactly once: stops the map from repeating sideways and
// from zooming out further than one world fills the map.
// Not exactly ±180: Google reads west -180 / east 180 as "no left/right limit at all".
export const WORLD_RESTRICTION = {
  latLngBounds: { north: 85, south: -85, west: -179.9999, east: 179.9999 },
  strictBounds: true,
};

// Smallest zoom where one world (256 px wide at zoom 0, doubling per level) covers the map
export function minZoomForWidth(widthPx: number): number {
  return Math.max(0, Math.ceil(Math.log2(widthPx / 256)));
}

// Map zoom level -> geohash prefix length used for clustering.
// Smaller cells = fewer, smaller clusters (more individual markers). 12 = effectively individual points.
//   precision: 1    2     3     4    5     6     7     8
//   cell size: 5000 1250  156   39   4.9   1.2   0.15  0.04 km
export function geohashPrecisionForZoom(zoom: number): number {
  if (zoom <= 2) return 2;
  if (zoom <= 4) return 3;
  if (zoom <= 6) return 4;
  if (zoom <= 8) return 5;
  if (zoom <= 10) return 6;
  if (zoom <= 12) return 7;
  if (zoom <= 14) return 8;
  return 12;
}
