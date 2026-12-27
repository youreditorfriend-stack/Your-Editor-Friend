import { record } from '../src/lib/behaviour';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { startLite } from './offerLite';
import { hush, isOff, loadSound, soundtrack } from './offerSound';

// The offer opening: live 3D boxes (offerScene.ts) over the page, and under them the price card. The prices are
// normal text that runs on the 3D clock, so they follow the visitor's currency and break exactly with the burst.
export interface OfferCard { key: string; name: string }
interface Props { cards: OfferCard[]; prices: string[]; sums: string[]; offer: string; children: React.ReactNode }

const PAGE_READY = performance.now(); // how long the page itself took to arrive
const STEP = 1150, BLAST = 5900, LENGTH = 8150; // ms, same as offerScene.ts
const COUNT = 980; // when the first price reaches the total
const OUT = 'cubic-bezier(.12,.8,.12,1)';
type Key = [ms: number, frame: Keyframe, ease?: string];

// Same "random" numbers every time, so the break always looks the way it was checked.
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// The total cut into uneven triangles.
const SHARDS = (() => {
  const cols = 7, rows = 2;
  const pt = (c: number, r: number) => [
    (c / cols) * 100 + (c % cols ? (rnd(c * 7 + r * 31) - 0.5) * 9 : 0),
    (r / rows) * 100 + (r % rows ? (rnd(c * 13 + r * 17) - 0.5) * 45 : 0)];
  const out: number[][][] = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const [a, b, d, e] = [pt(c, r), pt(c + 1, r), pt(c, r + 1), pt(c + 1, r + 1)];
    out.push(...((c + r) % 2 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]));
  }
  return out;
})();

