import React, { useEffect, useRef } from 'react';

// A silent looping preview. It loads and plays only while it is on screen, so a page full of clips stays light.
export const Clip: React.FC<{ name: string; label: string; className?: string; folder?: string; poster?: string }> = ({ name, label, className = '', folder = 'clips', poster = 'webp' }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    v.muted = true;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => { /* the picture stays */ }); else v.pause(); }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return <video ref={ref} src={`/${folder}/${name}.mp4`} poster={`/${folder}/${name}.${poster}`} aria-label={label} muted loop playsInline preload="none" className={className} />;
};
