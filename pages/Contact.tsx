import React from 'react';
import { ArrowRight, Instagram, MessageCircle, Youtube } from 'lucide-react';
import { INSTAGRAM_URL, WHATSAPP_DISPLAY, YOUTUBE, getWhatsAppLink, useYouTubeStats, youtubeThumb } from '../src/lib/site';

const row = 'flex items-center gap-4 rounded-2xl p-4 md:p-5 min-h-[76px] transition-colors';

/** Three ways to reach Janish and the door to the editing service. The old About page is part of this one. */
export const Contact: React.FC = () => {
  const yt = useYouTubeStats();
  return (
    <div className="px-4 md:px-6 pb-24 max-w-2xl mx-auto">
      <h1 className="pt-6 md:pt-14 pb-5 md:pb-8 text-[34px] md:text-[52px] leading-none font-extrabold tracking-[-0.03em]">Contact</h1>
      <div className="space-y-3">
        <a href={getWhatsAppLink('Hi Janish!')} target="_blank" rel="noopener noreferrer" className={`${row} bg-[#25D366] hover:bg-[#2fe070] text-[#04210f]`}>
          <MessageCircle size={28} fill="currentColor" className="shrink-0" />
          <span className="flex-1"><b className="block text-lg">WhatsApp</b><span className="text-[15px]">{WHATSAPP_DISPLAY}</span></span><ArrowRight size={20} />
        </a>
        <div className="rounded-2xl border border-white/10 bg-[#131313] overflow-hidden">
          <a href={YOUTUBE.url} target="_blank" rel="noopener noreferrer" className={`${row} hover:bg-white/5`}>
            <Youtube size={28} className="shrink-0 text-[#FF7A1A]" />
            <span className="flex-1"><b className="block text-lg">YouTube</b><span className="text-[15px] text-zinc-400">{YOUTUBE.handle}, {yt.subscribers} subscribers</span></span><ArrowRight size={20} />
          </a>
          <div className="grid grid-cols-3 gap-1.5 px-1.5 pb-1.5">
            {yt.latestVideoIds.slice(0, 3).map(id => (
              <a key={id} href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" aria-label="Watch on YouTube">
                <img src={youtubeThumb(id)} alt="" loading="lazy" className="w-full aspect-video object-cover rounded-lg" />
              </a>
            ))}
          </div>
        </div>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={`${row} border border-white/10 bg-[#131313] hover:bg-white/5`}>
          <Instagram size={28} className="shrink-0 text-[#FF7A1A]" />
          <span className="flex-1"><b className="block text-lg">Instagram</b><span className="text-[15px] text-zinc-400">@iamyoureditorfriend</span></span><ArrowRight size={20} />
        </a>
        <a href="/hire" target="_blank" className={`${row} bg-[#EDEDED] hover:bg-white text-black`}>
          <span className="flex-1"><b className="block text-lg">Need a video edited?</b><span className="text-[15px] text-[#4a4a4f]">See my work and prices</span></span><ArrowRight size={20} />
        </a>
      </div>
    </div>
  );
};
