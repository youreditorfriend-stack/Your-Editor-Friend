import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Volume2, VolumeX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { OFFER_BUNDLE, titleCardOf } from '../src/config/titlecardPricing';
import { OfferTimer } from './OfferTimer';
import { OfferMotion } from './OfferMotion';
import { canHear, isOff, loadSound, setOff, unlock } from './offerSound';
import { usePricing } from '../src/lib/pricing';
import { fromMail, useOfferPrice } from '../src/lib/offerPrice';
import { usePurchase, useResumeIntent } from '../src/lib/purchase';
import { bundleProducts, bundleValue, StoreData } from '../src/lib/store';

const COUNT = OFFER_BUNDLE.productIds.length;
// The clock sits between the price and the button, where the eye already is. The server stops selling at the same second.
const Clock = () => (
  <div className="rounded-xl bg-black text-white px-3.5 py-2 mb-2 flex items-center justify-between gap-3">
    <p className="text-[14px] sm:text-[15px] font-bold leading-[1.2]">Offer ends<br /><span className="text-[#FF7A1A]">{OFFER_BUNDLE.endsText}</span></p>
    <OfferTimer />
  </div>
);
const Gone = ({ className = '' }) => <p className={`font-bold ${className}`}>After {OFFER_BUNDLE.endsText} this offer will not come back.</p>;

// Only for people who bought a title card before, after the server has checked their account.
const ForBuyers = () => {
  const { price } = usePricing();
  const { off, checked, signedIn } = useOfferPrice();
  const text = off > 0 ? `${price(off)} off for you, because you bought from me before.`
    : !fromMail() ? ''
    : !signedIn ? 'Sign in with the mail ID I wrote to. Your lower price shows after that.'
    : checked ? 'No buyer discount on this mail ID. Sign in with the mail ID I wrote to.' : '';
  return text ? <p className="rounded-xl bg-[#FF7A1A] text-black font-bold text-[14px] sm:text-[15px] leading-[1.3] px-3.5 py-2 mb-2">{text}</p> : null;
};

const Buy: React.FC<{ store: StoreData | null; className: string }> = ({ store, className }) => {
  const { owns, buy, paying } = usePurchase();
  const items = bundleProducts(store, OFFER_BUNDLE);
  const owned = owns(OFFER_BUNDLE.id) || (items.length > 0 && items.every(p => owns(p.id)));
  const box = `w-full h-[52px] rounded-xl font-bold text-[16px] flex items-center justify-center gap-2 ${className}`;
  if (owned) return <Link to="/my-library" className={box}><Check size={16} /> In your library</Link>;
  return (
    <button onClick={() => buy(OFFER_BUNDLE)} disabled={!store || paying === OFFER_BUNDLE.id} className={`${box} active:scale-[.98] transition disabled:opacity-60`}>
      {paying === OFFER_BUNDLE.id ? 'Opening payment…' : <>Get all {COUNT} title cards <ArrowRight size={17} /></>}
    </button>
  );
};

const Note = () => {
  const { isLoggedIn } = usePurchase();
  return <p className="text-zinc-500 text-[12px] md:text-[13px] mt-2">{isLoggedIn ? 'Instant download in My Library.' : 'Sign in with Google, pay, download.'} Leo needs the Element 3D plugin.</p>;
};

// Phones and browsers stay silent until the visitor taps once. So: a tap anywhere turns the sound on for what is
// still to come, and this button plays the opening again from the start with sound.
const SoundButton: React.FC<{ replay: () => void }> = ({ replay }) => {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const tap = () => { if (!isOff()) { unlock(); loadSound(); } };
    const look = setInterval(() => setOn(canHear()), 250);
    addEventListener('click', tap, { once: true });
    return () => { clearInterval(look); removeEventListener('click', tap); };
  }, []);
  const press = async () => {
    if (on) { setOff(true); setOn(false); return; }
    setOff(false); unlock();
    await loadSound();
    replay();
  };
  return (
    <button onClick={e => { e.stopPropagation(); press(); }} aria-pressed={on} aria-label={on ? "Turn the sound off" : "Play with sound"} className="h-10 px-3.5 rounded-xl bg-[#1c1c1c] hover:bg-[#262626] text-white text-[13px] font-bold whitespace-nowrap flex items-center gap-2 transition">
      {on ? <><Volume2 size={16} /> Sound<span className="hidden sm:inline -ml-1">on</span></> : <><VolumeX size={16} /> <span className="sm:hidden">Sound</span><span className="hidden sm:inline">Play with sound</span></>}
    </button>
  );
};

