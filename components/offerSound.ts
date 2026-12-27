import { BLAST, STEP } from './offerPose';

// The sounds of the offer opening: one small file, cut into parts. [start, length] in seconds.
const PARTS = { swish: [0.05, 0.39], note: [0.54, 0.75], coin: [1.39, 0.5], magic: [1.99, 1.2], pop: [3.29, 0.64], win: [4.03, 1.6], cash: [5.73, 1.3] };
type Part = keyof typeof PARTS;
const SAVED = 'offer_sound';

let ctx: AudioContext | null = null, file: Promise<AudioBuffer | null> | null = null, sound: AudioBuffer | null = null;
const playing = new Set<AudioBufferSourceNode>();
let off = false;
try { off = localStorage.getItem(SAVED) === 'off'; } catch { /* private mode */ }

const audio = () => {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  try { return ctx ||= Ctx ? new Ctx() : null; } catch { return null; }
};
/** Fetches the file. Any failure only means silence. */
export function loadSound() {
  const c = audio();
  return file ||= !c ? Promise.resolve(null) : fetch('/titlecard/offer.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject())
    .then(b => new Promise<AudioBuffer>((ok, no) => { c.decodeAudioData(b, ok, no); })).then(b => sound = b).catch(() => { file = null; return null; });
}
/** Browsers keep a page silent until the visitor taps it once. Must run inside that tap. */
export const unlock = () => { const c = audio(); if (c && c.state !== 'running') c.resume().catch(() => {}); };
export const canHear = () => !off && ctx?.state === 'running';
export const isOff = () => off;
export function setOff(v: boolean) {
  off = v;
  try { localStorage.setItem(SAVED, v ? 'off' : 'on'); } catch { /* private mode */ }
  if (v) hush();
}
export function hush() { playing.forEach(s => { try { s.stop(); } catch { /* already over */ } }); playing.clear(); }

function play(part: Part, speed = 1) {
  if (!canHear() || !sound || document.hidden) return;
  const s = ctx!.createBufferSource(), [from, length] = PARTS[part];
  s.buffer = sound; s.playbackRate.value = speed; s.connect(ctx!.destination); s.onended = () => playing.delete(s);
  playing.add(s); s.start(0, from, length);
}

// Nothing hits: a soft swish for a box, then a coin and one note as its price joins the total. The note climbs with
// every box (C E G C), so the adding up can be heard. Magic before the burst, then confetti, a chime and the till.
const UP = [1, 1.26, 1.498, 2];
const cues = (n: number): [at: number, part: Part, speed?: number][] => [
  ...Array.from({ length: n }, (_, i): [number, Part, number?][] => [[0.12 + i * STEP, 'swish'], [1 + i * STEP, 'coin'], [1.03 + i * STEP, 'note', UP[i % 4]]]).flat(),
  [BLAST - 0.75, 'magic'], [BLAST - 0.08, 'pop'], [BLAST + 0.08, 'win'], [BLAST + 0.55, 'cash'],
];
/** Call with the clock of the opening; every sound plays once, when its moment passes. */
export function soundtrack(n: number) {
  const list = cues(n); let last = 0;
  return (t: number) => { for (const [at, part, speed] of list) if (at > last && at <= t && t - at < 0.25) play(part, speed); last = t; };
}
