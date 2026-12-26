import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { MessageCircle, Minus, Play, Plus, Share2, X } from 'lucide-react';
import { useDetailContext } from '../components/Layout';
import { getWhatsAppLink } from '../src/lib/site';
import { openWhatsApp } from '../src/lib/lead';
import { loadRazorpay } from '../src/lib/purchase';
import { db } from '../src/firebase';
import { eachPrice, parsePortfolio, PortfolioData, whatsappText, Work, workLink, WorkPrice } from '../src/lib/portfolio';
import { DEALS, FULL_PAY_EXTRA, KINDS, Market, marketFor, money, quote, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

const LAST_KEY = 'yef-last-work';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const embed = (id: string, sound: boolean) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=${sound ? 0 : 1}&loop=1&playlist=${id}&controls=${sound ? 1 : 0}&rel=0&playsinline=1`;

function usePortfolio() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    getDoc(doc(db, 'portfolio', 'data'))
      .then(s => { if (on) (s.exists() ? setData(parsePortfolio(s.data())) : setFailed(true)); })
      .catch(e => { console.error('Failed to load portfolio:', e); if (on) setFailed(true); });
    return () => { on = false; };
  }, []);
  return { data, failed };
}

const Thumb: React.FC<{ work: Work }> = ({ work }) => work.loop ? <img src={`${work.loop}.jpg`} alt="" /> : (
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

// A newest work: its own small file, so every one on the screen can move at once.
const LoopCard: React.FC<{ work: Work; paused: boolean; onOpen: (w: Work) => void }> = ({ work, paused, onOpen }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { v?.pause(); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [paused]);
  return (
    <button type="button" className={`pf-card ${work.wide ? 'wide' : 'tall'}`} onClick={() => onOpen(work)}>
      <video ref={ref} src={`${work.loop}.mp4`} poster={`${work.loop}.jpg`} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />
      <span className="pf-shade" />
      <span className="pf-name">{work.title}</span>
    </button>
  );
};

// Older works play from YouTube, one at a time, so a phone never runs a wall of players.
const Card: React.FC<{ work: Work; slot: string; live: boolean; onOpen: (w: Work) => void }> = ({ work, slot, live, onOpen }) => (
  <button type="button" className={`pf-card ${work.wide ? 'wide' : 'tall'}`} data-slot={slot} onClick={() => onOpen(work)}>
    <Thumb work={work} />
    {live && <iframe src={embed(work.id, false)} title="" tabIndex={-1} aria-hidden="true" allow="autoplay; encrypted-media" />}
    <span className="pf-shade" />
    <span className="pf-play" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
    <span className="pf-name">{work.title}</span>
  </button>
);

// The card nearest the middle of the screen plays once scrolling stops.
function useLiveCard(root: React.RefObject<HTMLDivElement | null>, paused: boolean, deps: unknown) {
  const [live, setLive] = useState('');
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setLive(''); return; }
    let timer = 0;
    const pick = () => {
      const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      let best = '', dist = Infinity;
      root.current?.querySelectorAll<HTMLElement>('[data-slot]').forEach(el => {
        const r = el.getBoundingClientRect();
        const seenX = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
        const seenY = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 90);
        if (seenX < r.width * 0.8 || seenY < r.height * 0.55) return;
        const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
        if (d < dist) { dist = d; best = el.dataset.slot || ''; }
      });
      setLive(best);
    };
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(pick, 450); };
    const over = (e: Event) => {
      const el = (e.target as HTMLElement).closest?.<HTMLElement>('[data-slot]');
      if (el && window.matchMedia('(hover: hover)').matches) { window.clearTimeout(timer); setLive(el.dataset.slot || ''); }
    };
    const node = root.current;
    later();
    document.addEventListener('scroll', later, { capture: true, passive: true });
    window.addEventListener('resize', later);
    node?.addEventListener('mouseover', over);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('scroll', later, { capture: true });
      window.removeEventListener('resize', later);
      node?.removeEventListener('mouseover', over);
    };
  }, [root, paused, deps]);
  return live;
}

const Viewer: React.FC<{ work: Work; price?: WorkPrice; market: Market | null; startCount: number; onClose: () => void }> = ({ work, price, market, startCount, onClose }) => {
  const [count, setCount] = useState(startCount);
  const [pay, setPay] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [paid, setPaid] = useState<{ booking: string; paid: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [payFull, setPayFull] = useState(false);
  const full = payFull && count >= DEALS[0].min;
  const q = price && market ? quote(eachPrice(price, market), count, full) : null;
  const cash = (n: number) => money(n, market?.currency || 'INR');
  const canPay = !!q && !!price?.exact && market?.currency === 'INR'; // foreign cards are not switched on yet
  const next = DEALS.find(t => count < t.min);
  const picks = [1, ...DEALS.map(t => t.min)];
  const kind = price?.kind ? KINDS[price.kind] : undefined;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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
    <div className="pf-viewer" role="dialog" aria-modal="true" aria-label={work.title} ref={boxRef} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <button type="button" className="pf-close" onClick={onClose} ref={closeRef} aria-label="Close"><X size={22} /></button>
      <div className={`pf-screen ${work.wide ? 'wide' : 'tall'}`}>
        <Thumb work={work} />
        {work.yt
          ? <iframe src={embed(work.yt, true)} title={work.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          : <video src={`${work.loop}.mp4`} poster={`${work.loop}.jpg`} autoPlay muted loop playsInline />}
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
      <div className="pf-ask">
        <p className="pf-what">{work.title}</p>
        <h2>Want one like this?</h2>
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
        {price && !market ? (
          <div className="pf-total"><p className="pf-sum words">Loading price…</p></div>
        ) : price && q ? (
          <>
            {count >= DEALS[0].min && (
              <div className="pf-how" role="group" aria-label="How do you want to pay?">
                <button type="button" aria-pressed={!payFull} onClick={() => setPayFull(false)}>Half now<small>{q.percent - (payFull ? FULL_PAY_EXTRA : 0)}% off</small></button>
                <button type="button" aria-pressed={payFull} onClick={() => setPayFull(true)}>All now<small>{q.percent + (payFull ? 0 : FULL_PAY_EXTRA)}% off</small></button>
              </div>
            )}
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
          </>
        ) : (
          <div className="pf-total">
            <p className="pf-sum words">Made to order</p>
            <p>Send this on WhatsApp and I will reply with the price for {count === 1 ? 'your video' : `your ${count} videos`}.</p>
          </div>
        )}
        {canPay && q && (
          <button type="button" className="pf-pay" onClick={book} disabled={pay === 'busy'}>
            {pay === 'busy' ? 'Opening payment…' : `Book now with ${cash(q.now)}`}
            <small>{full ? 'Full payment, nothing left to pay' : '50% now, the rest on delivery'}</small>
          </button>
        )}
        {pay === 'failed' && <p className="pf-err" role="alert">Payment did not open. Book on WhatsApp and I will send you a payment link.</p>}
        <a className={canPay ? 'pf-go second' : 'pf-go'} href={getWhatsAppLink(whatsappText(work, count, market ? price : undefined, market || marketFor('IN'), full))} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={20} /> {canPay ? 'Talk on WhatsApp first' : q ? 'Book on WhatsApp' : 'Get my price on WhatsApp'}
        </a>
        <button type="button" className="pf-share" onClick={share}><Share2 size={17} /> {copied ? 'Link copied' : 'Share this video'}</button>
      </div>
      )}
    </div>
  );
};

export const PortfolioPage: React.FC = () => {
  const { data, failed } = usePortfolio();
  const layout = useDetailContext();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('All');
  const [market, setMarket] = useState<Market | null>(null);
  const [ref, setRef] = useState('');
  const [last, setLast] = useState<string | null>(() => read(LAST_KEY));
  const root = useRef<HTMLDivElement>(null);

  // This page has its own bar at the bottom, so the floating buttons step aside.
  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);

  // Everyone sees the price of their own country, in their own money.
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);

  const all = data ? [...data.recent, ...data.works] : [];
  const open = all.find(w => w.id === params.get('v'));
  useEffect(() => { if (open) { save(LAST_KEY, open.id); setLast(open.id); } }, [open?.id]);

  const show = useCallback((w: Work) => {
    setParams(p => { p.set('v', w.id); return p; }, { preventScrollReset: true });
  }, [setParams]);
  const close = useCallback(() => {
    setParams(p => { p.delete('v'); p.delete('n'); return p; }, { replace: true, preventScrollReset: true });
  }, [setParams]);

  const live = useLiveCard(root, !!open, `${filter}${data?.works.length}`);
  const lastWork = all.find(w => w.id === last);
  const inFilter = (w: Work) => filter === 'All' || w.category === filter;
  const recent = (data?.recent || []).filter(inFilter);
  const older = (data?.works || []).filter(inFilter);

  const sendRef = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ref.trim()) return;
    openWhatsApp(`Hi Janish, how much for a video like this?\n${ref.trim()}`);
  };

  return (
    <div className="pf" ref={root}>
      <header className="pf-top pf-slim">
        <h1>Latest work</h1>
        <Link to="/prices">Prices</Link>
      </header>
      <nav className="pf-tabs pf-slim" aria-label="Kinds of video">
        {['All', ...(data?.categories || [])].map(c => (
          <button type="button" key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}>{c}</button>
        ))}
      </nav>

      {failed ? (
        <p className="pf-empty">The videos did not load. Refresh the page, or <a href={getWhatsAppLink()}>message me on WhatsApp</a>.</p>
      ) : (
        <>
          <div className="pf-grid pf-new">
            {data ? recent.map(w => <LoopCard key={w.id} work={w} paused={!!open} onOpen={show} />)
              : [0, 1, 2, 3].map(i => <span key={i} className="pf-card tall pf-wait" />)}
          </div>
          {older.length > 0 && (
            <section className="pf-group" aria-label="Earlier work">
              {recent.length > 0 && <h2>Earlier work</h2>}
              <div className="pf-grid">
                {older.map(w => <Card key={w.id} work={w} slot={`grid-${w.id}`} live={live === `grid-${w.id}`} onOpen={show} />)}
              </div>
            </section>
          )}
        </>
      )}

      <section className="pf-ref">
        <h2>Saw it somewhere else?</h2>
        <p>Paste the link of any video. I’ll tell you what it costs to make one like it.</p>
        <form onSubmit={sendRef}>
          <input id="pf-ref" type="text" inputMode="url" value={ref} onChange={e => setRef(e.target.value)} placeholder="Instagram, YouTube or Drive link" aria-label="Video link" />
          <button type="submit" disabled={!ref.trim()}>Ask the price</button>
        </form>
      </section>

      {!open && data && (
        lastWork ? (
          <div className="pf-bar">
            <Thumb work={lastWork} />
            <span><b>{lastWork.title}</b>Want one like this?</span>
            <button type="button" onClick={() => show(lastWork)}>{data.prices[lastWork.id] ? 'See price' : 'Get price'}</button>
          </div>
        ) : (
          <div className="pf-bar">
            <span><b>Have a video in mind?</b>Ask me on WhatsApp</span>
            <a href={getWhatsAppLink()} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} /> Chat</a>
          </div>
        )
      )}

      {open && data && <Viewer key={open.id} work={open} price={data.prices[open.id]} market={market}
        startCount={Math.min(60, Math.max(1, parseInt(params.get('n') || '1', 10) || 1))} onClose={close} />}
    </div>
  );
};
