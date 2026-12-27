import { BLAST, boxPose, CAM, clamp, DEPTH, inOut, out, STEP, turnAt } from './offerPose';

// The light version of the opening, for slow internet and weak phones: the same boxes on the same path, made of plain
// pictures, so it needs no 3D engine and no WebGL.
export interface LiteOptions { stage: HTMLElement; names: string[]; from: number; onTime: (t: number) => void; onFail: () => void }

const load = (src: string) => new Promise<void>((ok, no) => { const i = new Image(); i.onload = () => ok(); i.onerror = no; i.src = src; });

export function startLite({ stage, names, from, onTime, onFail }: LiteOptions) {
  const here = names.map(() => false);
  names.forEach((n, i) => load(`/titlecard/box/${n}.webp`).then(() => { here[i] = true; }, () => { if (!dead) onFail(); }));
  const u = Math.min(stage.clientWidth / 2.75, stage.clientHeight / 1.95), px = (n: number) => `${(n * u).toFixed(2)}px`;
  const el = (css: string, parent: HTMLElement) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;${css}`; parent.appendChild(d); return d; };

  const root = el(`left:50%;top:50%;width:0;height:0;z-index:55;pointer-events:none;perspective:${CAM * u}px`, stage);
  const glow = el(`left:${px(-3)};top:${px(-3)};width:${px(6)};height:${px(6)};opacity:0;background:radial-gradient(closest-side,#fff,#ffb45c 22%,rgba(255,122,26,.35) 50%,transparent)`, root);
  const room = el('left:0;top:0;width:0;height:0;transform-style:preserve-3d', root);
  const face = 'backface-visibility:hidden;background-size:cover;background-color:#1b1715;';
  const boxes = names.map(n => {
    const b = el('left:0;top:0;width:0;height:0;transform-style:preserve-3d;will-change:transform;visibility:hidden', room);
    const flat = `left:${px(-0.5)};top:${px(-0.5)};width:${px(1)};height:${px(1)};`, edge = `left:${px(-DEPTH / 2)};top:${px(-0.5)};width:${px(DEPTH)};height:${px(1)};`;
    const art = `background-image:url(/titlecard/box/${n}.webp);`, side = `background-image:url(/titlecard/box/${n}-side.webp);`;
    el(`${face}${flat}${art}transform:translateZ(${px(DEPTH / 2)})`, b);
    el(`${face}${flat}${art}transform:rotateY(180deg) translateZ(${px(DEPTH / 2)})`, b);
    el(`${face}${edge}${side}transform:rotateY(90deg) translateZ(${px(0.5)})`, b);
    el(`${face}${edge}${side}transform:rotateY(-90deg) translateZ(${px(0.5)})`, b);
    return b;
  });

  let dead = false, raf = 0, t = from, last = 0, popped = from > BLAST, waited = 0;
  const pop = async () => {
    const { default: confetti } = await import('canvas-confetti');
    if (dead) return;
    const r = stage.getBoundingClientRect(), origin = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
    const colors = ['#FF7A1A', '#ffffff', '#FFC53D', '#E5263A', '#FFE3C2'];
    confetti({ particleCount: 130, spread: 360, startVelocity: 34, ticks: 170, gravity: 0.8, origin, colors, zIndex: 56, disableForReducedMotion: true });
  };
  const draw = () => {
    const turn = turnAt(t), edge = innerWidth / 2 / u;
    boxes.forEach((b, i) => {
      const [x, y, z, ry, rx, rz] = boxPose(i, boxes.length, t, turn, edge), k = t < BLAST ? 1 - 0.1 * inOut((t - BLAST + 0.42) / 0.42) : 1;
      b.style.visibility = t > 0.1 + i * STEP ? 'visible' : 'hidden';
      b.style.transform = `translate3d(${px(x)},${px(-y)},${px(z)}) rotateX(${-rx}deg) rotateY(${ry}deg) rotateZ(${-rz}deg) scale3d(${k},${k},${k})`;
    });
    const s = t - BLAST;
    glow.style.opacity = String(s < 0 ? 0.55 * inOut((s + 0.42) / 0.42) : (1 - clamp(s / 0.6)) ** 2);
    glow.style.transform = `scale(${s < 0 ? 0.5 : 0.8 + 2.2 * out(s / 0.4)})`;
  };
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const gap = Math.min(last ? (now - last) / 1000 : 0, 0.1); last = now;
    // Runs as soon as the first box is here. A box that is still on its way holds the clock just before its entry.
    const due = here.findIndex((h, i) => !h && t + gap > 0.1 + i * STEP);
    if (due >= 0) { waited += gap; if (waited > 9) { dead = true; onFail(); } return; }
    t += gap;
    if (!popped && t >= BLAST) { popped = true; pop().catch(() => {}); }
    if (t > BLAST + 6 && stage.getBoundingClientRect().bottom < 0) return;
    draw(); onTime(t);
  };
  draw(); raf = requestAnimationFrame(loop);
  return () => { dead = true; cancelAnimationFrame(raf); root.remove(); };
}
