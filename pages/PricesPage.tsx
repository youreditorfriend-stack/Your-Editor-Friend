import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Minus, Plus } from 'lucide-react';
import { useDetailContext } from '../components/Layout';
import { getWhatsAppLink } from '../src/lib/site';
import { DEALS, FULL_PAY_EXTRA, kindPrice, KINDS, Market, marketFor, money, quote, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

const GROUPS = [
  { id: 'Edit', title: 'Edited by hand', text: 'You send the footage. I cut and design it in Premiere Pro and After Effects.' },
  { id: 'Edit + AI', title: 'AI and hand', text: 'No shoot needed. AI makes the scenes. I do the edit, sound, logo and prices by hand.' },
  { id: 'Design', title: 'Titles and animation', text: 'Designed from zero for your show, shop or app.' },
] as const;

export const PricesPage: React.FC = () => {
  const layout = useDetailContext();
  const [market, setMarket] = useState<Market | null>(null);
  const [kind, setKind] = useState('talking');
  const [count, setCount] = useState(10);
  const [payFull, setPayFull] = useState(true);

  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);

  const deal = count >= DEALS[0].min;
  const full = payFull && deal;
  const q = market && quote(kindPrice(kind, market), count, full);
  const cash = (n: number) => money(n, market!.currency);
  const text = market && q ? [
    `Hi Janish, I want ${count} x ${KINDS[kind].name}.`,
    `Price shown on the website: ${cash(q.total)}${q.percent ? ` (${q.percent}% off included)` : ''}`,
    full ? 'I will pay the full amount now.' : 'I will pay half now, half on delivery.',
  ].join('\n') : undefined;

  return (
    <div className="pf">
      <header className="pf-top">
        <h1>What it costs</h1>
        <p>Price for one video{market ? `, in ${market.currency}` : ''}. Order more and each one costs less. <Link to="/portfolio">Watch my work</Link></p>
      </header>

      {GROUPS.map(g => (
        <section key={g.id} className="pf-group">
          <h2>{g.title}</h2>
          <p className="pr-text">{g.text}</p>
          <ul className="pr-list">
            {Object.entries(KINDS).filter(([, k]) => k.group === g.id).map(([id, k]) => (
              <li key={id}>
                <span><b>{k.name}</b>{k.what}</span>
                <strong>{market ? cash(kindPrice(id, market)) : '…'}</strong>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="pr-bulk" aria-labelledby="pr-bulk">
        <div>
          <h2 id="pr-bulk">Order more, pay less</h2>
          <table>
            <thead><tr><th scope="col">Videos</th><th scope="col">Half now</th><th scope="col">All now</th></tr></thead>
            <tbody>
              {DEALS.map(d => <tr key={d.min}><th scope="row">{d.min} or more</th><td>{d.percent}% off</td><td>{d.percent + FULL_PAY_EXTRA}% off</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="pr-calc">
          <label htmlFor="pr-kind">What do you need?</label>
          <select id="pr-kind" value={kind} onChange={e => setKind(e.target.value)}>
            {Object.entries(KINDS).map(([id, k]) => <option key={id} value={id}>{k.name}</option>)}
          </select>
          <p className="pf-label" id="pr-count">How many videos?</p>
          <div className="pf-count" role="group" aria-labelledby="pr-count">
            {[1, ...DEALS.map(d => d.min)].map(n => <button type="button" key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
            <span className="pf-step">
              <button type="button" aria-label="One less" disabled={count <= 1} onClick={() => setCount(c => Math.max(1, c - 1))}><Minus size={18} /></button>
              <output aria-live="polite">{count}</output>
              <button type="button" aria-label="One more" disabled={count >= 60} onClick={() => setCount(c => Math.min(60, c + 1))}><Plus size={18} /></button>
            </span>
          </div>
          {deal && (
            <div className="pf-how" role="group" aria-label="How do you want to pay?">
              <button type="button" aria-pressed={!payFull} onClick={() => setPayFull(false)}>Half now</button>
              <button type="button" aria-pressed={payFull} onClick={() => setPayFull(true)}>All now</button>
            </div>
          )}
          <div className="pf-total" aria-live="polite">
            {q ? <>
              <p className="pf-sum">{cash(q.total)}{q.saved > 0 && <s>{cash(q.full)}</s>}</p>
              <p>{count > 1 && `${cash(Math.round(q.total / count))} each. `}Pay {cash(q.now)} now{full ? '.' : ', the rest on delivery.'}</p>
              {q.saved > 0 && <p className="pf-deal">You save {cash(q.saved)}</p>}
            </> : <p className="pf-sum words">Loading price…</p>}
          </div>
          <a className="pf-go" href={getWhatsAppLink(text)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Book on WhatsApp</a>
        </div>
      </section>
      <p className="pr-text pr-end">Longer video, or something not listed here? Send me a reference on WhatsApp and I will tell you the price before we start.</p>
    </div>
  );
};
