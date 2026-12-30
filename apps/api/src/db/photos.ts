import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
/** Real product photographs for the demo catalogue. Sources and licence: photos/CREDITS.md. */
export const photo = (name: string) => readFile(new URL(`./photos/${name}.jpg`, import.meta.url));
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/** Recolours only the red or pink product in a photograph, keeping its light and shadow. `from` is how colourful a pixel must be to count as product. */
export async function tint(src: Buffer, hex: string, from = 60, halves = 1) {
  const { data: d, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = info.width * info.height, mask = new Float32Array(n), to = rgb(hex), refs: number[] = [];
  for (let i = 0; i < n; i++) { const r = d[i * 3]!, g = d[i * 3 + 1]!, b = d[i * 3 + 2]!, c = r - Math.min(g, b); if (r >= g && r >= b && Math.abs(g - b) < c * 0.62) mask[i] = Math.min(1, Math.max(0, (c - from * 0.6) / (from * 0.4))); }
  for (let h = 0; h < halves; h++) { const l: number[] = []; for (let i = 0; i < n; i += 7) if (mask[i]! > 0.9 && Math.floor(((i % info.width) / info.width) * halves) === h) l.push(lum(d[i * 3]!, d[i * 3 + 1]!, d[i * 3 + 2]!)); l.sort((a, b) => a - b); refs[h] = l[l.length >> 1] || 128; }
  for (let i = 0; i < n; i++) { const m = mask[i]!; if (!m) continue; const k = lum(d[i * 3]!, d[i * 3 + 1]!, d[i * 3 + 2]!) / refs[Math.floor(((i % info.width) / info.width) * halves)]!; for (let c = 0; c < 3; c++) { const v = k <= 1 ? to[c]! * k : to[c]! + (255 - to[c]!) * Math.min(1, (k - 1) * 0.55); d[i * 3 + c] = d[i * 3 + c]! * (1 - m) + v * m; } }
  return sharp(d, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 88 }).toBuffer();
}
/** A real smear of colour in the given shade. */
export const smear = async (hex: string) => tint(await photo('smear'), hex, 60);
/** A product photograph with a round sample of the shade in the corner, for packs that hide their colour. */
export async function withSample(name: string, hex: string) {
  const base = sharp(await photo(name)), { width: w = 1000, height: h = 1000 } = await base.metadata(), s = Math.round(w * 0.26), gap = Math.round(w * 0.05);
  const texture = await sharp(await smear(hex)).extract({ left: 170, top: 330, width: 300, height: 220 }).resize(s, s).composite([{ input: Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`), blend: 'dest-in' }]).png().toBuffer();
  const ring = Buffer.from(`<svg width="${s + 20}" height="${s + 20}"><circle cx="${s / 2 + 10}" cy="${s / 2 + 10}" r="${s / 2 + 8}" fill="#fff"/></svg>`);
  return base.composite([{ input: ring, left: w - s - gap - 10, top: h - s - gap - 10 }, { input: texture, left: w - s - gap, top: h - s - gap }]).jpeg({ quality: 88 }).toBuffer();
}
