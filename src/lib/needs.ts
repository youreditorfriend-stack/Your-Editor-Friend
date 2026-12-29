// The question helper on the hire page: what the visitor needs, and whether it can be made here.
// Fixed answers only. The price always comes from KINDS in prices.ts, so it can never promise something else.
export type Lang = 'ta' | 'en';
type Words = Record<Lang, string>;
export interface Answer { label: Words; kind?: string; to?: string; ask?: boolean }
export interface Need { id: string; label: Words; words: string[]; question?: Words; answers: Answer[] }

export const NEEDS: Need[] = [
  { id: 'shop', label: { ta: 'கடை / பிராண்ட் விளம்பரம்', en: 'Shop or brand ad' },
    words: ['shop', 'store', 'offer', 'sale', 'brand', 'product', 'ads', 'ad', 'advert', 'business', 'கடை', 'விளம்பர', 'ஆஃபர்', 'பிராண்ட்', 'பிசினஸ்', 'பொருள்', 'kadai', 'vilambaram'],
    question: { ta: 'வீடியோ எப்படி வேணும்?', en: 'How should it be made?' }, answers: [
      { label: { ta: 'என்கிட்ட ஷூட் பண்ண வீடியோ இருக்கு', en: 'I have footage' }, kind: 'motion' },
      { label: { ta: 'ஷூட் இல்ல, முழுசா AI-ல வேணும்', en: 'No shoot, make it with AI' }, kind: 'ai_offer' },
      { label: { ta: '3D எழுத்து, 3D காட்சி வேணும்', en: 'With 3D scenes and letters' }, kind: 'blender' },
      { label: { ta: 'கதை மாதிரி AI விளம்பரம்', en: 'An AI ad with a story' }, kind: 'ai_story' }] },
  { id: 'talk', label: { ta: 'நான் பேசுற ரீல்', en: 'Me talking to camera' },
    words: ['talk', 'podcast', 'interview', 'reel', 'reels', 'shorts', 'caption', 'subtitle', 'personal', 'coach', 'பேசு', 'பேசற', 'ரீல்', 'பாட்காஸ்ட்', 'pesura', 'pesuradhu'],
    question: { ta: 'எந்த அளவு எடிட் வேணும்?', en: 'How much editing?' }, answers: [
      { label: { ta: 'சிம்பிள்: கட், கேப்ஷன், மியூசிக்', en: 'Simple: cuts, captions, music' }, kind: 'simple' },
      { label: { ta: 'B-roll, டிசைன் கேப்ஷன், சவுண்ட்', en: 'B-roll, designed captions, sound' }, kind: 'talking' },
      { label: { ta: '3D எழுத்து, VFX', en: '3D text and VFX' }, kind: 'flashy' }] },
  { id: 'home', label: { ta: 'வீடு / நிலம் விற்பனை', en: 'Property or real estate' },
    words: ['real estate', 'property', 'plot', 'villa', 'house', 'apartment', 'land', 'வீடு', 'நிலம்', 'பிளாட்', 'வில்லா', 'ரியல்', 'veedu', 'nilam'],
    question: { ta: 'என்ன காட்டணும்?', en: 'What should it show?' }, answers: [
      { label: { ta: 'ரூம் ரூமா வேகமா போற ரீல்', en: 'Fast moves from room to room' }, kind: 'speed' },
      { label: { ta: 'விலை, மேப், வசதிகள்', en: 'Price, map and features' }, kind: 'sales' }] },
  { id: 'title', label: { ta: 'டைட்டில் / இன்ட்ரோ', en: 'Title or intro' },
    words: ['title', 'intro', 'credit', 'movie', 'film title', 'show', 'channel', 'டைட்டில்', 'இன்ட்ரோ', 'படம்', 'சேனல்', 'padam'],
    question: { ta: 'எதுக்கு டைட்டில்?', en: 'A title for what?' }, answers: [
      { label: { ta: 'என் பெயர்ல சினிமா டைட்டில் கார்டு', en: 'My name as a cinema title card' }, to: '/titlecard' },
      { label: { ta: 'படம் / குறும்படம்', en: 'A movie or short film' }, kind: 'movie_title' },
      { label: { ta: 'யூடியூப் ஷோ / சேனல்', en: 'A YouTube show or channel' }, kind: 'show_title' }] },
  { id: 'app', label: { ta: 'ஆப் / சாஃப்ட்வேர்', en: 'App or software' },
    words: ['app', 'saas', 'software', 'startup', 'demo', 'ஆப்', 'சாஃப்ட்வேர்'],
    answers: [{ label: { ta: '', en: '' }, kind: 'saas' }] },
  { id: 'other', label: { ta: 'வேற ஏதோ', en: 'Something else' }, words: [], answers: [{ label: { ta: '', en: '' }, ask: true }] },
];

