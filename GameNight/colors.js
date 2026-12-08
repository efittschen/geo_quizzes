// Game Night's player colors: fifteen, one per player, so a room seats fifteen. The first twelve are the globe's
// (globe.js: each clear on the satellite photos and apart from the others); the last three are the colors farthest
// from those twelve that are still bright enough for the photos (a green, a magenta, a blue).
export const COLORS = ['#F2B705', '#FF5D5D', '#4DB8FF', '#C77DFF', '#FF9F45', '#5EE6A8', '#FF7AC8', '#FFFFFF', '#B4F03C', '#7C8CFF', '#FFD9A0', '#3DE0E0', '#1E9B00', '#D70FB4', '#1F4FE0'];

// The ink that reads better on a color: the dark one on the bright colors, white on the few deep ones.
const DARK = '#0B1622';
const light = hex => {
  const n = parseInt(hex.slice(1), 16), f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(n >> 16) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255);
};
export const ink = hex => (light(hex) + 0.05) / (light(DARK) + 0.05) >= 1.05 / (light(hex) + 0.05) ? DARK : '#FFFFFF';
