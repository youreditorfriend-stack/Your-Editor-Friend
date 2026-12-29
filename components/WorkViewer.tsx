import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MessageCircle, Minus, Plus, Share2, Volume2, VolumeX, X } from 'lucide-react';
import { getWhatsAppLink } from '../src/lib/site';
import { loadRazorpay } from '../src/lib/purchase';
import { record } from '../src/lib/behaviour';
import { addInterest } from '../src/lib/interest';
import { eachPrice, whatsappText, Work, workLink, WorkPrice } from '../src/lib/portfolio';
import { DEALS, FULL_PAY_EXTRA, KINDS, Market, marketFor, money, quote } from '../src/lib/prices';

const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const embed = (id: string, sound: boolean, loop = true) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=${sound ? 0 : 1}${loop ? `&loop=1&playlist=${id}` : ''}&controls=${sound ? 1 : 0}&rel=0&playsinline=1&enablejsapi=1`;

export const Thumb: React.FC<{ work: Work }> = ({ work }) => work.loop ? <img src={`${work.loop}.jpg`} alt="" /> : (
  <img
    src={`https://i.ytimg.com/vi/${work.id}/${work.wide ? 'maxresdefault' : 'oardefault'}.jpg`}
    alt=""
    loading="lazy"
    onError={e => {
      const img = e.currentTarget;
      if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = `https://i.ytimg.com/vi/${work.id}/hqdefault.jpg`; }
    }}
  />
);

