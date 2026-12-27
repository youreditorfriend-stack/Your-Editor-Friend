import React from 'react';
import { ArrowRight } from 'lucide-react';
import { RECENT } from '../src/lib/recentWorks';
import { Clip } from './Clip';

const SHOW = RECENT.filter(w => !w.wide).slice(0, 4);

/** The door from the template shop to the editing service. */
export const HireBand: React.FC = () => (
  <section id="hire" className="mt-14 md:mt-24">
    <a href="/hire" target="_blank" className="group block rounded-2xl md:rounded-[22px] bg-[#EDEDED] text-[#0a0a0a] overflow-hidden md:grid md:grid-cols-[1fr_1.25fr] md:items-center">
      <div className="p-5 md:p-10">
        <h2 className="text-[30px] md:text-[46px] leading-[1.02] font-extrabold tracking-[-0.03em]">Need a video edited?</h2>
        <p className="mt-2 text-[15px] md:text-[17px] text-[#4a4a4f]">Watch what I made for others. Pick one, see what yours costs.</p>
        <span className="mt-4 inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#0a0a0a] text-white font-bold text-[15px]">Hire an Editor <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" /></span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 md:gap-2.5 px-1.5 md:px-2.5 pb-1.5 md:py-2.5">
        {SHOW.map(w => <Clip key={w.id} folder="works" name={w.id} poster="jpg" label={w.title} className="w-full aspect-[9/16] object-cover rounded-lg md:rounded-xl" />)}
      </div>
    </a>
  </section>
);
