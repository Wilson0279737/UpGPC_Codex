/** Pure, reversible scroll choreography. No timers, playback state or scroll interception. */
export const clamp01 = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
export const smooth = (value: number, start: number, end: number) => {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
export function machineProgress(top: number, anchor: number, distance: number) {
  return clamp01((anchor - top) / Math.max(1, distance));
}
export function sampleMachine(value: number) {
  const p = clamp01(value);
  const ignition = smooth(p, .03, .30);
  const power = smooth(p, .22, .56);
  const portal = smooth(p, .56, .94);
  const departure = smooth(p, .57, .82);
  const sweep = smooth(p, .21, .59);
  const scene = p < .06 ? 'standby' : p < .32 ? 'ignition' : p < .57 ? 'power' : p < .94 ? 'showroom' : 'inventory';
  return {
    p, scene, ignition, power, portal, departure,
    logoOpacity: 1 - departure,
    logoScale: 1 + .06 * power + .12 * departure,
    logoBrightness: .99 + .30 * power,
    hardwareOpacity: .31 + .46 * power,
    hardwareScale: 1 + .085 * p,
    haloOpacity: .39 + .46 * ignition,
    traceOffset: 1 - ignition,
    traceOpacity: (.38 + .62 * ignition) * (1 - .75 * departure),
    sweepX: -120 + 265 * sweep,
    sweepOpacity: Math.sin(Math.PI * sweep) * .62,
    portalX: 48 * (1 - portal),
    portalY: 43 * (1 - portal),
    shopOpacity: smooth(p, .56, .69),
    captionOpacity: smooth(p, .94, .99),
    shopScale: 1.12 - .12 * portal,
  };
}
