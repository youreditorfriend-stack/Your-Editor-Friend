import React, { useRef, useState } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { OFFER_BUNDLE, TITLE_CARDS } from '../src/config/titlecardPricing';
import { usePricing } from '../src/lib/pricing';
import { useOfferPrice } from '../src/lib/offerPrice';
import { usePurchase } from '../src/lib/purchase';
import { record } from '../src/lib/behaviour';
import type { StoreData } from '../src/lib/store';

const KEYS = ['scene', 'karuppu', 'madharasi', 'leo'];

/** The full original animation of each title card (public/films). Nothing loads until play is pressed. */
export const CardFilms: React.FC<{ store: StoreData | null; offerOn: boolean }> = ({ store, offerOn }) => {
  const cards = KEYS.map(k => TITLE_CARDS.find(c => c.key === k)!).filter(c => !store || store.products.some(p => p.id === c.productId && p.enabled));
  const [key, setKey] = useState(cards[0]?.key);
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const { buy, paying, owns } = usePurchase();
  const { price } = usePricing();
  const { price: offerPrice } = useOfferPrice();
  const card = cards.find(c => c.key === key) || cards[0];
  if (!card) return null;
  const product = store?.products.find(p => p.id === card.productId);
  const all = offerOn && OFFER_BUNDLE.productIds.includes(card.productId);
  const item = all ? OFFER_BUNDLE : product;
  const btn = 'h-[52px] px-5 rounded-xl font-bold text-[15px] flex items-center justify-center gap-2 whitespace-nowrap transition active:scale-[.98]';

  const play = () => { setPlaying(true); record('film_play', card.key); video.current?.play().catch(() => setPlaying(false)); };

  return (
    <section id="films" className="scroll-mt-28 pt-12 md:pt-20">
      <h2 className="text-[28px] md:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.05]">Watch the full title card.</h2>
      <div className="grid grid-cols-4 gap-2 mt-4 md:max-w-[560px]">
        {cards.map(c => (
          <button key={c.key} onClick={() => { setKey(c.key); setPlaying(false); }} aria-pressed={c.key === card.key}
            className={`h-11 rounded-xl border text-[13px] md:text-[14px] font-semibold transition ${c.key === card.key ? 'border-[#FF7A1A] text-white bg-[#FF7A1A]/15' : 'border-white/10 text-zinc-400 hover:text-white'}`}>{c.name}</button>
        ))}
      </div>
      <div className="relative -mx-4 md:mx-0 mt-3 md:rounded-2xl overflow-hidden bg-black aspect-[2.38]">
        <video ref={video} key={card.key} src={`/films/${card.key}.mp4`} poster={`/films/${card.key}.jpg`} preload="none" playsInline controls={playing} onEnded={() => setPlaying(false)} className="absolute inset-0 w-full h-full object-contain" />
        {!playing && (
          <button onClick={play} aria-label={`Play the ${card.name} title card`} className="absolute inset-0 grid place-items-center">
            <span className="w-16 h-16 md:w-20 md:h-20 grid place-items-center rounded-full bg-white text-black"><Play size={28} fill="currentColor" className="ml-1" /></span>
          </button>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-2 mt-3 md:max-w-[640px]">
        {item && (owns(item.id)
          ? <Link to="/my-library" className={`${btn} bg-white text-black`}>In your library</Link>
          : <button onClick={() => buy(item)} disabled={paying === item.id} className={`${btn} bg-white text-black hover:bg-zinc-200 disabled:opacity-60`}>{paying === item.id ? 'Opening…' : all ? `Get all 4 for ${price(offerPrice)}` : `Get ${card.name} for ${price(product!.price)}`}</button>)}
        <Link to={`/titlecard?card=${card.key}`} className={`${btn} border border-white/15 hover:border-white/40`}>Edit it for me{card.editPrice ? ` · ₹${card.editPrice}` : ''} <ArrowRight size={16} /></Link>
      </div>
    </section>
  );
};
