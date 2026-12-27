import React from 'react';
import { ArrowRight, Check, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Clip } from './Clip';
import { clipOf } from '../src/config/productClips';
import { titleCardOf } from '../src/config/titlecardPricing';
import { usePricing } from '../src/lib/pricing';
import { usePurchase, useResumeIntent } from '../src/lib/purchase';
import type { Product } from '../src/lib/store';

// "Leo Vijay Title card | Jana nayagan Special" and "Faceless_reel_file" are store names; cards show the short part.
export const shortName = (p: Product) => {
  const t = titleCardOf(p.id);
  if (t) return /card/i.test(t.name) ? t.name : `${t.name} title card`;
  return p.name.replace(/[^\p{L}\p{N}\s|&'–-]/gu, ' ').split(/\||\s[–-]\s|- /)[0].replace(/\s+/g, ' ').trim();
};

const Media: React.FC<{ p: Product; wide?: boolean }> = ({ p, wide }) => {
  const clip = clipOf(p.id);
  if (clip) return <Clip name={clip} label={`${shortName(p)} preview`} className="block w-full aspect-video object-contain bg-black" />;
  return <img src={p.image} alt={shortName(p)} loading="lazy" decoding="async" className={`block w-full bg-black object-contain ${wide ? 'aspect-video' : 'aspect-square'}`} />;
};

const PaidCard: React.FC<{ p: Product; big?: boolean }> = ({ p, big }) => {
  const { owns, buy, paying } = usePurchase();
  const { price } = usePricing();
  useResumeIntent(p);
  const card = titleCardOf(p.id);
  const btn = 'flex-1 h-11 rounded-xl font-bold text-[14px] flex items-center justify-center gap-1.5 whitespace-nowrap';
  return (
    <article className={`rounded-2xl overflow-hidden border border-white/[0.08] bg-[#131313] ${big ? 'md:col-span-3' : 'md:col-span-2'}`}>
      <Link to={`/products/${p.id}`} className="block"><Media p={p} wide /></Link>
      <div className="p-3.5 md:p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[16px] md:text-[17px] font-bold leading-tight"><Link to={`/products/${p.id}`} className="hover:text-[#FF7A1A]">{shortName(p)}</Link></h3>
          <span className="whitespace-nowrap"><b className="text-[20px] font-extrabold tracking-tight">{price(p.price)}</b>{!!p.originalPrice && p.originalPrice > p.price && <s className="text-zinc-500 text-[13px] ml-1.5">{price(p.originalPrice)}</s>}</span>
        </div>
        <div className="flex gap-2 mt-3">
          {owns(p.id)
            ? <Link to="/my-library" className={`${btn} bg-white text-black`}><Check size={15} /> In your library</Link>
            : <button onClick={() => buy(p)} disabled={paying === p.id} className={`${btn} bg-[#FF7A1A] text-black hover:brightness-110 active:scale-[.98] transition disabled:opacity-60`}>{paying === p.id ? 'Opening…' : 'Buy now'}</button>}
          <Link to={card ? `/titlecard?card=${card.key}` : `/products/${p.id}`} className={`${btn} border border-white/15 hover:border-white/40 transition`}>{card ? <>Edit for me{card.editPrice ? ` ₹${card.editPrice}` : ''}</> : 'See details'}</Link>
        </div>
      </div>
    </article>
  );
};

const FreeCard: React.FC<{ p: Product }> = ({ p }) => {
  const { owns, claimFree, isLoggedIn } = usePurchase();
  const [busy, setBusy] = React.useState(false);
  useResumeIntent(p);
  const btn = 'w-full h-11 rounded-xl font-bold text-[14px] flex items-center justify-center gap-1.5 mt-3';
  return (
    <article className="rounded-2xl overflow-hidden border border-white/[0.08] bg-[#131313] flex flex-col">
      <Link to={`/products/${p.id}`} className="block"><Media p={p} wide /></Link>
      <div className="p-3 md:p-4 flex flex-col flex-1">
        <h3 className="text-[14px] md:text-[16px] font-bold leading-tight flex-1"><Link to={`/products/${p.id}`} className="hover:text-[#FF7A1A]">{shortName(p)}</Link></h3>
        {owns(p.id)
          ? <Link to="/my-library" className={`${btn} bg-white text-black`}><Download size={15} /> Download</Link>
          : <button disabled={busy} onClick={async () => { setBusy(true); try { await claimFree(p); } finally { setBusy(false); } }} className={`${btn} border border-[#FF7A1A] text-[#FF7A1A] hover:bg-[#FF7A1A] hover:text-black transition disabled:opacity-60`}>{busy ? 'Opening…' : isLoggedIn ? 'Get it free' : 'Log in, get it free'}</button>}
      </div>
    </article>
  );
};

const Head: React.FC<{ title: string; sub: string; to?: string }> = ({ title, sub, to }) => (
  <div className="flex items-end justify-between gap-4 mb-4 md:mb-6">
    <div>
      <h2 className="text-[24px] md:text-[34px] font-extrabold tracking-tight leading-[1.1]">{title}</h2>
      <p className="text-zinc-400 text-[14px] md:text-base mt-1">{sub}</p>
    </div>
    {to && <Link to={to} className="shrink-0 text-[13px] md:text-sm text-zinc-400 hover:text-white flex items-center gap-1 whitespace-nowrap">View all <ArrowRight size={14} /></Link>}
  </div>
);

/** Paid templates, each one playing. Best sellers and featured ones first. */
export const PaidShelf: React.FC<{ products: Product[] }> = ({ products }) => {
  const rank = (p: Product) => (clipOf(p.id) ? 4 : 0) + (p.bestSeller ? 2 : 0) + (p.featured ? 1 : 0);
  const list = [...products].sort((a, b) => rank(b) - rank(a));
  if (!list.length) return null;
  // Two in the first row on a computer when three would leave a hole in the last one.
  const wide = list.length % 3 === 2 ? 2 : 0;
  return (
    <section id="shop" className="scroll-mt-28 pt-12 md:pt-20">
      <Head title="Watch it. Then make it yours." sub="After Effects templates. Buy once, download any time." to="/products" />
      <div className="grid sm:grid-cols-2 md:grid-cols-6 gap-3 md:gap-4">
        {list.map((p, i) => <PaidCard key={p.id} p={p} big={i < wide} />)}
      </div>
    </section>
  );
};

/** Free packs, kept apart from the paid ones so nobody has to guess which is which. */
export const FreeShelf: React.FC<{ products: Product[] }> = ({ products }) => {
  const list = freeOrder(products);
  if (!list.length) return null;
  return (
    <section id="free" className="scroll-mt-28 pt-12 md:pt-20">
      <Head title="First time here? Start free." sub="Log in with Google once. The file is yours in My Library." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4">
        {list.map(p => <FreeCard key={p.id} p={p} />)}
      </div>
    </section>
  );
};
/** Project files first: they are the closest thing to trying a paid template. */
export const freeOrder = (products: Product[]) => {
  const rank = (p: Product) => (clipOf(p.id) ? 0 : /project|reel/i.test(p.name) ? 1 : 2);
  return products.filter(p => p.free).sort((a, b) => rank(a) - rank(b));
};