// The 2027 offer that opens the home page: the boxes add up, burst, and one price is left.
export const TitleCardOfferHero: React.FC<{ store: StoreData | null }> = ({ store }) => {
  const { price } = usePricing();
  const { price: mine } = useOfferPrice();
  useResumeIntent(store ? OFFER_BUNDLE : null);
  const cards = OFFER_BUNDLE.productIds.map(id => titleCardOf(id)!), each = OFFER_BUNDLE.each;
  const [round, setRound] = useState(0);
  const replay = () => { scrollTo(0, 0); setRound(r => r + 1); };

  return (
    <section id="offer" className="relative pt-4 md:pt-10 lg:grid lg:grid-cols-[1.3fr_1fr] lg:gap-12 lg:items-center">
      <div className="lg:order-2">
        <p className="hidden lg:block text-[19px] font-bold text-[#FF7A1A] mb-3">2027 offer</p>
        <h1 className="text-[clamp(30px,8.4vw,56px)] leading-[1.05] font-extrabold tracking-[-0.03em]">
          {COUNT} title cards.<br /><span className="text-[#FF7A1A]">One price.</span>
        </h1>
        <p className="hidden lg:block text-zinc-400 text-[17px] mt-3">After Effects templates. Change the name, add your photo, render.</p>
        <Gone className="hidden lg:block text-[17px] mt-3" />
      </div>

      <div className="max-w-[600px] mx-auto w-full lg:relative">
        <div className="absolute right-0 top-4 md:top-10 lg:top-0 z-[61]"><SoundButton replay={replay} /></div>
        <OfferMotion key={round} cards={cards.map(c => ({ key: c.key, name: c.name }))} prices={each.map(p => price(p))} sums={each.map((_, i) => price(each.slice(0, i + 1).reduce((a, b) => a + b, 0)))} offer={price(mine)}>
          <ForBuyers />
          <Clock />
          <Buy store={store} className="bg-white text-black hover:bg-zinc-100" />
        </OfferMotion>
        <Gone className="lg:hidden text-[14px] mt-2.5" />
        <Note />
      </div>

      {/* Only on this PC, never on the published site */}
      {import.meta.env.DEV && <button onClick={replay} className="fixed left-3 bottom-3 z-[80] h-10 px-4 rounded-xl bg-white text-black text-[13px] font-bold shadow-2xl">Play again</button>}
    </section>
  );
};

// The same offer again, further down the page, for those who scrolled past it.
export const OfferBuyAgain: React.FC<{ store: StoreData | null }> = ({ store }) => {
  const { price } = usePricing();
  const { price: mine } = useOfferPrice();
  const items = bundleProducts(store, OFFER_BUNDLE);
  if (!items.length) return null;
  return (
    <section className="mt-4 md:mt-6 rounded-2xl md:rounded-[22px] bg-[#FF7A1A] text-black p-4 md:p-8 md:grid md:grid-cols-[1fr_340px] md:gap-8 md:items-center">
      <div>
        <h2 className="text-[20px] md:text-[28px] font-extrabold tracking-tight leading-[1.1]">Have After Effects? Take all {COUNT}.</h2>
        <p className="flex items-end gap-3 mt-2 font-extrabold tracking-[-0.05em]">
          <span className="text-[64px] md:text-[96px] leading-[.85]">{price(mine)}</span>
          <s className="text-[24px] md:text-[34px] leading-none decoration-[3px]">{price(bundleValue(items))}</s>
        </p>
        <p className="text-[14px] md:text-[16px] font-semibold mt-2.5">Scene, Leo, Karuppu, Madharasi.</p>
        <Gone className="text-[14px] md:text-[16px]" />
      </div>
      <div className="mt-3 md:mt-0"><Clock /><Buy store={store} className="bg-black text-white hover:bg-zinc-900" /></div>
    </section>
  );
};
