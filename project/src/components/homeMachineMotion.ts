/** Anchors and offsets are fractions of the original square scene, independent
 * of transparent texture trimming. Draw order follows the camera, back to front. */
export const layers = [
  { id: 'frame', x: 0.13, y: 0.025, tilt: 0, delay: 0.25 },
  { id: 'board', x: -0.095, y: -0.068, tilt: -3, delay: 0.22 },
  { id: 'ram0', x: 0.036, y: -0.115, tilt: 7, delay: 0.15 },
  { id: 'ram1', x: 0.081, y: -0.143, tilt: 7, delay: 0.12 },
  { id: 'cooler', x: -0.38, y: -0.155, tilt: -9, delay: 0.14 },
  { id: 'gpu', x: -0.22, y: 0.195, tilt: -7, delay: 0.092 },
  { id: 'roof', x: 0.095, y: -0.238, tilt: 1, delay: 0.045 },
  { id: 'intake', x: 0.32, y: -0.026, tilt: 3, delay: 0.06 },
  { id: 'glass', x: -0.444, y: 0.061, tilt: -6, delay: 0 },
] as const;

export const clamp01 = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
export function scrollAmount(distance: number, width: number) {
  const u = clamp01((distance - 6) / Math.min(137, Math.max(112, width * 0.24)));
  return u * u * (3 - 2 * u);
}
export function pose(layer: (typeof layers)[number], amount: number) {
  const t = clamp01((amount - layer.delay) / (1 - layer.delay));
  return { x: layer.x * t, y: layer.y * t, tilt: layer.tilt * t };
}
export function ease(current: number, goal: number, elapsed: number) {
  const value = current + (goal - current) * (1 - Math.exp(-Math.min(50, elapsed) / 102));
  return Math.abs(goal - value) < 0.001 ? goal : value;
}
