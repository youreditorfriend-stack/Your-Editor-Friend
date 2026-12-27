import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { AskNeed } from '../components/AskNeed';
import { useDetailContext } from '../components/Layout';
import { WorkStage } from '../components/WorkStage';
import { WorkViewer } from '../components/WorkViewer';
import { favouriteFirst, Learned, rankWorks, topInterest } from '../src/lib/interest';
import { db } from '../src/firebase';
import { parsePortfolio, PortfolioData, Work } from '../src/lib/portfolio';
import { Market, marketFor, visitorCountry } from '../src/lib/prices';
import './portfolio.css';

function usePortfolio() {
  const [data, setData] = useState<PortfolioData | null>(null);
  const [learned, setLearned] = useState<Learned>({});
  useEffect(() => {
    let on = true;
    // What visitors like decides the order. It may not keep the page waiting.
    const liked = Promise.race([
      fetch('/api/geo?works=1').then(r => r.json()).then(j => j?.w || {}).catch(() => ({})),
      new Promise<Learned>(r => setTimeout(() => r({}), 900)),
    ]);
    Promise.all([getDoc(doc(db, 'portfolio', 'data')), liked])
      .then(([s, w]) => { if (on) { setLearned(w); setData(parsePortfolio(s.exists() ? s.data() : {})); } })
      .catch(e => { console.error('Failed to load portfolio:', e); if (on) setData(parsePortfolio({})); });
    return () => { on = false; };
  }, []);
  return { data, learned };
}

// Shown before anything has loaded. The 3D sale opens the page: it is the strongest first look.
const FIRST = 'ueir-anchor-sale';
const READY = parsePortfolio({}).recent;
const firstUp = (list: Work[]) => [...list.filter(w => w.id === FIRST), ...list.filter(w => w.id !== FIRST)];

export const HirePage: React.FC = () => {
  const { data, learned } = usePortfolio();
  // Read once, so nothing moves while somebody is looking.
  const [likes] = useState(() => topInterest('cat:'));
  const layout = useDetailContext();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [market, setMarket] = useState<Market | null>(null);

  // The floating buttons would lie over the video.
  useEffect(() => { layout?.setDetailMode(true); return () => layout?.setDetailMode(false); }, []);
  // Everyone sees the price of their own country, in their own money.
  useEffect(() => { visitorCountry().then(c => setMarket(marketFor(c))); }, []);

  // Best liked by everybody first, then the kind this visitor watches most.
  const newest = useMemo(() => favouriteFirst(rankWorks(data?.recent || READY, learned), likes), [data, learned, likes]);
  const all = useMemo(() => [...newest, ...rankWorks(data?.works || [], learned)], [newest, data, learned]);
  const tall = useMemo(() => firstUp(newest.filter(w => !w.wide)), [newest]);

  // Links already sent to clients (/hire?v=...) still open that one video with its price.
  const open = all.find(w => w.id === params.get('v'));
  const swipeTo = useCallback((w: Work) => {
    setParams(p => { p.set('v', w.id); return p; }, { replace: true, preventScrollReset: true });
  }, [setParams]);
  const close = useCallback(() => {
    setParams(p => { p.delete('v'); p.delete('n'); return p; }, { replace: true, preventScrollReset: true });
  }, [setParams]);

  return (
    <div className="pf hr">
      <WorkStage works={tall} paused={!!open} />
      {data && <AskNeed works={all} prices={data.prices} market={market} onOpen={w => (w.loop ? navigate(`/prices?v=${w.id}`) : swipeTo(w))} />}
      {open && data && <WorkViewer works={all} work={open} prices={data.prices} market={market}
        startCount={Math.min(60, Math.max(1, parseInt(params.get('n') || '1', 10) || 1))} onShow={swipeTo} onClose={close} />}
    </div>
  );
};
