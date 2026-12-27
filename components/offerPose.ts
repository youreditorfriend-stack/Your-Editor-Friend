// Where every box is at every moment of the offer opening. Shared by the 3D version (offerScene.ts) and the light one (offerLite.ts).
// Units: a box is 1 x 1. Times are seconds.
export const STEP = 1.15, BLAST = 5.9, REST = BLAST + 1.3;
export const DEPTH = 0.24, CAM = 6;
const TURN = 0.95, WAIT = 1.9;

export const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const clamp = (t: number) => Math.min(Math.max(t, 0), 1);
export const out = (t: number, p = 4) => 1 - (1 - clamp(t)) ** p;
export const inOut = (t: number) => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };
export const rad = Math.PI / 180;
type Pose = number[]; // x, y, z, turn, tilt, roll (degrees)
const mix = (a: Pose, b: Pose, t: number) => a.map((v, i) => v + (b[i] - v) * t);

/** After the burst the boxes stand on a slow turntable: one in front, the other three behind it. */
function ringPose(i: number, turn: number): Pose {
  const a = (i - turn) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return [s * 0.86, -c * 0.3 - 0.02, c * 0.95, -s * 24 - 9 * Math.max(c, 0), 4, 0];
}
/** Quarter turns done at time t: turn, wait, turn, wait. */
export function turnAt(t: number) {
  const s = Math.max(0, t - REST - 0.9), n = Math.floor(s / (TURN + WAIT));
  return n + inOut((s - n * (TURN + WAIT)) / TURN);
}

export function boxPose(i: number, n: number, t: number, turn: number, edge: number): Pose {
  const t0 = 0.1 + i * STEP, side = i % 2 ? 1 : -1;
  let p = mix([side * (edge + 1), 0.4, 1.2, side * 200 - 15, 10, side * 16], [-0.03, 0, 2.55, -27 + 6 * clamp((t - t0) / STEP), 4, 0], out((t - t0) / 0.55));
  // Seen ones wait behind the next one, already in line, so nothing has to cross on the way.
  const off = ((n - 1) / 2 - i) * (DEPTH + 0.012), yaw = -58;
  const pack = [-off * Math.sin(yaw * rad), 0, 0.7 - off * Math.cos(yaw * rad), yaw, 7, 0];
  if (i < n - 1) p = mix(p, [pack[0], 0, pack[2] - 1.4, yaw, 7, 0], inOut((t - t0 - STEP + 0.03) / 0.5));
  p = mix(p, pack, inOut((t - 0.1 - n * STEP + 0.05) / 0.62));
  const charge = inOut((t - BLAST + 0.42) / 0.42);
  if (t < BLAST) { p[0] += 0.016 * charge * Math.sin(t * 78 + i); p[1] += 0.014 * charge * Math.sin(t * 101); return p; }
  // Thrown at the viewer, then down to the turntable.
  const k = out((t - BLAST) / 1.25, 3), fly = Math.sin(Math.PI * k) * (1 - k * 0.4), a = i * Math.PI / 2;
  p = mix(pack, ringPose(i, turn), k);
  return [p[0] + Math.sin(a) * fly * 0.7, p[1] + (i === 0 ? -0.2 : 0.35) * fly, p[2] + 1.1 * fly, p[3] + side * 360 * (1 - k), p[4] + 50 * side * fly, p[5] + 30 * side * fly];
}
