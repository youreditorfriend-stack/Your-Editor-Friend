import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, MessageCircle } from 'lucide-react';
import { useDetailContext } from '../components/Layout';
import { record } from '../src/lib/behaviour';
import { addInterest } from '../src/lib/interest';
import { parsePortfolio, Work, workLink } from '../src/lib/portfolio';
import { getWhatsAppLink } from '../src/lib/site';
import { kindPrice, KINDS, Market, marketFor, money, quote, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

// The kinds on top, cheapest first. Under them one feed of films, scrolled like reels; the price changes with the kind.
interface Choice { kind: string; name: string; text: string; first?: string }
const CHOICES: Choice[] = [
  { kind: 'talking', name: 'Reel edit', text: 'You send the footage. I add captions, extra shots and sound.', first: 'ottawa-home' },
  { kind: 'motion', name: 'Motion', text: 'Your point, explained with animation.', first: 'stylist-site' },
  { kind: 'ai_story', name: 'AI ad', text: 'No shoot. I make the people, the place and the ad.' },
  { kind: 'blender', name: '3D ad', text: 'Your offer in big 3D, inside your own video.', first: 'ueir-anchor-sale' },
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

export const PricesPage: React.FC = () => {
  const layout = useDetailContext();
  const [params] = useSearchParams(), wanted = params.get('v');
  const choices = useMemo(() => choicesFor(wanted), [wanted]);
  const films = useMemo(() => choices.flatMap(c => {
    const list = SHOWN.recent.filter(w => kindOf(w) === c.kind);
    return [...list.filter(w => w.id === c.first), ...list.filter(w => w.id !== c.first)].map(work => ({ work, choice: c }));
  }), [choices]);
  const start = Math.max(0, films.findIndex(f => f.work.id === wanted));
  const [at, setAt] = useState(start); // films.length is the last screen, "Something else?"
  const [market, setMarket] = useState<Market | null>(null);
  const feed = useRef<HTMLDivElement>(null);

  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);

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

  // On a computer one turn of the wheel or one arrow key is one film.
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
    const film = films[at]?.work, from = Date.now();
    return () => {
      const s = Math.min(300, Math.round((Date.now() - from) / 1000));
      if (film && s >= 2) { record('work_watch', `${film.id} | ${s}s`); addInterest(`cat:${film.category}`, Math.min(6, s / 5)); }
    };
  }, [at, films]);

  const now = films[at]?.choice;
  const cash = (kind: string) => (market ? money(kindPrice(kind, market), market.currency) : '…');

  return (
    <div className="pf rl">
      <h1 className="rl-h1">Prices</h1>
      <nav className="rl-kinds" aria-label="Kinds of video">
        {choices.map(c => (
          <button key={c.kind} type="button" aria-pressed={c === now} onClick={() => { addInterest('want:hire', 1); go(films.findIndex(f => f.choice === c), false); }}>
            {c.name}<b>{cash(c.kind)}</b>
          </button>
        ))}
      </nav>
      <div className="rl-feed" ref={feed} tabIndex={0} aria-label="Films with their price">
        {films.map(({ work, choice }, i) => {
          const pack = market && quote(kindPrice(choice.kind, market), PACK);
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
                <p className="rl-price"><span>from</span> {cash(choice.kind)}</p>
                {pack && <p className="rl-pack"><b>{PACK} videos: {money(pack.total, market!.currency)}</b> You save {money(pack.saved, market!.currency)}</p>}
                <a className="pf-go" target="_blank" rel="noopener noreferrer" tabIndex={i === at ? 0 : -1} onClick={() => addInterest('want:hire', 3)}
                  href={getWhatsAppLink(`Hi Janish, I want a video like this:\n${work.title}\n${workLink(work.id)}${market ? `\nPrice shown on the website: from ${cash(choice.kind)} for one (${KINDS[choice.kind].name})` : ''}`)}><MessageCircle size={20} /> Ask for this</a>
              </div>
            </section>
          );
        })}
        <section className="rl-one rl-end">
          <div>
            <h2>Something else?</h2>
            <p>Send me a video you like. I tell you the price before we start.</p>
            <a className="pf-go" href={getWhatsAppLink('Hi Janish, how much for a video like this?\n')} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Send it on WhatsApp</a>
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