/** Slow internet, data saver or no WebGL: the 3D version is not even tried. */
export function needsLite() {
  const net = (navigator as any).connection;
  if (net?.saveData || /2g/.test(net?.effectiveType || '') || PAGE_READY > 6000) return true;
  const phone = navigator as any;
  if ((phone.deviceMemory || 8) <= 3 || (phone.hardwareConcurrency || 8) <= 4) return true;
  try { return !document.createElement('canvas').getContext('webgl2'); } catch { return true; }
}
/** The total at a moment: it counts from one sum to the next while that box's price glides in. */
function counted(sums: string[], ms: number) {
  const num = (s: string) => Number((s.match(/\d[\d.,]*/)?.[0] || '0').replace(/,/g, ''));
  const i = Math.min(sums.length - 1, Math.max(0, Math.floor((ms - COUNT) / STEP)));
  const t = Math.min(Math.max((ms - COUNT - i * STEP) / 480, 0), 1);
  if (t === 1) return sums[i];
  const from = i ? num(sums[i - 1]) : 0, now = from + (num(sums[i]) - from) * (1 - (1 - t) ** 3);
  const digits = sums[i].match(/\.(\d+)/)?.[1].length || 0;
  return sums[i].replace(/\d[\d.,]*/, now.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
}

const fit = (s: string) => `min(${s.length > 5 ? 15 : 22}vw, ${s.length > 5 ? 78 : 112}px)`;

const STAGE = 'h-[clamp(170px,calc(100svh-446px),275px)] sm:h-[340px] lg:h-[min(400px,calc(100svh-450px))]';

export const OfferMotion: React.FC<Props> = ({ cards, prices, sums, offer, children }) => {
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), sum = useRef<HTMLSpanElement>(null);
  const [still, setStill] = useState(false);
  const names = cards.map(c => c.key).join();
  const live = useRef(sums); live.current = sums; // the visitor's currency can arrive while it plays

  useEffect(() => {
    const anims = timeline(root.current!, stage.current!, sums.length);
    const show = (ms: number) => {
      anims.forEach(a => { a.currentTime = Math.min(ms, LENGTH); });
      const text = counted(live.current, ms);
      if (sum.current && sum.current.textContent !== text) sum.current.textContent = text;
    };
    show(0);
    let off = false, started = false, now = 0, by3d = false, lite: (() => void) | undefined, scene: (() => void) | undefined;
    const keys = names.split(','), hear = soundtrack(keys.length);
    const onTime = (t: number) => {
      if (off) return;
      if (!started) { started = true; record('opening_start', (performance.now() / 1000).toFixed(1)); if (!isOff()) loadSound(); }
      if (now < BLAST && t >= BLAST) record('opening_blast', by3d ? '3D' : 'light');
      now = t; show(t * 1000); hear(t);
    };
    // Nobody waits: the light version starts with the page, and 3D takes over in the middle when it is ready.
    // If 3D is too much for the phone, the light one goes on from the same moment. If not even the pictures
    // arrive, one picture with the final price stays.
    const picture = () => { if (off) return; off = true; record('opening_picture'); lite?.(); scene?.(); show(LENGTH); setStill(true); };
    const light = (from: number) => { lite?.(); by3d = false; lite = startLite({ stage: stage.current!, names: keys, from, onTime: t => { if (!by3d) onTime(t); }, onFail: picture }); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) picture();
    else {
      light(0);
      if (!needsLite()) import('./offerScene')
        .then(m => off ? undefined : m.startScene({
          stage: stage.current!, canvas: canvas.current!, names: keys, clock: () => now,
          onTime: t => { if (by3d) onTime(t); },
          onJoin: () => { by3d = true; const old = lite; lite = undefined; setTimeout(() => old?.(), 260); },
          onFail: t => { if (!off && by3d) { if (canvas.current) canvas.current.style.opacity = '0'; light(t); } },
        }))
        .then(s => { if (off) s?.(); else scene = s; })
        .catch(() => {}); // the light version is already running
    }
    return () => { off = true; lite?.(); scene?.(); hush(); anims.forEach(a => a.cancel()); };
  }, [names]);

  const total = sums[sums.length - 1];
  const strike = (k?: string) => <i data-k={k} className="absolute bg-[#FF7A1A]" style={{ left: '-4%', right: '-4%', top: '46%', height: '.11em', transform: 'rotate(-6deg)' }} />;

  return (
    <div ref={root}>
      <div ref={stage} className={`relative -mx-4 sm:mx-0 ${STAGE}`}>
        {still && <img src="/titlecard/offer-2027.webp" alt={`${cards.map(c => c.name).join(', ')} title card boxes`} className="block w-full h-full object-contain" />}
      </div>
      {!still && createPortal(<canvas ref={canvas} aria-hidden className="absolute left-0 top-0 z-[55] pointer-events-none" />, document.body)}

      {/* Each box's own price, small, beside the box, then gliding into the total. Outside the card, so it stays in front of the 3D. */}
      <div aria-hidden className="relative z-[60] h-0 grid justify-items-center pointer-events-none font-extrabold" style={{ letterSpacing: '-.04em', lineHeight: 1, fontSize: 'clamp(21px, 2.4vw, 32px)' }}>
        {prices.map((s, i) => <span key={i} data-k={`p${i}`} className="self-start text-[#FF7A1A] whitespace-nowrap" style={{ gridArea: '1 / 1', opacity: 0 }}>{i ? '+' : ''}{s}</span>)}
      </div>

      <div data-k="card" className="relative rounded-2xl bg-[#161616] p-2.5 lg:p-3">
        <div className="absolute inset-0 rounded-2xl overflow-hidden"><div data-k="fill" className="absolute inset-0 bg-[#FF7A1A]" /></div>
        <div className="relative grid place-items-center font-extrabold pt-1 pb-2.5" style={{ letterSpacing: '-.055em', lineHeight: 0.86 }}>
          <span className="grid text-white" style={{ gridArea: '1 / 1', fontSize: fit(total) }}>
            <span data-k="whole" className="grid" style={{ gridArea: '1 / 1' }}>
              <span className="relative text-center tabular-nums"><span ref={sum}>{total}</span>{strike('line')}</span>
            </span>
            {SHARDS.map((p, i) => (
              <span key={i} data-k={`h${i}`} aria-hidden className="relative z-10 text-center pointer-events-none" style={{ gridArea: '1 / 1', clipPath: `polygon(${p.map(([x, y]) => `${x}% ${y}%`).join(',')})` }}>
                <span className="relative inline-block">{total}{strike()}</span>
              </span>
            ))}
          </span>
          <span data-k="offer" className="flex items-center gap-3 lg:gap-4 text-black" style={{ gridArea: '1 / 1' }}>
            <b className="font-extrabold" style={{ fontSize: fit(offer) }}>{offer}</b>
            <span className="text-left leading-[1.1] tracking-tight">
              <s className="block text-[22px] lg:text-[28px] decoration-[3px]">{total}</s>
              <span className="block text-[14px] lg:text-[17px] font-bold mt-0.5">for all {cards.length}</span>
            </span>
          </span>
        </div>
        <div className="relative">{children}</div>
      </div>
    </div>
  );
};

