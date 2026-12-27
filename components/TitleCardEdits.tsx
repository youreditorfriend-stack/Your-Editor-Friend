import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TITLE_CARDS } from '../src/config/titlecardPricing';
import type { StoreData } from '../src/lib/store';

// The editing service: pick any title card and Janish edits it by hand with the customer's name.
export const TitleCardEdits: React.FC<{ store: StoreData | null }> = ({ store }) => {
  const cards = TITLE_CARDS.filter(c => !store || store.products.some(p => p.id === c.productId && p.enabled));
  return (
    <section id="edit" className="mt-8 md:mt-14 rounded-2xl md:rounded-[22px] border border-[#FF7A1A]/40 bg-gradient-to-b from-[#1a1007] to-[#0f0f0f] p-4 md:p-8 scroll-mt-32">
      <h2 className="text-[24px] md:text-[36px] font-extrabold tracking-tight leading-[1.1]">No After Effects? <span className="text-[#FF7A1A]">I edit it for you.</span></h2>
      <p className="text-zinc-400 text-[14px] md:text-base mt-2 max-w-xl">Pick a title card and send your name and photo. I edit it by hand and send you the finished video on WhatsApp.</p>
      {/* Whole pictures, never cut. On a phone the first card lies across, so five cards fill the rows. */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 md:gap-3 mt-4 md:mt-6">
        {cards.map((c, i) => (
          <Link key={c.key} to={`/titlecard?card=${c.key}`} className={`rounded-xl overflow-hidden border border-white/10 bg-[#131313] hover:border-[#FF7A1A] transition ${i === 0 && cards.length % 2 ? 'max-md:col-span-2 max-md:grid max-md:grid-cols-2 max-md:items-center' : ''}`}>
            <img src={`/titlecard/box/${c.key}.webp`} alt={`${c.name} title card`} width={768} height={768} loading="lazy" className="block w-full h-auto" />
            <div className="p-3">
              <b className="block text-[15px] leading-tight">{c.name}</b>
              {c.editPrice && <span className="block text-[22px] md:text-[24px] font-extrabold tracking-tight leading-none mt-1.5">₹{c.editPrice}</span>}
              <span className="text-[#FF7A1A] text-[13px] font-bold inline-flex items-center gap-1 mt-1.5">Edit this one <ArrowRight size={13} /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};
