import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Instagram, Youtube, Mail, MessageCircle, LogOut, Library, User as UserIcon, Sparkles } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { ProjectModal } from './ProjectModal';
import { AiChat } from './AiChat';
import { WHATSAPP_LINK, WHATSAPP_DISPLAY, EMAIL, INSTAGRAM_URL, YOUTUBE } from '../src/lib/site';
import { useAuth } from '../src/lib/auth';
import { usePageEnabled } from '../src/lib/store';
import { useTitleCardOffer } from '../src/lib/titlecard';
import { usePricing } from '../src/lib/pricing';
import { useOfferPrice } from '../src/lib/offerPrice';
import { OfferTimeLeft, useOfferOn } from './OfferTimer';
import { OFFER_BUNDLE, PROJECT_FILE } from '../src/config/titlecardPricing';

const TITLECARD_FROM_PRICE = PROJECT_FILE.price;

const allNavLinks = [
  { id: 'home', name: 'Home', to: '/' },
  { id: 'products', name: 'Products', to: '/products' },
  { id: 'courses', name: 'Courses', to: '/courses' },
  { id: 'contact', name: 'Contact', to: '/contact' },
];
// /hire works like a website of its own: it opens in a new tab with its own name, colours and menu.
const hireNavLinks = [
  { id: 'portfolio', name: 'Work', to: '/hire' },
  { id: 'portfolio', name: 'Prices', to: '/prices' },
  { id: 'services', name: 'Services', to: '/services' },
];

