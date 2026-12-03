/**
 * Shared world layout. Manhattan sits on an island centered at the origin;
 * Brooklyn across the East River; the harbor to the south.
 */
export const LAYOUT = {
  island: { w: 360, d: 620 }, // x ∈ [-180,180], z ∈ [-310,310]
  brooklyn: { x0: 320, x1: 720, z0: -350, z1: 350 },

  /** Lot center coordinates (buildings sit on these). */
  columns: [-176, -132, -88, -44, 0, 44, 88, 132, 176],
  rows: Array.from({ length: 20 }, (_, i) => -285 + i * 30),

  /** Avenue lines between columns (cars travel along z). */
  avenues: [-154, -110, -66, -22, 22, 66, 110, 154],
  /** Street lines between rows (cars travel along x). */
  streets: Array.from({ length: 19 }, (_, i) => -270 + i * 30),

  /** Central Park rectangle. */
  park: { x0: -66, x1: 66, z0: -270, z1: -120 },

  /** Landmark exclusion zones for procedural buildings. */
  landmarks: [
    { x: 10, z: -30, r: 52 }, // Empire State
    { x: 88, z: -130, r: 44 }, // Chrysler
    { x: 72, z: 245, r: 56 }, // One WTC
  ],
} as const;

export function isPark(x: number, z: number): boolean {
  const p = LAYOUT.park;
  return x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1;
}

export function isLandmarkZone(x: number, z: number): boolean {
  return LAYOUT.landmarks.some((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.r);
}
