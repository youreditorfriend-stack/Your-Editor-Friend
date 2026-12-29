import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MessageCircle } from 'lucide-react';
import { Clip } from '../components/Clip';
import { useDetailContext } from '../components/Layout';
import { record } from '../src/lib/behaviour';
import { addInterest } from '../src/lib/interest';
import { eachPrice, parsePortfolio, Work, workLink } from '../src/lib/portfolio';
import { getWhatsAppLink } from '../src/lib/site';
import { kindPrice, KINDS, Market, marketFor, money, quote, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

// The kinds with their price on top, cheapest first. On a phone one feed of films under them, scrolled like reels.
// On a computer all films of the chosen kind stand side by side.
interface Choice { kind: string; name: string; text: string; first?: string }
const CHOICES: Choice[] = [
  { kind: 'talking', name: 'Reel edit', text: 'You send the footage. I add captions, extra shots and sound.', first: 'gem-stones' },
  { kind: 'motion', name: 'Motion', text: 'Your point, explained with animation.', first: 'stylist-site' },
  { kind: 'ai_story', name: 'AI ad', text: 'No shoot. I make the people, the place and the ad.' },
  { kind: 'blender', name: '3D ad', text: 'Your offer in big 3D, inside your own video.', first: 'ueir-anchor-sale' },
  { kind: 'trip3d', name: '3D trip', text: 'Your trip with a 3D car, made in Blender and AI.' },
];
const PACK = 10;
const SHOWN = parsePortfolio({});
const kindOf = (w: Work) => SHOWN.prices[w.id]?.kind;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A visitor who touched a film of another kind (an app video, for example) gets that kind too. */
function choicesFor(id: string | null) {
  const work = SHOWN.recent.find(w => w.id === id), kind = work && kindOf(work);
  return kind && !CHOICES.some(c => c.kind === kind) ? [{ kind, name: KINDS[kind].name.split(' ')[0], text: KINDS[kind].what }, ...CHOICES] : CHOICES;
}

interface Film { work: Work; choice: Choice }
interface ViewProps { choices: Choice[]; films: Film[]; start: number; market: Market | null }

const filmsOf = (choices: Choice[]): Film[] => choices.flatMap(c => {
  // Films with a price of their own come last, so the first film always has the price on the button.
  const list = SHOWN.recent.filter(w => kindOf(w) === c.kind).sort((a, b) => (SHOWN.prices[a.id].own || 0) - (SHOWN.prices[b.id].own || 0));
  return [...list.filter(w => w.id === c.first), ...list.filter(w => w.id !== c.first)].map(work => ({ work, choice: c }));
});
const cashFor = (market: Market | null) => (kind: string) => (market ? money(kindPrice(kind, market), market.currency) : '…');
const filmCash = ({ work }: Film, market: Market | null) => (market ? money(eachPrice(SHOWN.prices[work.id], market), market.currency) : '…');
const askLink = (film: Film, market: Market | null, { work, choice } = film) => getWhatsAppLink(`Hi Janish, I want a video like this:\n${work.title}\n${workLink(work.id)}${market ? `\nPrice shown on the website: from ${filmCash(film, market)} for one (${KINDS[choice.kind].name})` : ''}`);
const OTHER = getWhatsAppLink('Hi Janish, how much for a video like this?\n');

/** Notes how long the visitor stayed with one film. */
function useWatched(film?: Work) {
  useEffect(() => {
    const from = Date.now();
    return () => {
      const s = Math.min(300, Math.round((Date.now() - from) / 1000));
      if (film && s >= 2) { record('work_watch', `${film.id} | ${s}s`); addInterest(`cat:${film.category}`, Math.min(6, s / 5)); }
    };
  }, [film]);
}

const Pack: React.FC<{ film: Film; market: Market | null; className: string }> = ({ film, market, className }) => {
  if (!market) return null;
  const pack = quote(eachPrice(SHOWN.prices[film.work.id], market), PACK, false, film.choice.kind);
  if (!pack.saved) return null;
  return <p className={className}><b>{PACK} videos: {money(pack.total, market.currency)}</b> You save {money(pack.saved, market.currency)}</p>;
};

const WIDE = '(min-width: 900px)';
export const PricesPage: React.FC = () => {
  const layout = useDetailContext();
  const [params] = useSearchParams(), wanted = params.get('v');
  const choices = useMemo(() => choicesFor(wanted), [wanted]);
  const films = useMemo(() => filmsOf(choices), [choices]);
  const start = Math.max(0, films.findIndex(f => f.work.id === wanted));
  const [market, setMarket] = useState<Market | null>(null);
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);

  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);
  useEffect(() => {
    const m = matchMedia(WIDE), on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  const View = wide ? PricesWall : PricesReel;
  return <View key={wanted} choices={choices} films={films} start={start} market={market} />;
};

/** Computer: prices on top, the films of that kind below, always the same size. What does not fit comes by scrolling. */
const PricesWall: React.FC<ViewProps> = ({ choices, films, start, market }) => {
  const [picked, setPicked] = useState(films[start]);
  const { choice } = picked, shown = films.filter(f => f.choice === choice);
  const cash = cashFor(market);
  useWatched(picked.work);

  const rail = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ left: true, right: true }); // true: nothing more on that side
  const move = useCallback((by: number) => {
    const r = rail.current!, step = (r.firstElementChild as HTMLElement).offsetWidth + 14;
    r.scrollBy({ left: by * step, behavior: still() ? 'instant' : 'smooth' });
  }, []);
  useEffect(() => {
    const r = rail.current!;
    let until = 0;
    const look = () => setEnds({ left: r.scrollLeft < 4, right: r.scrollLeft + r.clientWidth > r.scrollWidth - 4 });
    // The wheel moves the films sideways, one for each turn, until the last one. Then the page scrolls as usual.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const done = e.deltaY > 0 ? r.scrollLeft + r.clientWidth > r.scrollWidth - 4 : r.scrollLeft < 4;
      if (done && Date.now() > until) return;
      e.preventDefault();
      if (Date.now() < until || Math.abs(e.deltaY) < 8) return;
      until = Date.now() + 320;
      move(Math.sign(e.deltaY));
    };
    const size = new ResizeObserver(look);
    size.observe(r);
    r.addEventListener('scroll', look, { passive: true });
    r.addEventListener('wheel', wheel, { passive: false });
    r.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    look();
    return () => { size.disconnect(); r.removeEventListener('scroll', look); r.removeEventListener('wheel', wheel); };
  }, [choice, move]);

  return (
    <div className="pf rw">
      <h1 className="rl-h1">Prices</h1>
      <nav className="rw-kinds" aria-label="Kinds of video">
        {choices.map(c => (
          <button key={c.kind} type="button" aria-pressed={c === choice} onClick={() => { addInterest('want:hire', 1); setPicked(films.find(f => f.choice === c)!); }}>
            <span>{c.name}</span><b><small>from</small> {cash(c.kind)}</b>
          </button>
        ))}
      </nav>
      <div className="rw-row">
      <div className="rw-films" key={choice.kind} ref={rail}>
        {shown.map(f => (
          <button key={f.work.id} type="button" className={f.work.wide ? 'wide' : ''} aria-pressed={f === picked} aria-label={f.work.title} onClick={e => { setPicked(f); e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: still() ? 'instant' : 'smooth' }); }}>
            <Clip name={f.work.id} folder="works" poster="jpg" label={f.work.title} />
          </button>
        ))}
      </div>
      {!(ends.left && ends.right) && <>
        <button type="button" className="rw-arrow" aria-label="Films before" disabled={ends.left} onClick={() => move(-1)}><ChevronLeft size={28} /></button>
        <button type="button" className="rw-arrow next" aria-label="More films" disabled={ends.right} onClick={() => move(1)}><ChevronRight size={28} /></button>
      </>}
      </div>
      <div className="rw-foot">
        <div><p>{choice.text}{filmCash(picked, market) !== cash(choice.kind) && <b> This one: from {filmCash(picked, market)}</b>}</p><Pack film={picked} market={market} className="rl-pack" /></div>
        <a className="pf-go" target="_blank" rel="noopener noreferrer" onClick={() => addInterest('want:hire', 3)} href={askLink(picked, market)}><MessageCircle size={20} /> Ask for this</a>
        <a className="rw-other" target="_blank" rel="noopener noreferrer" href={OTHER}>Something else? Send me a video you like</a>
      </div>
    </div>
  );
};

