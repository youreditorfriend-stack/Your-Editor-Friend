import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { addInterest } from '../src/lib/interest';
import { record } from '../src/lib/behaviour';
import type { Work } from '../src/lib/portfolio';

const BACK_KEY = 'yef-hire-at'; // where the visitor was, so the back button from the price returns there
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The edits stand side by side. The middle one plays, and when it ends the next slides in. Touching it opens its price. */
export const WorkStage: React.FC<{ works: Work[]; paused: boolean }> = ({ works, paused }) => {
  const row = useRef<HTMLDivElement>(null), film = useRef<HTMLVideoElement>(null), navigate = useNavigate();
  const n = works.length;
  const [id, setId] = useState(() => { try { return sessionStorage.getItem(BACK_KEY) || ''; } catch { return ''; } });
  const at = Math.max(0, works.findIndex(w => w.id === id)), work = works[at];
  const [pull, setPull] = useState(0); // how far the finger has dragged, in cards
  const [seen, setSeen] = useState(true);
  const byItself = useRef(false), moved = useRef(false), drag = useRef<{ x: number; y: number; t: number } | null>(null);

  const go = useCallback((d: number) => { setPull(0); setId(works[(at + d + n) % n].id); }, [works, at, n]);

  useEffect(() => {
    try { sessionStorage.removeItem(BACK_KEY); } catch { /* private mode */ }
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: .3 });
    io.observe(row.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const v = film.current;
    row.current?.querySelectorAll('video').forEach(o => { if (o !== v) o.pause(); }); // only the middle one plays
    if (seen && !paused && !still()) v?.play().catch(() => { /* the picture stays */ }); else v?.pause();
  }, [work.id, seen, paused]);

  useEffect(() => {
    const chosen = !byItself.current, from = Date.now();
    byItself.current = false;
    return () => {
      const s = Math.min(300, Math.round((Date.now() - from) / 1000));
      if (chosen && s >= 2) { record('work_watch', `${work.id} | ${s}s`); addInterest(`cat:${work.category}`, Math.min(6, s / 5)); }
    };
  }, [work.id]);

  // A sideways turn of a trackpad moves one film.
  useEffect(() => {
    const el = row.current!; let last = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (Math.abs(e.deltaX) < 12 || e.timeStamp - last < 600) return;
      last = e.timeStamp; go(e.deltaX > 0 ? 1 : -1);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [go]);

  const price = () => {
    try { sessionStorage.setItem(BACK_KEY, work.id); } catch { /* private mode */ }
    record('work_open', work.id); addInterest(`cat:${work.category}`, 3);
    navigate(`/prices?v=${work.id}`);
  };
  const ended = () => {
    if (drag.current) { film.current?.play().catch(() => { /* the last picture stays */ }); return; } // a finger is on it
    byItself.current = true; go(1);
  };
  const drop = (e: React.PointerEvent) => {
    const s = drag.current; drag.current = null;
    if (!s) return;
    const x = e.clientX - s.x, fast = Math.abs(x) / Math.max(1, e.timeStamp - s.t) > .35;
    if (Math.abs(x) > 70 || (fast && Math.abs(x) > 24)) go(x < 0 ? 1 : -1); else setPull(0);
  };

  return (
    <section className="st" aria-label="My edits" onKeyDown={e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      <img className="st-back" key={work.id} src={`${work.loop}.jpg`} alt="" />
      <h1>Hire a video editor</h1>
      <div className={`st-row${drag.current ? ' held' : ''}`} ref={row}
        onPointerDown={e => { moved.current = false; drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }}
        onPointerMove={e => {
          const s = drag.current; if (!s) return;
          const x = e.clientX - s.x;
          if (Math.abs(x) > 8 && !moved.current) { moved.current = true; row.current!.setPointerCapture(e.pointerId); }
          if (moved.current) setPull(Math.max(-1, Math.min(1, x / (row.current!.firstElementChild as HTMLElement).offsetWidth)));
        }}
        onPointerUp={drop} onPointerCancel={() => { drag.current = null; setPull(0); }}
        onClickCapture={e => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } }}>
        {works.map((w, i) => {
          const far = ((i - at + n + Math.floor(n / 2)) % n) - Math.floor(n / 2), d = far + pull; // the row is a ring
          if (Math.abs(far) > 3) return null;
          return (
            <button type="button" key={w.id} className="st-card" onClick={() => (far ? go(far) : price())} tabIndex={far ? -1 : 0} aria-hidden={far !== 0} aria-label={`${w.title}, see the price`} draggable={false}
              style={{ '--d': d, '--far': Math.abs(d), zIndex: 9 - Math.round(Math.abs(d)), opacity: Math.abs(far) > 2 ? 0 : 1 } as React.CSSProperties}>
              {Math.abs(far) <= 1
                ? <video ref={far ? undefined : film} src={`${w.loop}.mp4`} poster={`${w.loop}.jpg`} muted playsInline preload={far < 0 ? 'none' : 'auto'} onEnded={far ? undefined : ended} aria-hidden="true" tabIndex={-1} />
                : <img src={`${w.loop}.jpg`} alt="" draggable={false} />}
            </button>
          );
        })}
      </div>
      <p className="st-name" aria-live="off">{work.title}</p>
      <div className="st-foot">
        <button type="button" className="st-arrow" aria-label="Previous video" onClick={() => go(-1)}><ChevronLeft size={24} /></button>
        <button type="button" className="st-want" onClick={price}>See the price <ArrowRight size={20} /></button>
        <button type="button" className="st-arrow" aria-label="Next video" onClick={() => go(1)}><ChevronRight size={24} /></button>
      </div>
    </section>
  );
};
