import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { OFFER_BUNDLE, titleCardOf } from '../src/config/titlecardPricing';
import { useOfferOn } from './OfferTimer';
import { usePricing } from '../src/lib/pricing';
import { useOfferPrice } from '../src/lib/offerPrice';
import { usePurchase } from '../src/lib/purchase';

// On a title card's product page: have it edited, or take all four.
export const TitleCardUpsell: React.FC<{ productId: string }> = ({ productId }) => {
  const { price } = usePricing();
  const { price: offerPrice } = useOfferPrice();
  const { owns } = usePurchase();
  const offerOn = useOfferOn();
  const card = titleCardOf(productId);
  if (!card) return null;
  const inOffer = offerOn && OFFER_BUNDLE.productIds.includes(productId) && !owns(OFFER_BUNDLE.id);
  const row = 'flex items-center justify-between gap-3 rounded-2xl border p-4 transition';
  return (
    <div className="grid gap-2.5 mt-5">
      <Link to={`/titlecard?card=${card.key}`} className={`${row} border-[#FF7A1A]/50 bg-[#FF7A1A]/10 hover:border-[#FF7A1A]`}>
        <span><b className="block text-[15px] text-white">Want it edited for you?</b>
          <span className="text-[13px] text-zinc-400">I add your name and photo by hand. {card.editPrice ? `₹${card.editPrice}, template included.` : 'Ask the price on WhatsApp.'}</span></span>
        <ArrowRight size={18} className="shrink-0 text-[#FF7A1A]" />
      </Link>
      {inOffer && (
        <Link to="/" className={`${row} border-white/10 bg-[#131313] hover:border-white/25`}>
          <span><b className="block text-[15px] text-white">All {OFFER_BUNDLE.productIds.length} title cards for {price(offerPrice)}</b>
            <span className="text-[13px] text-zinc-400">2027 offer, ends {OFFER_BUNDLE.endsText}. Scene, Leo, Karuppu and Madharasi.</span></span>
          <ArrowRight size={18} className="shrink-0 text-[#FF7A1A]" />
        </Link>
      )}
    </div>
  );
};
