import React from 'react';

// A new version of the site removes the old files. A page opened before that then cannot load its next part:
// one reload brings the new version. The time stops a reload loop.
function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem('yef-reload') || 0) < 30_000) return false;
    sessionStorage.setItem('yef-reload', String(Date.now()));
  } catch { return false; }
  window.location.reload();
  return true;
}
window.addEventListener('vite:preloadError', e => { if (reloadOnce()) e.preventDefault(); });

// If something on a page breaks, the visitor gets a way on instead of an empty screen.
export class CrashGuard extends React.Component<{ children: React.ReactNode }, { broken: boolean }> {
  declare props: { children: React.ReactNode };
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: Error) { console.error('Page broke:', e); }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="min-h-screen bg-[#080808] text-white grid place-items-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-extrabold">Something went wrong</h1>
          <p className="text-zinc-400 mt-2">Reload the page. If you paid, your purchase is safe.</p>
          <div className="flex flex-wrap justify-center gap-3 mt-6">
            <button onClick={() => window.location.reload()} className="bg-[#FF7A1A] text-black font-bold rounded-xl px-6 py-3">Reload</button>
            <a href="https://wa.me/916374343169" className="border border-white/20 font-bold rounded-xl px-6 py-3">WhatsApp me</a>
          </div>
        </div>
      </div>
    );
  }
}