function timeline(el: HTMLElement, stage: HTMLElement, n: number) {
  const anims: Animation[] = [];
  const play = (k: string, keys: Key[]) => {
    const all: Key[] = [[0, keys[0][1], 'linear'], ...keys, [LENGTH, keys[keys.length - 1][1]]];
    const a = el.querySelector(`[data-k="${k}"]`)!.animate(all.map(([t, f, e]) => ({ ...f, offset: t / LENGTH, easing: e || OUT })), { duration: LENGTH, fill: 'both' });
    a.pause();
    anims.push(a);
  };
  // Beside the box, in the free space, so the art stays visible (same scale as size() in offerScene.ts).
  const w = stage.clientWidth, h = stage.clientHeight, u = Math.min(w / 2.75, h / 1.95);
  const x = Math.min(u * 1.12 + 46, w / 2 - 44), y = -h * 0.5;
  for (let i = 0; i < n; i++) {
    const land = 100 + i * STEP;
    const keys: Key[] = [[land + 240, { transform: `translate(${x}px,${y + 14}px)`, opacity: 0 }], [land + 520, { transform: `translate(${x}px,${y}px)`, opacity: 1 }, 'linear']];
    // One soft curve down into the total: slow start, fading as it goes in.
    for (let k = 1; k <= 14; k++) {
      const t = k / 14, e = t * t * (3 - 2 * t);
      keys.push([land + 580 + 460 * t, { transform: `translate(${x * (1 - e * e)}px,${y + (30 - y) * e}px) scale(${1 - 0.35 * e})`, opacity: 1 - Math.max(0, (t - 0.65) / 0.35) }, 'linear']);
    }
    play(`p${i}`, keys);
  }
  play('line', [[BLAST - 850, { transform: 'rotate(-6deg) scaleX(0)' }], [BLAST - 500, { transform: 'rotate(-6deg) scaleX(1)' }]]);
  // It squeezes with the boxes, then breaks with them and flies over the page.
  play('whole', [[BLAST - 420, { transform: 'scale(1)', opacity: 1 }, 'cubic-bezier(.6,0,.9,.4)'], [BLAST - 1, { transform: 'scale(.86)', opacity: 1 }, 'steps(1,start)'], [BLAST, { transform: 'scale(.86)', opacity: 0 }]]);
  SHARDS.forEach((p, i) => {
    const cx = (p[0][0] + p[1][0] + p[2][0]) / 3 - 50;
    const dx = cx * (0.6 + rnd(i) * 0.9), dy = -12 - rnd(i + 9) * 38, turn = (rnd(i + 20) - 0.5) * 700;
    play(`h${i}`, [
      [BLAST - 1, { transform: 'scale(.86)', opacity: 0 }, 'steps(1,start)'],
      [BLAST, { transform: 'translate(0,0) rotate3d(1,1,1,0deg) scale(.86)', opacity: 1 }, 'cubic-bezier(.1,.7,.4,1)'],
      [BLAST + 480, { transform: `translate(${dx}vmin,${dy}svh) rotate3d(1,.6,.4,${turn}deg) scale(${1 + rnd(i + 4) * 0.8})`, opacity: 1 }, 'cubic-bezier(.5,0,.9,.6)'],
      [BLAST + 1500, { transform: `translate(${dx * 1.3}vmin,60svh) rotate3d(1,.6,.4,${turn * 2.4}deg) scale(1)`, opacity: 0 }],
    ]);
  });
  // The card floods with orange and the price lands on it, big to small.
  play('fill', [[BLAST, { clipPath: 'circle(0% at 50% 30%)' }], [BLAST + 520, { clipPath: 'circle(120% at 50% 30%)' }]]);
  play('offer', [[BLAST + 60, { transform: 'scale(2.6)', opacity: 0, filter: 'blur(14px)' }], [BLAST + 200, { opacity: 1 }], [BLAST + 620, { transform: 'none', opacity: 1, filter: 'blur(0)' }]]);
  // The hit shakes the card for a moment.
  play('card', [[BLAST, { transform: 'none' }, 'linear'], ...[[-7, 5], [6, -4], [-4, 3], [3, -2]].map(([x, y], i): Key => [BLAST + 45 * (i + 1), { transform: `translate(${x}px,${y}px)` }, 'linear']), [BLAST + 260, { transform: 'none' }]]);
  return anims;
}
