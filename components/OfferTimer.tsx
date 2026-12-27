import React, { useEffect, useState } from 'react';
import { OFFER_BUNDLE } from '../src/config/titlecardPricing';

const END = new Date(OFFER_BUNDLE.endsAt).getTime();

/** True while the offer is on. Turns false by itself at the end time, also on a page that is already open. */
export function useOfferOn() {
  const [on, setOn] = useState(OFFER_BUNDLE.enabled);
  useEffect(() => {
    if (!on) return;
    // Phones pause timers while the screen is off, so look at the clock instead of waiting once.
    const id = setInterval(() => { if (!OFFER_BUNDLE.enabled) setOn(false); }, 1000);
    return () => clearInterval(id);
  }, [on]);
  return on;
}

function useLeft() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const s = Math.max(0, Math.floor((END - now) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return { d: Math.floor(s / 86400), h: two(Math.floor(s / 3600) % 24), m: two(Math.floor(s / 60) % 60), s: two(s % 60) };
}

/** One line, for the top bar. */
export const OfferTimeLeft: React.FC = () => {
  const t = useLeft();
  return <span className="tabular-nums">{t.d > 0 && `${t.d}d `}{t.h}:{t.m}:{t.s}</span>;
};

/** Days, hours, minutes, seconds, for the offer itself. */
export const OfferTimer: React.FC = () => {
  const t = useLeft();
  return (
    <div role="timer" aria-label={`Offer ends ${OFFER_BUNDLE.endsText}`} className="flex items-start gap-3">
      {([[t.d, 'days'], [t.h, 'hrs'], [t.m, 'min'], [t.s, 'sec']] as const).map(([n, unit]) => (
        <span key={unit} className="text-center tabular-nums leading-none">
          <b className="block text-[22px] lg:text-[34px] font-extrabold tracking-tight text-white">{n}</b>
          <span className="block mt-1 text-[10px] lg:text-[12px] text-zinc-400">{unit}</span>
        </span>
      ))}
    </div>
  );
};