/** What somebody typed, in Tamil, English or Tamil written in English letters. Unknown words lead to "other": asked on WhatsApp, never guessed. */
export function needFor(typed: string): Need {
  const t = ` ${typed.toLowerCase().replace(/[.,!?/()'"-]/g, ' ').replace(/\s+/g, ' ')} `;
  // Tamil adds endings to a word, so only its start has to match. Short English words must match whole.
  const hit = (w: string) => /[^\x00-\x7f]/.test(w) || w.length > 5 ? t.includes(` ${w}`) : t.includes(` ${w} `) || t.includes(` ${w}s `);
  const score = (n: Need) => n.words.filter(hit).reduce((s, w) => s + w.length, 0);
  const best = [...NEEDS].sort((a, b) => score(b) - score(a))[0];
  return score(best) ? best : NEEDS[NEEDS.length - 1];
}

export const SAY = {
  title: { ta: 'உங்களுக்கு என்ன வீடியோ வேணும்?', en: 'What video do you need?' },
  type: { ta: 'இங்க எழுதுங்க', en: 'Or type it here' },
  find: { ta: 'தேடு', en: 'Find' },
  yes: { ta: 'பண்ணிடலாம்.', en: 'Yes, I make these.' },
  unsure: { ta: 'இது என்கிட்ட நேரா கேளுங்க.', en: 'Ask me about this one.' },
  unsureMore: { ta: 'வாட்ஸ்அப்ல அனுப்புங்க. பண்ண முடியுமா, எவ்ளோ ஆகும்னு சொல்றேன்.', en: 'Send it on WhatsApp. I will tell you if I can make it, and the price.' },
  from: { ta: 'ஒரு வீடியோ', en: 'One video' },
  start: { ta: 'முதல்', en: 'from' },
  like: { ta: 'இந்த மாதிரி நான் பண்ணது', en: 'Ones I made' },
  near: { ta: 'என் வேலையில சில', en: 'Some of my work' },
  chat: { ta: 'வாட்ஸ்அப்ல பேசலாம்', en: 'Talk on WhatsApp' },
  card: { ta: 'டைட்டில் கார்டு பாருங்க', en: 'See the title cards' },
  back: { ta: 'மறுபடி கேளுங்க', en: 'Ask again' },
} satisfies Record<string, Words>;

// What each kind in prices.ts means, for somebody who reads the helper in Tamil.
export const KIND_TA: Record<string, string> = {
  simple: 'உங்க வீடியோவை வெட்டி, caption, music சேர்த்து தருவேன். 60 செகண்ட் வரை.',
  talking: 'நீங்க பேசுற வீடியோக்கு b-roll, caption, sound effects. 60 செகண்ட் வரை.',
  speed: 'ரூம் ரூமா வேகமா போற மாதிரி, colour, music. 45 செகண்ட் வரை.',
  sales: 'விலை, map, வசதிகள் வீடியோ மேலயே வரும். 60 செகண்ட் வரை.',
  motion: 'நீங்க சொல்றதை விளக்குற animation. 60 செகண்ட் வரை.',
  flashy: 'வீடியோக்குள்ள 3D எழுத்து, VFX. 60 செகண்ட் வரை.',
  blender: 'உங்க வீடியோக்குள்ள 3D காட்சி, 3D எழுத்து. 60 செகண்ட் வரை.',
  trip3d: 'உங்க பயணம் 3D கார்ல, Blender, AI-ல. 60 செகண்ட் வரை.',
  ai_offer: 'AI காட்சி, உங்க உண்மையான logo, விலை. 20 செகண்ட் வரை.',
  ai_story: 'கதை, ஆட்கள், காட்சி எல்லாம் AI-ல. Edit கையால பண்ணுவேன். 30 செகண்ட் வரை.',
  ai_film: 'ஷூட் இல்லாம பிராண்ட் film. 30 செகண்ட் வரை.',
  store_ad: 'உங்க கடை இல்ல ஆஃபர் ஒரு சின்ன animation-ஆ. 10 செகண்ட் வரை.',
  movie_title: 'படத்துக்கு title design, animation. 15 செகண்ட் வரை.',
  show_title: 'உங்க show-க்கு எழுத்து, காட்சி, sound. 10 செகண்ட் வரை.',
  saas: 'உங்க app screens-ஐ animation-ஆ மாத்தி தருவேன். 30 செகண்ட் வரை.',
};
