// The newest works, best first. They open the portfolio page, above everything from the admin panel.
// Each has a 6 second muted loop and a poster in public/works/<id>.mp4 and .jpg, so nothing waits for YouTube.
// yt: paste the YouTube id once the full video is uploaded. Until then the viewer plays the short loop.
// kind: price group in prices.ts, shown as "from" because these are longer than the listed length.
export interface RecentWork { id: string; title: string; category: string; kind: string; wide?: boolean; yt?: string }

export const RECENT: RecentWork[] = [
  { id: 'ueir-3d', title: 'Ueir Organic, 3D scenes in Blender', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'palakkad-trip', title: 'Palakkad trip with a 3D car', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'ueir-65-offer', title: 'Ueir Organic, New Year offer', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'ueir-grand-sale', title: 'Ueir Organic, Grand New Year sale', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'ueir-store-offer', title: 'Ueir Organic, store offer', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'ueir-anchor-sale', title: 'Ueir Organic, New Year sale', category: 'AI + 3D ads', kind: 'blender' },
  { id: 'data-simulator', title: 'Machine data simulator', category: 'Motion graphics', kind: 'saas', wide: true },
  { id: 'blossam', title: 'Blossam Deccors', category: 'AI ads', kind: 'ai_story' },
  { id: 'stylist-site', title: 'Stylist website reveal', category: 'Motion graphics', kind: 'motion' },
  { id: 'gem-stones', title: 'Gem stones for star signs', category: 'Motion graphics', kind: 'talking' },
  { id: 'gold-dip', title: 'Gold price dip', category: 'Motion graphics', kind: 'talking' },
  { id: 'no-code-api', title: 'No-code API automation', category: 'Motion graphics', kind: 'saas', wide: true },
  { id: 'mahavel-idols', title: 'Mahavel showroom', category: 'Business reels', kind: 'talking' },
  { id: 'ueir-tea', title: 'Ueir Organic, how tea is made', category: 'AI + 3D ads', kind: 'motion' },
  { id: 'ottawa-home', title: 'Buying a home in Ottawa', category: 'Real estate', kind: 'talking' },
];
