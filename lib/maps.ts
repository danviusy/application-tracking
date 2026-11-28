export const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

// Advanced markers require a Map ID. DEMO_MAP_ID works for development.
export const GOOGLE_MAPS_MAP_ID =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";

export const WORLD_CENTER = { lat: 20, lng: 0 };

// Map zoom level -> geohash prefix length used for clustering.
// Aims for roughly 5-15 cells across the screen. 12 = effectively individual points.
//   precision: 1    2     3     4    5     6     7     8
//   cell size: 5000 1250  156   39   4.9   1.2   0.15  0.04 km
export function geohashPrecisionForZoom(zoom: number): number {
  if (zoom <= 2) return 1;
  if (zoom <= 4) return 2;
  if (zoom <= 7) return 3;
  if (zoom <= 9) return 4;
  if (zoom <= 11) return 5;
  if (zoom <= 13) return 6;
  if (zoom <= 15) return 7;
  if (zoom <= 16) return 8;
  return 12;
}
