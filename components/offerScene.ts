import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BLAST, boxPose, CAM, clamp, DEPTH, inOut, out, rad, rnd, STEP, turnAt } from './offerPose';

// The offer opening, drawn live on one see-through canvas that covers the whole first screen, so boxes and
// confetti move over the page itself. Units: a box is 1 x 1. Times are seconds.
const CONFETTI = 380, SPARKS = 90;

export interface SceneOptions { stage: HTMLElement; canvas: HTMLCanvasElement; names: string[]; onTime: (t: number) => void; onFail: (t: number) => void; clock: () => number; onJoin: () => void }

export async function startScene({ stage, canvas, names, onTime, onFail, clock, onJoin }: SceneOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  let dead = false, raf = 0, busy = false, t = 0;
  const bin: { dispose(): void }[] = [renderer];
  const keep = <T extends { dispose(): void }>(x: T) => { bin.push(x); return x; };
  const stop = () => { dead = true; cancelAnimationFrame(raf); removeEventListener('resize', size); canvas.removeEventListener('webglcontextlost', lost); if (!busy) bin.forEach(b => b.dispose()); };
  const lost = () => { stop(); onFail(t); };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.z = CAM;
  const pm = keep(new THREE.PMREMGenerator(renderer));
  scene.environment = keep(pm.fromScene(new RoomEnvironment(), 0.03)).texture;
  scene.environmentIntensity = 0.62;
  const light = (color: number, power: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
  light(0xffffff, 1.5, -2.5, 3, 5); light(0xffa66b, 1.5, 5, 1, 1.5); light(0xff7a1a, 2.2, -4, 2, -3);
  const flash = new THREE.PointLight(0xffa040, 0, 0, 1.2); flash.position.set(0, 0, 2.4); scene.add(flash);

  // Boxes
  const loader = new THREE.TextureLoader();
  const picture = async (src: string) => { const t = keep(await loader.loadAsync(src)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const prints = await Promise.all(names.map(n => Promise.all([picture(`/titlecard/box/${n}.webp`), picture(`/titlecard/box/${n}-side.webp`)])))
    .catch(e => { stop(); throw e; });
  // Starting 3D stops the picture for a moment. That is not seen before the second box; later the light version just goes on.
  if (clock() > 1.1) stop();
  if (dead) return stop;
  const card = (map: THREE.Texture | null, color = 0xffffff) => keep(new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.22 }));
  const shape = keep(new RoundedBoxGeometry(1, 1, DEPTH, 3, 0.012));
  const dark = card(null, 0x14110f);
  const boxes = prints.map(([front, side]) => { const s = card(side), f = card(front); const m = new THREE.Mesh(shape, [s, s, dark, dark, f, f]); scene.add(m); return m; });

  // Confetti: slightly folded paper, so it catches the light as it tumbles.
  const paper = keep(new THREE.PlaneGeometry(1, 1, 2, 1));
  const pos = paper.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.abs(pos.getX(i)) * 0.35);
  paper.computeVertexNormals();
  const confetti = new THREE.InstancedMesh(paper, keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.45 })), CONFETTI);
  const colours = [0xff7a1a, 0xffffff, 0xffc53d, 0xe5263a, 0xff7a1a, 0xffe3c2].map(c => new THREE.Color(c));
  for (let i = 0; i < CONFETTI; i++) confetti.setColorAt(i, colours[i % colours.length]);
  const glow = (color: number) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  const sparkMat = glow(0xffa53d), ringMat = glow(0xff9a3d), burstMat = glow(0xffffff);
  const sparks = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), sparkMat, SPARKS);
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.93, 1, 96)), ringMat);
  const dot = document.createElement('canvas'); dot.width = dot.height = 128;
  const g = dot.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#ffe2b0'); gr.addColorStop(0.45, 'rgba(255,122,26,.45)'); gr.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); burstMat.map = keep(new THREE.CanvasTexture(dot));
  const burst = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), burstMat);
  for (const m of [confetti, sparks, ring, burst]) { m.frustumCulled = false; scene.add(m); }
  keep(confetti); keep(sparks);

  // 1 unit = u pixels on the plane of the stage; the camera looks straight at the stage wherever it is.
  let page = { l: 0, r: 0, t: 0, b: 0 }, wide = 0, ratio = Math.min(devicePixelRatio || 1, 2);
  function size() {
    const w = document.documentElement.clientWidth;
    if (w === wide) return; // the phone's address bar only changes the height
    wide = w;
    const h = Math.max(innerHeight, 480) + 90, s = stage.getBoundingClientRect(), u = Math.min(s.width / 2.75, s.height / 1.95);
    const cx = s.left + s.width / 2, cy = s.top + scrollY + s.height / 2;
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    page = { l: -cx / u, r: (w - cx) / u, t: cy / u, b: -(h - cy) / u };
    const k = 0.1 / CAM;
    camera.projectionMatrix.makePerspective(page.l * k, page.r * k, page.t * k, page.b * k, 0.1, 40);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  size(); addEventListener('resize', size);

  const o = new THREE.Object3D();
  function draw(t: number, turn: number) {
    boxes.forEach((b, i) => {
      const [x, y, z, ry, rx, rz] = boxPose(i, boxes.length, t, turn, Math.max(-page.l, page.r));
      b.position.set(x, y, z); b.rotation.set(rx * rad, ry * rad, rz * rad);
      b.visible = t > 0.1 + i * STEP; b.scale.setScalar(t < BLAST ? 1 - 0.1 * inOut((t - BLAST + 0.42) / 0.42) : 1);
    });
    const s = t - BLAST, on = s >= 0;
    flash.intensity = on ? 24 * Math.exp(-s * 6) : 9 * inOut((s + 0.42) / 0.42);
    burst.visible = s > -0.3 && s < 0.7; ring.visible = on && s < 0.8; sparks.visible = on && s < 0.8; confetti.visible = on && s < 6;
    const far = Math.max(-page.l, page.r, page.t, -page.b);
    if (burst.visible) { burst.position.set(0, 0, on ? -1.6 : 1.6); burst.scale.setScalar(on ? 3 + far * 2.6 * out(s / 0.3) : 1.4 * inOut((s + 0.3) / 0.3)); burstMat.opacity = on ? (1 - clamp(s / 0.6)) ** 2.4 : 0.8 * inOut((s + 0.3) / 0.3); }
    if (ring.visible) { ring.scale.setScalar(0.3 + far * 1.3 * out(s / 0.8, 3)); ringMat.opacity = 0.75 * (1 - clamp(s / 0.8)) ** 1.5; }
    if (sparks.visible) {
      for (let i = 0; i < SPARKS; i++) {
        const a = rnd(i) * Math.PI * 2, life = 0.35 + rnd(i + 7) * 0.45, k = clamp(s / life), r = (0.35 + rnd(i + 3) * 0.75) * far * out(k, 3);
        o.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.8); o.rotation.set(0, 0, a); o.scale.set((0.1 + rnd(i + 5) * 0.5) * (1 - k) + 1e-4, k < 1 ? 0.012 + rnd(i + 11) * 0.012 : 0, 1);
        o.updateMatrix(); sparks.setMatrixAt(i, o.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    if (confetti.visible) {
      for (let i = 0; i < CONFETTI; i++) {
        // Shot to a random place on the page, stopped by the air, then falling out of the screen.
        const d = 2.6 + rnd(i + 1) * 1.8, e = (1 - Math.exp(-d * s)), ease = s - e / d, near = rnd(i + 2) ** 3 * 2.6;
        const tx = page.l * 1.1 + rnd(i + 31) * (page.r - page.l) * 1.1, ty = page.b * 0.55 + rnd(i + 47) * (page.t * 1.25 - page.b * 0.55);
        const sway = Math.sin(s * (2 + rnd(i + 8) * 2) + i) * 0.1 * clamp(s), fall = 1.1 + rnd(i + 61) * 1.1;
        o.position.set(tx * e + sway, ty * e - fall * ease, near * e);
        o.rotation.set(rnd(i + 71) * 6 + s * (3 + rnd(i + 5) * 9), rnd(i + 81) * 6 + s * (2 + rnd(i + 6) * 6), rnd(i + 91) * 6 + s * 2);
        const big = 0.05 + rnd(i + 12) * 0.055; o.scale.set(big, big * (0.45 + rnd(i + 13) * 0.4), big);
        o.updateMatrix(); confetti.setMatrixAt(i, o.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  // Everything is drawn once out of sight first: phones would otherwise stop for a moment at the burst.
  canvas.style.opacity = '0';
  busy = true; // three still asks for the programs while it compiles, so nothing is thrown away meanwhile
  await renderer.compileAsync(scene, camera);
  busy = false;
  if (dead) { stop(); return stop; }
  // One heavy thing per frame, so the light version that is playing meanwhile does not stop.
  const frame = () => new Promise(r => requestAnimationFrame(r));
  for (const m of new Set(boxes.flatMap(b => b.material as THREE.MeshPhysicalMaterial[]))) if (m.map) { renderer.initTexture(m.map); await frame(); }
  draw(BLAST + 0.1, 0); await frame(); draw(4.2, 0); await frame();
  if (dead) { stop(); return stop; }
  t = clock();
  if (t > BLAST - 0.5) { stop(); return stop; } // too late to change, the light version finishes the story
  draw(t, 0); onJoin();
  canvas.style.transition = 'opacity .2s linear'; canvas.style.opacity = '1';

  let last = 0, slow = 0, crawl = 0;
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const gap = last ? (now - last) / 1000 : 0; last = now;
    t += Math.min(gap, 0.05); // a hiccup pauses the story, it never skips a part of it
    if (gap > 0.03 && gap < 0.3 && t < BLAST && ++slow === 24 && ratio > 1) { ratio = 1; wide = 0; size(); }
    // Still under 16 pictures a second: too much for this phone, the light version goes on from here.
    if (gap > 0.06 && gap < 0.5 && t < BLAST && ++crawl === 14) { lost(); return; }
    if (t > BLAST + 6 && scrollY > canvas.offsetHeight) return;
    draw(t, turnAt(t)); onTime(t);
  };
  raf = requestAnimationFrame(loop);
  if (import.meta.env.DEV) (window as any).offerSeek = (x: number) => { cancelAnimationFrame(raf); draw(x, turnAt(x)); onTime(x); };
  return stop;
}