export const Layout: React.FC = () => {
  const offerOn = useOfferOn();
  const isEnabled = usePageEnabled();
  // Home is always on — it's the landing page
  const [scrolled, setScrolled] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showAiChat, setShowAiChat] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  // Item detail pages render their own fixed mobile purchase bar. When they
  // mount they flip this on to suppress the floating WhatsApp button, which
  // would otherwise sit on top of the bar.
  const [detailMode, setDetailMode] = useState(false);
  const [authError, setAuthError] = useState('');
  const location = useLocation();
  const hiring = /^\/(hire|prices|services)/.test(location.pathname);
  const navLinks = (hiring ? hireNavLinks : allNavLinks).filter(l => l.id === 'home' || isEnabled(l.id));
  // On a phone the chat buttons would lie over the offer price: they come once the visitor scrolls.
  const chatClass = location.pathname === '/contact' ? 'hidden' : offerOn && location.pathname === '/' && !scrolled ? 'max-sm:hidden' : '';
  const { user, signIn, signOut } = useAuth();
  const userMenuRef = useRef<HTMLDivElement>(null);

  const handleLogin = async () => {
    setAuthError('');
    try {
      await signIn();
    } catch (e: any) {
      const code = e?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return; // user just closed the popup — no error worth showing
      }
      setAuthError(
        code === 'auth/unauthorized-domain'
          ? 'This site isn\'t authorised in Firebase yet. Add the domain in Firebase → Authentication → Settings → Authorized domains.'
          : code === 'auth/popup-blocked'
          ? 'Your browser blocked the sign-in popup. Allow popups and try again.'
          : code === 'auth/operation-not-allowed'
          ? 'Google sign-in isn\'t enabled in Firebase yet. Enable the Google provider in Firebase → Authentication.'
          : `Sign-in failed: ${e?.message || code || 'unknown error'}`
      );
    }
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (hiring) document.title = 'Hire a Video Editor | Janish Prabu';
  }, [hiring]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setShowUserMenu(false);
  }, [location.pathname]);

  // Close user menu on outside click
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Title card launch offer: thin sale bar on top of every store page (admin → Edit orders → Settings)
  const { offer: tc, loaded: tcLoaded } = useTitleCardOffer();
  const { price: localPrice } = usePricing();
  const { price: offerPrice } = useOfferPrice();
  const saleBar = !hiring && tcLoaded && tc.bar?.on && tc.open !== false;
  // No more slots/batches: {price} = the cheapest title card price, {left} is dropped.
  const barRaw = (tc.bar?.text || 'Title card offer')
    .replace(/\s*[·|-]?\s*only \{left\}[^·|]*/i, '').replace('{left}', '').trim();
  const saleText = barRaw.includes('{price}')
    ? barRaw.replace('{price}', `₹${TITLECARD_FROM_PRICE}`)
    : `${barRaw} · from ₹${TITLECARD_FROM_PRICE}`;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] font-sans selection:bg-[#FF7A1A] selection:text-white antialiased">

      {/* Sign-in error toast */}
      <AnimatePresence>
        {authError && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[92%] max-w-md bg-[#2a0a0a] border border-[#FF7A1A]/40 rounded-xl px-4 py-3 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="text-[#FF7A1A] text-sm font-bold shrink-0">⚠</span>
              <p className="text-xs md:text-sm text-zinc-200 flex-1">{authError}</p>
              <button onClick={() => setAuthError('')} className="text-zinc-500 hover:text-white text-sm shrink-0">✕</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating WhatsApp Button — hidden on item detail pages where the
          mobile purchase bar takes the bottom of the screen */}
      {!detailMode && (
        <motion.a
          href={WHATSAPP_LINK}
          target="_blank"
          rel="noopener noreferrer"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          className={`fixed bottom-4 right-4 sm:bottom-8 sm:right-8 z-[60] bg-[#25D366] text-white p-3 sm:p-4 rounded-full shadow-2xl shadow-green-500/20 flex items-center justify-center group ${chatClass}`}
        >
          <MessageCircle size={28} fill="currentColor" className="text-white" />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs group-hover:ml-2 transition-all duration-500 whitespace-nowrap font-medium text-sm">
            Chat with me
          </span>
        </motion.a>
      )}

      {/* Floating "Ask AI" button — mobile only (desktop uses the header
          button). Sits above the WhatsApp FAB; hidden on item detail pages
          where the purchase bar owns the bottom of the screen. */}
      {!detailMode && (
        <motion.button
          onClick={() => setShowAiChat(true)}
          aria-label="Ask the AI assistant"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileTap={{ scale: 0.9 }}
          className={`sm:hidden fixed bottom-20 right-4 z-[60] bg-gradient-to-br from-[#FF7A1A] to-purple-600 text-white p-3 rounded-full shadow-2xl shadow-[#FF7A1A]/30 flex items-center justify-center ${chatClass}`}
        >
          <Sparkles size={26} className="text-white" />
        </motion.button>
      )}

      {/* Navigation — all section names always visible (no hamburger) */}
      {hiring ? (
        <nav className="fixed top-0 w-full z-50 bg-[#EDEDED] text-[#0a0a0a]">
          <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 md:h-[72px] flex items-center gap-1 md:gap-3">
            <Link to="/hire" className="mr-auto leading-[1.1]"><b className="block whitespace-nowrap text-[15px] max-[350px]:text-[13px] md:text-lg font-extrabold tracking-tight">Janish Prabu</b><span className="block text-[12px] md:text-[13px] text-[#4a4a4f]">Video editor</span></Link>
            {navLinks.map(l => <NavLink key={l.name} to={l.to} className={({ isActive }) => `h-11 px-2.5 md:px-4 grid place-items-center text-[14px] md:text-[15px] max-[350px]:px-2 ${isActive ? 'font-bold underline underline-offset-[6px] decoration-2 decoration-[#FF7A1A]' : 'font-medium text-[#4a4a4f] hover:text-black'}`}>{l.name}</NavLink>)}
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="ml-1 h-11 px-3.5 md:px-5 rounded-xl bg-[#0a0a0a] text-white text-[14px] font-bold flex items-center gap-2"><MessageCircle size={16} /> Chat</a>
          </div>
        </nav>
      ) : <nav className={`fixed top-0 w-full z-50 transition-all duration-300 border-b ${scrolled ? 'bg-[#0A0A0A]/85 backdrop-blur-xl border-white/10' : 'bg-[#0A0A0A]/60 backdrop-blur-md border-white/5'}`}>
        {saleBar && offerOn ? (
          <Link to="/" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center justify-center gap-2 bg-[#FF7A1A] text-black px-3 h-[34px] text-[12.5px] max-[350px]:text-[11px] font-bold">
            <span className="w-[7px] h-[7px] rounded-full bg-black shrink-0 animate-pulse" />
            <span className="truncate">{OFFER_BUNDLE.productIds.length} title cards {localPrice(offerPrice)} · <span className="max-sm:hidden">ends in </span><OfferTimeLeft /><span className="sm:hidden"> left</span></span>
            <span className="shrink-0 bg-black text-[#FF7A1A] rounded-full px-2.5 py-0.5 text-[11.5px]">See offer</span>
          </Link>
        ) : saleBar && (
          <Link to="/titlecard" className="flex items-center justify-center gap-2 bg-[#FF7A1A] text-black px-4 h-[34px] text-[12.5px] font-bold">
            <span className="w-[7px] h-[7px] rounded-full bg-black shrink-0 animate-pulse" />
            <span className="truncate">{saleText}</span>
            <span className="shrink-0 bg-black text-[#FF7A1A] rounded-full px-2.5 py-0.5 text-[11.5px]">See options</span>
          </Link>
        )}
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          {/* Top row: brand + auth */}
          <div className="flex justify-between items-center py-2.5 md:py-3">
            <Link to="/" className="flex items-center cursor-pointer group shrink-0">
              <span className="font-extrabold text-sm md:text-base tracking-wide">YOUR EDITOR <span className="text-[#FF7A1A]">FRIEND</span></span>
            </Link>

            <div className="flex items-center gap-2 md:gap-3">
              <button
                onClick={() => setShowAiChat(true)}
                className="hidden sm:flex bg-white text-black px-5 py-2 rounded-full text-sm font-medium hover:bg-zinc-200 transition-all active:scale-95 items-center gap-2"
              >
                Ask AI <Sparkles size={15} />
              </button>

              {user && (
                <Link to="/my-library" className="flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#FF7A1A]/15 border border-[#FF7A1A]/40 text-[#FF7A1A] text-[13px] font-bold hover:bg-[#FF7A1A]/25 transition-colors">
                  <Library size={15} /> <span>My Library</span>
                </Link>
              )}
              {user ? (
                <div className="relative" ref={userMenuRef}>
                  <button onClick={() => setShowUserMenu(v => !v)} className="flex items-center gap-2">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || 'Account'} className="w-9 h-9 rounded-full border-2 border-[#FF7A1A]/50" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#FF7A1A]/20 border-2 border-[#FF7A1A]/50 flex items-center justify-center"><UserIcon size={16} /></div>
                    )}
                  </button>
                  <AnimatePresence>
                    {showUserMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="absolute right-0 top-12 w-56 bg-[#111] border border-white/10 rounded-2xl overflow-hidden shadow-2xl"
                      >
                        <div className="px-4 py-3 border-b border-white/5">
                          <div className="text-sm font-semibold truncate">{user.displayName}</div>
                          <div className="text-xs text-zinc-500 truncate">{user.email}</div>
                        </div>
                        <Link to="/my-library" onClick={() => setShowUserMenu(false)} className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-white/5 transition-colors">
                          <Library size={15} className="text-[#FF7A1A]" /> My Library
                        </Link>
                        <button onClick={() => { signOut(); setShowUserMenu(false); }} className="w-full flex items-center gap-3 px-4 py-3 text-sm text-zinc-400 hover:bg-white/5 transition-colors">
                          <LogOut size={15} /> Sign out
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <button
                  onClick={handleLogin}
                  className="bg-[#FF7A1A] hover:brightness-110 text-black px-3.5 md:px-5 py-1.5 md:py-2 rounded-full text-xs md:text-sm font-medium transition-all active:scale-95 flex items-center gap-1.5 md:gap-2"
                >
                  <UserIcon size={14} /> Login
                </button>
              )}
            </div>
          </div>

          {/* Bottom row: all page links, scrollable on small screens */}
          <div className="flex items-center gap-1 md:gap-2 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {navLinks.map((link) => (
              <NavLink
                key={link.name}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap px-3 md:px-4 py-1.5 rounded-full text-xs md:text-sm transition-all ${
                    isActive
                      ? 'bg-[#FF7A1A]/15 text-white font-semibold border border-[#FF7A1A]/40'
                      : 'text-zinc-400 hover:text-white border border-transparent'
                  }`
                }
              >
                {link.name}
              </NavLink>
            ))}
            {isEnabled('portfolio') && (
              <a href="/hire" target="_blank" className="order-first md:order-none md:ml-auto shrink-0 whitespace-nowrap px-3 md:px-4 py-1.5 rounded-full text-xs md:text-sm font-semibold bg-white text-black hover:bg-zinc-200">Hire an Editor</a>
            )}
          </div>
        </div>
      </nav>}

      {/* Page content */}
      <main className={saleBar ? "pt-[126px] md:pt-[146px]" : hiring ? "pt-16 md:pt-[72px]" : "pt-[92px] md:pt-28"}>
        <Outlet context={{
          openProjectModal: () => setShowProjectModal(true),
          setDetailMode,
        }} />
      </main>

      {/* Footer */}
      <footer className="py-10 md:py-16 px-6 bg-zinc-950 border-t border-white/5">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-12">
            <div className="text-center md:text-left">
              <div className="font-semibold text-lg tracking-tight mb-2">{hiring ? 'Janish Prabu' : 'YOUR EDITOR FRIEND'}</div>
              <div className="text-zinc-500 text-sm font-light">{hiring ? 'Video editor' : 'Janish Prabu · Premium Editing'}</div>
            </div>
            <div className="flex flex-wrap justify-center gap-x-8 gap-y-3">
              {navLinks.map((link) => (
                <Link key={link.name} to={link.to} className="text-sm text-zinc-400 hover:text-white transition-colors">
                  {link.name}
                </Link>
              ))}
              {!hiring && <a href="/hire" target="_blank" className="text-sm text-zinc-400 hover:text-white transition-colors">Hire an Editor</a>}
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center gap-6 pt-8 border-t border-white/5">
            <div className="flex flex-col md:flex-row items-center gap-3 md:gap-6 text-sm text-zinc-400">
              <a href={`mailto:${EMAIL}`} className="flex items-center gap-2 hover:text-white transition-colors">
                <Mail size={14} className="text-[#FF7A1A]" /> {EMAIL}
              </a>
              <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-white transition-colors">
                <MessageCircle size={14} fill="currentColor" className="text-[#25D366]" /> {WHATSAPP_DISPLAY}
              </a>
            </div>
            <div className="flex gap-5 items-center text-zinc-500">
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors"><Instagram size={20} /></a>
              <a href={YOUTUBE.url} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors"><Youtube size={20} /></a>
              <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors"><MessageCircle size={20} fill="currentColor" /></a>
            </div>
            <div className="text-zinc-600 text-[11px] uppercase tracking-[0.2em] font-medium">&copy; {new Date().getFullYear()} Your Editor Friend</div>
          </div>
          <p className="mt-6 text-center text-[12px] text-zinc-500">This site records which pages and buttons are used, to make it better. It does not record what you type.</p>
        </div>
      </footer>

      <ProjectModal open={showProjectModal} onClose={() => setShowProjectModal(false)} />
      <AiChat open={showAiChat} onClose={() => setShowAiChat(false)} />
    </div>
  );
};

interface LayoutContext {
  openProjectModal: () => void;
  setDetailMode: (v: boolean) => void;
}

// Hook for pages to open the "Start Your Project" modal from the shared layout
export const useProjectModal = () =>
  useOutletContext<LayoutContext>();

// Item detail pages use this to suppress the floating WhatsApp button while
// their mobile purchase bar owns the bottom of the screen.
export const useDetailContext = () => useOutletContext<LayoutContext>();
