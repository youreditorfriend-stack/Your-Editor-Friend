// Short silent clips of the real animations (public/clips/<key>.mp4 and .webp). A product without one shows its picture.
const CLIPS: Record<string, string> = {
  "product-1794393927890": "scene",
  "product-1784754373472": "leo",
  "product-1784320953849": "karuppu",
  "product-1784322492885": "madharasi",
  "product-1784318689091": "rj",
  "product-1784323926759": "redflag",
};
export const clipOf = (productId: string) => CLIPS[productId];
