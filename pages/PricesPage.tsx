import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { Clip } from '../components/Clip';
import { useDetailContext } from '../components/Layout';
import { addInterest } from '../src/lib/interest';
import { parsePortfolio, workLink } from '../src/lib/portfolio';
import { getWhatsAppLink } from '../src/lib/site';
import { kindPrice, KINDS, Market, marketFor, money, quote, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

// Three choices only. Each price belongs to the kind of video that plays beside it (kind in prices.ts).
const CHOICES = [
  { kind: 'talking', name: 'Reel edit', text: 'You send the footage. I add captions, b-roll and sound.', film: 'ottawa-home', at: '66%' },
  { kind: 'ai_story', name: 'AI ad', text: 'No shoot. I make the people, the place and the ad.', film: 'blossam', at: '42%' },
  { kind: 'blender', name: '3D ad', text: 'Your offer in big 3D, inside your own video.', film: 'ueir-anchor-sale', at: '56%' },
];
const PACK = 10;
const SHOWN = parsePortfolio({});

// Somebody who touched a video sees that video and its price first. Never more than three cards.
function choicesFor(id: string | null) {
  const work = SHOWN.recent.find(w => w.id === id), kind = work && SHOWN.prices[work.id]?.kind;
  if (!work || !kind) return { work: undefined, cards: CHOICES };
  const same = CHOICES.find(c => c.kind === kind);
  const mine = { kind, name: same?.name || KINDS[kind].name, text: same?.text || KINDS[kind].what, film: work.id, at: '50%' };
  return { work, cards: [mine, ...CHOICES.filter(c => c !== same)].slice(0, 3) };
}

export const PricesPage: React.FC = () => {
  const layout = useDetailContext();
  const [params] = useSearchParams();
  const { work, cards } = choicesFor(params.get('v'));
  const [market, setMarket] = useState<Market | null>(null);
  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);

  return (
    <div className="pf po">
      <h1 className="po-title">{work ? 'One like this' : 'Pick one'}</h1>
      {cards.map((c, i) => {
        const one = market && kindPrice(c.kind, market), pack = one && quote(one, PACK);
        const cash = (n: number) => money(n, market!.currency);
        return (
          <section key={c.kind} className="po-card" style={{ '--i': i, '--at': c.at } as React.CSSProperties} aria-label={c.name}>
            <Clip folder="works" name={c.film} poster="jpg" label={`${c.name}, example`} className="po-film" />
            <div className="po-text">
              <h2>{c.name}</h2>
              <p>{c.text}</p>
              <p className="po-price"><span>from</span> {one ? cash(one) : '…'}</p>
              {pack && <p className="po-pack"><b>{PACK} videos: {cash(pack.total)}</b> You save {cash(pack.saved)}</p>}
              <a className="pf-go" target="_blank" rel="noopener noreferrer" onClick={() => addInterest('want:hire', 3)}
                href={getWhatsAppLink(`Hi Janish, I want a ${c.name}.${work && i === 0 ? `\nLike this one: ${workLink(work.id)}` : ''}${one ? `\nPrice shown on the website: from ${cash(one)} for one (${KINDS[c.kind].name})` : ''}`)}><MessageCircle size={20} /> Ask for this</a>
            </div>
          </section>
        );
      })}
      <section className="po-other">
        <h2>Something else?</h2>
        <p>Send me a video you like. I tell you the price before we start.</p>
        <a className="pf-go" href={getWhatsAppLink('Hi Janish, how much for a video like this?\n')} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Send it on WhatsApp</a>
      </section>
    </div>
  );
};
