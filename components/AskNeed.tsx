import React, { useState } from 'react';
import { ArrowRight, MessageCircle, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { record } from '../src/lib/behaviour';
import { Answer, KIND_TA, Lang, Need, needFor, NEEDS, SAY } from '../src/lib/needs';
import { KINDS, kindPrice, Market, money } from '../src/lib/prices';
import type { Work, WorkPrice } from '../src/lib/portfolio';
import { getWhatsAppLink } from '../src/lib/site';
import { Thumb } from './WorkViewer';

const KEY = 'yef-lang';
const firstLang = (): Lang => {
  try { const l = localStorage.getItem(KEY); if (l === 'ta' || l === 'en') return l; } catch { /* private mode */ }
  return /^ta/i.test(navigator.language || '') ? 'ta' : 'en';
};

/** Asks one or two questions and answers: can he make it, what does it cost, which videos look like it. */
export const AskNeed: React.FC<{ works: Work[]; prices: Record<string, WorkPrice>; market: Market | null; onOpen: (w: Work, among: Work[]) => void }> = ({ works, prices, market, onOpen }) => {
  const [lang, setLang] = useState<Lang>(firstLang);
  const [need, setNeed] = useState<Need | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [typed, setTyped] = useState('');
  const say = (k: keyof typeof SAY) => SAY[k][lang];

  const choose = (n: Need) => {
    setNeed(n); setAnswer(n.question ? null : n.answers[0]);
    record('need', n.id);
  };
  const pick = (a: Answer) => { setAnswer(a); record('need_answer', a.kind || a.to || 'ask'); };
  const again = () => { setNeed(null); setAnswer(null); setTyped(''); };
  const speak = (l: Lang) => { setLang(l); try { localStorage.setItem(KEY, l); } catch { /* private mode */ } };

  const exact = answer?.kind ? works.filter(w => prices[w.id]?.kind === answer.kind) : [];
  const shown = (exact.length ? exact : works).slice(0, 4);
  const kind = answer?.kind ? KINDS[answer.kind] : null;
  const message = need && answer && [
    'Hi Janish, I need a video.',
    `For: ${need.label.en}`,
    answer.label.en && `Kind: ${answer.label.en}`,
    typed.trim() && `I wrote: ${typed.trim()}`,
    kind && market && `Price shown on the website: from ${money(kindPrice(answer.kind!, market), market.currency)}`,
  ].filter(Boolean).join('\n');

  return (
    <section id="ask" className="ak" lang={lang}>
      <div className="ak-top">
        <h2>{!need ? say('title') : !answer ? need.question![lang] : answer.ask ? say('unsure') : say('yes')}</h2>
        <div className="ak-lang" role="group" aria-label="Language">
          <button type="button" lang="ta" aria-pressed={lang === 'ta'} onClick={() => speak('ta')}>தமிழ்</button>
          <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => speak('en')}>English</button>
        </div>
      </div>

      {!need && <>
        <div className="ak-list">{NEEDS.map(n => <button type="button" key={n.id} onClick={() => choose(n)}>{n.label[lang]}</button>)}</div>
        <form onSubmit={e => { e.preventDefault(); if (typed.trim()) choose(needFor(typed)); }}>
          <input value={typed} onChange={e => setTyped(e.target.value.slice(0, 160))} placeholder={say('type')} aria-label={say('type')} enterKeyHint="search" />
          <button type="submit" disabled={!typed.trim()}>{say('find')}</button>
        </form>
      </>}

      {need && !answer && <div className="ak-list">{need.answers.map(a => <button type="button" key={a.label.en} onClick={() => pick(a)}>{a.label[lang]}</button>)}</div>}

      {need && answer && (
        <div className="ak-answer">
          <div>
            {answer.ask && <p>{say('unsureMore')}</p>}
            {kind && <p className="ak-price">{market ? <>{lang === 'en' && <small>{say('start')}</small>}{money(kindPrice(answer.kind!, market), market.currency)}{lang === 'ta' && <small>{say('start')}</small>}</> : '…'}</p>}
            {kind && <p><b>{kind.name}.</b> {lang === 'ta' ? KIND_TA[answer!.kind!] : kind.what}</p>}
            {answer.to
              ? <Link className="pf-go ak-card" to={answer.to}>{say('card')} <ArrowRight size={18} /></Link>
              : <a className="pf-go" href={getWhatsAppLink(message!)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> {say('chat')}</a>}
          </div>
          {!answer.to && shown.length > 0 && (
            <div>
              <p className="ak-like">{exact.length ? say('like') : say('near')}</p>
              <div className="ak-works">
                {shown.map(w => <button type="button" key={w.id} className={`pf-card ${w.wide ? 'wide' : 'tall'}`} onClick={() => onOpen(w, exact.length ? exact : works)} aria-label={w.title}><Thumb work={w} /></button>)}
              </div>
            </div>
          )}
        </div>
      )}
      {need && <button type="button" className="ak-back" onClick={again}><RotateCcw size={15} /> {say('back')}</button>}
    </section>
  );
};