/** Phone: one film on screen, scrolled like reels. */
const PricesReel: React.FC<ViewProps> = ({ choices, films, start, market }) => {
  const [at, setAt] = useState(start); // films.length is the last screen, "Something else?"
  const feed = useRef<HTMLDivElement>(null);
  const cash = cashFor(market);
  useWatched(films[at]?.work);

  const go = useCallback((i: number, smooth = true) => {
    const box = feed.current!, to = box.children[i] as HTMLElement | undefined;
    if (to) box.scrollTo({ top: to.offsetTop, behavior: smooth && !still() ? 'smooth' : 'instant' });
  }, []);
  useEffect(() => { go(start, false); }, [start, go]);

  useEffect(() => {
    const box = feed.current!;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) setAt([...box.children].indexOf(e.target)); }), { root: box, threshold: .6 });
    [...box.children].forEach(c => io.observe(c));
    return () => io.disconnect();
  }, [films]);

  // One turn of a wheel or one arrow key is one film.
  const here = useRef(at);
  here.current = at;
  useEffect(() => {
    const box = feed.current!;
    let until = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      if (Date.now() < until || Math.abs(e.deltaY) < 8) return;
      until = Date.now() + 750;
      go(here.current + Math.sign(e.deltaY));
    };
    const key = (e: KeyboardEvent) => {
      const by = ({ ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 } as Record<string, number>)[e.key];
      if (by) { e.preventDefault(); go(here.current + by); }
    };
    box.addEventListener('wheel', wheel, { passive: false });
    box.addEventListener('keydown', key);
    return () => { box.removeEventListener('wheel', wheel); box.removeEventListener('keydown', key); };
  }, [go]);

  // One film plays: the one on screen.
  useEffect(() => {
    const all = [...feed.current!.querySelectorAll('video')];
    const mine = all.find(v => v.dataset.i === String(at));
    all.forEach(v => { if (v !== mine) v.pause(); });
    if (mine && !still()) { mine.currentTime = 0; mine.play().catch(() => { /* the picture stays */ }); }
  }, [at, films]);

  const now = films[at]?.choice;
  // Long prices (LKR, AED) do not all fit on a phone: the buttons scroll sideways and the chosen one comes into view.
  const kinds = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = kinds.current!, b = row.querySelector<HTMLElement>('[aria-pressed=true]');
    if (b) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: still() ? 'instant' : 'smooth' });
  }, [now, market]);

  return (
    <div className="pf rl">
      <h1 className="rl-h1">Prices</h1>
      <nav className="rl-kinds" aria-label="Kinds of video" ref={kinds}>
        {choices.map(c => (
          <button key={c.kind} type="button" aria-pressed={c === now} onClick={() => { addInterest('want:hire', 1); go(films.findIndex(f => f.choice === c), false); }}>
            {c.name}<b>{cash(c.kind)}</b>
          </button>
        ))}
      </nav>
      <div className="rl-feed" ref={feed} tabIndex={0} aria-label="Films with their price">
        {films.map((film, i) => {
          const { work, choice } = film;
          return (
            <section key={work.id} className={`rl-one${work.wide ? ' wide' : ''}`} aria-label={`${choice.name}, ${work.title}`}>
              {Math.abs(i - at) < 3 && <img className="rl-back" src={`${work.loop}.jpg`} alt="" />}
              <div className="rl-film">
                {Math.abs(i - at) < 3 && (
                  <video data-i={i} src={`${work.loop}.mp4`} poster={`${work.loop}.jpg`} muted playsInline preload={i === at || i === at + 1 ? 'auto' : 'none'} aria-hidden="true" tabIndex={-1}
                    onEnded={() => { if (i === at) go(i + 1 < films.length ? i + 1 : films.findIndex(f => f.choice === choice)); }} />
                )}
              </div>
              <div className="rl-text">
                <h2>{choice.name}</h2>
                <p>{choice.text}</p>
                <p className="rl-price"><span>from</span> {filmCash(film, market)}</p>
                <Pack film={film} market={market} className="rl-pack" />
                <a className="pf-go" target="_blank" rel="noopener noreferrer" tabIndex={i === at ? 0 : -1} onClick={() => addInterest('want:hire', 3)}
                  href={askLink(film, market)}><MessageCircle size={20} /> Ask for this</a>
              </div>
            </section>
          );
        })}
        <section className="rl-one rl-end">
          <div>
            <h2>Something else?</h2>
            <p>Send me a video you like. I tell you the price before we start.</p>
            <a className="pf-go" href={OTHER} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Send it on WhatsApp</a>
          </div>
        </section>
      </div>
      <div className="rl-arrows">
        <button type="button" aria-label="Previous film" disabled={at === 0} onClick={() => go(at - 1)}><ChevronUp size={26} /></button>
        <button type="button" aria-label="Next film" disabled={at === films.length} onClick={() => go(at + 1)}><ChevronDown size={26} /></button>
      </div>
    </div>
  );
};