/** One video with its price. Swipe on a phone, or the arrows on a computer, brings the next video and its own price. */
export const WorkViewer: React.FC<{
  works: Work[]; work: Work; prices: Record<string, WorkPrice>; market: Market | null; startCount: number; onShow: (w: Work) => void; onClose: () => void;
}> = ({ works, work, prices, market, startCount, onShow, onClose }) => {
  const price = prices[work.id];
  const at = works.findIndex(w => w.id === work.id);
  const [dir, setDir] = useState(0);
  const [sound, setSound] = useState(!TOUCH);
  const frame = useRef<HTMLIFrameElement>(null), film = useRef<HTMLVideoElement>(null);
  const [count, setCount] = useState(startCount);
  const [pay, setPay] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [paid, setPaid] = useState<{ booking: string; paid: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [payFull, setPayFull] = useState(false);
  const pack = !KINDS[price?.kind || '']?.noPack; // some kinds have no discount for many videos
  const full = payFull && pack && count >= DEALS[0].min;
  const q = price && market ? quote(eachPrice(price, market), count, full, price.kind) : null;
  const cash = (n: number) => money(n, market?.currency || 'INR');
  const canPay = !!q && !!price?.exact && market?.currency === 'INR'; // foreign cards are not switched on yet
  const next = pack ? DEALS.find(t => count < t.min) : undefined;
  const picks = [1, ...DEALS.map(t => t.min)];
  const kind = price?.kind ? KINDS[price.kind] : undefined;

  // The next video in either direction; after the last one the first comes again.
  const go = useCallback((d: number) => {
    if (works.length < 2 || pay === 'busy' || paid) return; // a payment number must not slide away
    setDir(d);
    onShow(works[(Math.max(at, 0) + d + works.length) % works.length]);
  }, [works, at, pay, paid, onShow]);
  const goRef = useRef(go); goRef.current = go;

  // When a film ends the next one slides in. Not while somebody is busy with the price of this one: then it plays again.
  const busy = useRef(false), auto = useRef(false);
  const ended = () => {
    if (works.length < 2 || busy.current || pay === 'busy' || paid || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      player('playVideo'); film.current?.play().catch(() => { /* the last picture stays */ });
      return;
    }
    auto.current = true; go(1);
  };
  const endedRef = useRef(ended); endedRef.current = ended;
  useEffect(() => {
    if (!work.yt) return;
    let done = false;
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      let m: any; try { m = JSON.parse(e.data); } catch { return; }
      const state = m?.event === 'onStateChange' ? m.info : m?.info?.playerState;
      if (state === 1) done = false;
      if (state === 0 && !done) { done = true; endedRef.current(); }
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [work.id]);

  // A new video starts clean. The number of videos chosen stays, so its price can be compared at once.
  useEffect(() => {
    setPay('idle'); setPaid(null); setCopied(false);
    // A film that came by itself is not something the visitor chose.
    const chosen = !auto.current; auto.current = false; busy.current = false;
    if (chosen) record('work_open', work.id);
    const from = Date.now();
    return () => {
      const s = Math.min(300, Math.round((Date.now() - from) / 1000));
      if (s < 2) return;
      record('work_watch', `${work.id} | ${s}s`);
      if (chosen) addInterest(`cat:${work.category}`, Math.min(6, s / 5));
    };
  }, [work.id]);

  const player = (func: string) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  const toggleSound = () => {
    const on = !sound; setSound(on);
    player(on ? 'unMute' : 'mute'); if (on) player('playVideo');
    if (film.current) film.current.muted = !on;
  };

  // Finger on the video: any direction. On the price: only sideways, so it still scrolls.
  const start = useRef<{ x: number; y: number } | null>(null);
  const swipe = (free: boolean) => ({
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType !== 'mouse') start.current = { x: e.clientX, y: e.clientY }; },
    onPointerCancel: () => { start.current = null; },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current; start.current = null;
      if (!s) return;
      const x = e.clientX - s.x, y = e.clientY - s.y, side = Math.abs(x) > Math.abs(y);
      if (side ? Math.abs(x) > 45 : free && Math.abs(y) > 45) go((side ? x : y) < 0 ? 1 : -1);
      else if (free && Math.hypot(x, y) < 10) toggleSound();
    },
  });
  const wheelAt = useRef(0);
  const wheel = (e: React.WheelEvent) => {
    if ((e.target as Element).closest('.pf-ask') || Math.abs(e.deltaY) < 20 || Date.now() - wheelAt.current < 700) return;
    wheelAt.current = Date.now(); go(e.deltaY > 0 ? 1 : -1);
  };

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); goRef.current(1); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); goRef.current(-1); }
      if (e.key !== 'Tab') return;
      const f = boxRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]');
      if (!f?.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = ''; before?.focus?.(); };
  }, [onClose]);

  // The server works the price out again from the saved prices, so the amount
  // charged never depends on what this page says.
  const book = async () => {
    setPay('busy');
    record('work_ask', work.id);
    try {
      const res = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workId: work.id, count, payFull: full }),
      });
      if (!res.ok) throw new Error(`order ${res.status}`);
      const order = await res.json();
      if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Razorpay did not load');
      new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: 'INR',
        name: 'Your Editor Friend',
        description: `${count} x ${work.title}, ${full ? 'full payment' : '50% advance'}`,
        theme: { color: '#FF7A1A' },
        modal: { ondismiss: () => setPay(p => (p === 'busy' ? 'idle' : p)) },
        handler: async (r: any) => {
          const done = await fetch('/api/book', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
          }).catch(() => null);
          setPay('idle');
          // The money has left the client either way, so always show the payment number.
          setPaid({ booking: done?.ok ? r.razorpay_order_id : `${r.razorpay_payment_id} (not confirmed yet)`, paid: Math.round(order.amount / 100) });
        },
      }).open();
    } catch (e) {
      console.error('Booking failed:', e);
      setPay('failed');
    }
  };

  const share = async () => {
    const url = `${workLink(work.id)}${count > 1 ? `&n=${count}` : ''}`;
    try {
      if (navigator.share) { await navigator.share({ title: work.title, url }); return; }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* visitor closed the share menu */ }
  };

  return (
    <div className="pf-viewer" role="dialog" aria-modal="true" aria-label={work.title} ref={boxRef} onWheel={wheel} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <button type="button" className="pf-close" onClick={onClose} ref={closeRef} aria-label="Close"><X size={22} /></button>
      <div className={`pf-screen ${work.wide ? 'wide' : 'tall'}`}>
        <div className="pf-slide" key={work.id} style={{ '--from': dir * 100 + '%' } as React.CSSProperties}>
          <Thumb work={work} />
          {work.yt
            ? <iframe ref={frame} src={embed(work.yt, !TOUCH, false)} title={work.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
                onLoad={() => { frame.current?.contentWindow?.postMessage('{"event":"listening"}', '*'); if (TOUCH && sound) player('unMute'); }} />
            : <video ref={film} src={`${work.loop}.mp4`} poster={`${work.loop}.jpg`} autoPlay muted playsInline onEnded={ended} />}
        </div>
        {(TOUCH || !work.yt) && <div className="pf-swipe" {...swipe(true)} />}
        {TOUCH && work.yt && <span className="pf-sound" aria-hidden="true">{sound ? <Volume2 size={16} /> : <><VolumeX size={16} /> Tap for sound</>}</span>}
        {works.length > 1 && (
          <div className="pf-move">
            <button type="button" aria-label="Previous video" onClick={() => go(-1)}><ChevronUp size={22} /></button>
            <span>{at + 1} / {works.length}</span>
            <button type="button" aria-label="Next video" onClick={() => go(1)}><ChevronDown size={22} /></button>
          </div>
        )}
      </div>
      {paid ? (
        <div className="pf-ask" role="status">
          <h2>Booked.</h2>
          <p className="pf-paid">{money(paid.paid, 'INR')} received. Send me your footage on WhatsApp and I start.</p>
          <a className="pf-go" href={getWhatsAppLink(`Hi Janish, I paid ${money(paid.paid, 'INR')} on the website.\n${count} x ${work.title}\n${workLink(work.id)}\nBooking: ${paid.booking}\n\nHere is my footage:`)} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={20} /> Send my footage
          </a>
          <p className="pf-ref-no">Booking {paid.booking}</p>
        </div>
      ) : (
      <div className="pf-ask" onClickCapture={() => { busy.current = true; }} onScroll={() => { busy.current = true; }} {...swipe(false)}>
        <p className="pf-what">{work.category}</p>
        <h2 aria-live="polite">{work.title}</h2>
        {price && !market ? (
          <div className="pf-total"><p className="pf-sum words">Loading price…</p></div>
        ) : price && q ? (
            <div className="pf-total" aria-live="polite">
              <p className="pf-sum">{!price.exact && <small>from</small>}{cash(q.total)}{q.saved > 0 && <s>{cash(q.full)}</s>}</p>
              <p>
                {kind ? kind.name : 'Price for a video like this'}
                {count > 1 && `, ${cash(Math.round(q.total / count))} each`}
                {kind && `. ${kind.what}`}
                {!price.exact && ' Final price depends on your video.'}
              </p>
              {q.saved > 0 ? <p className="pf-deal">You save {cash(q.saved)}</p>
                : next && <p className="pf-deal">{next.percent}% off when you order {next.min} or more</p>}
            </div>
        ) : (
          <div className="pf-total">
            <p className="pf-sum words">Made to order</p>
            <p>Send this on WhatsApp and I will reply with the price for {count === 1 ? 'your video' : `your ${count} videos`}.</p>
          </div>
        )}
        <p className="pf-label" id="pf-count">How many videos?</p>
        <div className="pf-count" role="group" aria-labelledby="pf-count">
          {picks.map(n => (
            <button type="button" key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>
          ))}
          <span className="pf-step">
            <button type="button" aria-label="One less" disabled={count <= 1} onClick={() => setCount(c => Math.max(1, c - 1))}><Minus size={18} /></button>
            <output aria-live="polite">{count}</output>
            <button type="button" aria-label="One more" disabled={count >= 60} onClick={() => setCount(c => Math.min(60, c + 1))}><Plus size={18} /></button>
          </span>
        </div>
        {q && pack && count >= DEALS[0].min && (
          <div className="pf-how" role="group" aria-label="How do you want to pay?">
            <button type="button" aria-pressed={!payFull} onClick={() => setPayFull(false)}>Half now<small>{q.percent - (payFull ? FULL_PAY_EXTRA : 0)}% off</small></button>
            <button type="button" aria-pressed={payFull} onClick={() => setPayFull(true)}>All now<small>{q.percent + (payFull ? 0 : FULL_PAY_EXTRA)}% off</small></button>
          </div>
        )}
        {canPay && q && (
          <button type="button" className="pf-pay" onClick={book} disabled={pay === 'busy'}>
            {pay === 'busy' ? 'Opening payment…' : `Book now with ${cash(q.now)}`}
            <small>{full ? 'Full payment, nothing left to pay' : '50% now, the rest on delivery'}</small>
          </button>
        )}
        {pay === 'failed' && <p className="pf-err" role="alert">Payment did not open. Book on WhatsApp and I will send you a payment link.</p>}
        <a className={canPay ? 'pf-go second' : 'pf-go'} href={getWhatsAppLink(whatsappText(work, count, market ? price : undefined, market || marketFor('IN'), full))} target="_blank" rel="noopener noreferrer" onClick={() => record('work_ask', work.id)}>
          <MessageCircle size={20} /> {canPay ? 'Talk on WhatsApp first' : q ? 'Book on WhatsApp' : 'Get my price on WhatsApp'}
        </a>
        <button type="button" className="pf-share" onClick={share}><Share2 size={17} /> {copied ? 'Link copied' : 'Share this video'}</button>
      </div>
      )}
    </div>
  );
};
