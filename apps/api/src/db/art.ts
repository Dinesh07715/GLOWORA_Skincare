import sharp from 'sharp';
/** Draws placeholder product pictures for the demo catalogue, so that no third-party photography is used. */
export type Shape = 'lipstick' | 'liquidlip' | 'foundation' | 'compact' | 'blush' | 'palette' | 'mascara' | 'kajal' | 'polish' | 'serum' | 'jar' | 'tube' | 'brush' | 'primer';
const mix = (hex: string, to: number, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
const lite = (h: string, k: number) => mix(h, 255, k), dark = (h: string, k: number) => mix(h, 0, k);
const grad = (id: string, a: string, b: string, c = a) => `<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${a}"/><stop offset=".35" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const cyl = (x: number, y: number, w: number, h: number, f: string, r = 6) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${f})"/>`;
function body(s: Shape, c: string) {
  const label = (x: number, y: number, w = 120, fill = '#fff') => `<text x="${x}" y="${y}" font-family="serif" font-size="${w / 6}" letter-spacing="3" text-anchor="middle" fill="${fill}">GLOWORA</text>`;
  switch (s) {
    case 'lipstick': return `${cyl(330, 470, 140, 250, 'case')}${cyl(342, 400, 116, 76, 'metal', 3)}<path d="M354 402V250q0-20 18-34l50-40q24-16 24 14v212z" fill="url(#col)"/><path d="M372 216l50-40q24-16 24 14v20q-40 30-92 40 0-20 18-34z" fill="${lite(c, 0.25)}"/>${label(400, 610, 110)}`;
    case 'liquidlip': return `${cyl(345, 190, 110, 230, 'case')}${cyl(350, 418, 100, 16, 'metal', 2)}${cyl(340, 432, 120, 290, 'col', 14)}<rect x="352" y="446" width="12" height="250" rx="6" fill="#fff" opacity=".35"/>${label(400, 590, 105)}`;
    case 'foundation': case 'primer': return `${cyl(352, 170, 96, 150, 'case')}${cyl(362, 318, 76, 18, 'metal', 2)}${cyl(305, 334, 190, 390, 'col', 26)}<rect x="322" y="356" width="18" height="340" rx="9" fill="#fff" opacity=".4"/>${label(400, 540, 150, s === 'primer' ? '#4a2432' : '#fff')}`;
    case 'compact': case 'blush': return `<ellipse cx="400" cy="560" rx="225" ry="150" fill="url(#case)"/><ellipse cx="400" cy="545" rx="205" ry="132" fill="${lite(c, 0.12)}"/><ellipse cx="400" cy="545" rx="182" ry="114" fill="url(#col)"/><path d="M250 520q150-70 300 0" stroke="${lite(c, 0.4)}" stroke-width="8" fill="none" opacity=".7"/><ellipse cx="400" cy="270" rx="220" ry="125" fill="url(#case)"/><ellipse cx="400" cy="275" rx="196" ry="104" fill="#dfe6ea"/><path d="M270 300l120-110M330 330l130-120" stroke="#fff" stroke-width="16" opacity=".6"/>`;
    case 'palette': { const cs = [lite(c, 0.6), lite(c, 0.35), c, dark(c, 0.25), '#caa27a', '#8d5a43', '#5b3a35', '#d8b7a6']; return `<rect x="180" y="300" width="440" height="300" rx="20" fill="url(#case)"/>${cs.map((k, i) => `<rect x="${206 + (i % 4) * 100}" y="${326 + Math.floor(i / 4) * 128}" width="88" height="112" rx="10" fill="${k}"/><path d="M${216 + (i % 4) * 100} ${352 + Math.floor(i / 4) * 128}q34-18 68 0" stroke="#fff" stroke-width="4" fill="none" opacity=".35"/>`).join('')}`; }
    case 'mascara': return `${cyl(300, 180, 64, 540, 'case', 20)}${cyl(300, 430, 64, 14, 'metal', 2)}${cyl(446, 470, 60, 250, 'case', 18)}<rect x="472" y="330" width="8" height="142" fill="#777"/>${Array.from({ length: 16 }, (_, i) => `<path d="M${450 + Math.abs(8 - i) * 0.8} ${190 + i * 9}h${52 - Math.abs(8 - i) * 1.6}" stroke="${dark(c, 0.2)}" stroke-width="5"/>`).join('')}`;
    case 'kajal': return `<g transform="rotate(24 400 450)">${cyl(376, 210, 48, 420, 'case', 8)}${cyl(376, 560, 48, 14, 'metal', 2)}<path d="M376 212l24-86 24 86z" fill="#e2c3a4"/><path d="M390 162l10-36 10 36z" fill="${c}"/></g><path d="M230 690q90-50 190-14t150-20" stroke="${c}" stroke-width="16" fill="none" stroke-linecap="round"/>`;
    case 'polish': return `${cyl(355, 190, 90, 260, 'case', 12)}<path d="M290 480q0-34 40-34h140q40 0 40 34v200q0 40-40 40H330q-40 0-40-40z" fill="url(#col)"/><rect x="306" y="480" width="16" height="200" rx="8" fill="#fff" opacity=".4"/>${label(400, 600, 150)}`;
    case 'serum': return `<ellipse cx="400" cy="190" rx="34" ry="52" fill="#33212a"/>${cyl(350, 230, 100, 80, 'metal', 6)}${cyl(300, 312, 200, 410, 'col', 34)}<rect x="330" y="450" width="140" height="170" fill="#fff" opacity=".92"/>${label(400, 530, 110, '#4a2432')}<rect x="314" y="340" width="12" height="350" rx="6" fill="#fff" opacity=".45"/>`;
    case 'jar': return `${cyl(230, 330, 340, 120, 'case', 18)}${cyl(245, 446, 310, 230, 'col', 40)}<rect x="262" y="466" width="14" height="180" rx="7" fill="#fff" opacity=".4"/>${label(400, 575, 180, '#4a2432')}`;
    case 'tube': return `<path d="M290 170h220l-20 430H310z" fill="url(#col)"/><rect x="284" y="156" width="232" height="26" rx="4" fill="${lite(c, 0.2)}"/>${cyl(318, 600, 164, 120, 'case', 10)}${label(400, 420, 150, '#4a2432')}`;
    case 'brush': return `${cyl(380, 430, 40, 300, 'case', 18)}${cyl(372, 340, 56, 96, 'metal', 4)}<path d="M372 342q-60-90-20-170 48-40 96 0 40 80-20 170z" fill="url(#col)"/>`;
  }
}
export async function art(s: Shape, color: string, bg: string, w = 1000, h = 1000, close = false) {
  const inner = `<ellipse cx="400" cy="735" rx="230" ry="26" fill="${dark(bg, 0.35)}" opacity=".28"/>${body(s, color)}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice"><defs>${grad('case', '#2b1520', '#5a3242', '#1f0e16')}${grad('metal', '#b48a5a', '#f3dcb6', '#9c7344')}${grad('col', dark(color, 0.14), lite(color, 0.18), dark(color, 0.22))}<radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${lite(bg, 0.55)}"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs><rect width="800" height="800" fill="url(#bg)"/>${close ? `<g transform="translate(-280 -260) scale(1.7)">${inner}</g>` : inner}</svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 1 }).toBuffer();
}
/** A smear of product, used as the second picture of a shade. */
export async function swatch(color: string, bg: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 800 800"><rect width="800" height="800" fill="${bg}"/><path d="M120 520C190 380 300 330 420 300s210-60 262-20c40 34-10 100-90 140s-170 60-260 110-190 90-212-10z" fill="${color}"/><path d="M190 500c90-90 210-130 400-180M230 540c100-80 200-110 360-150" stroke="${lite(color, 0.35)}" stroke-width="10" fill="none" stroke-linecap="round" opacity=".7"/><path d="M170 540c60 10 120-10 180-46" stroke="${dark(color, 0.25)}" stroke-width="12" fill="none" stroke-linecap="round" opacity=".5"/></svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 1 }).toBuffer();
}
export async function scene(items: [Shape, string][], bg: string, w: number, h: number, align: 'right' | 'center' = 'right') {
  const n = items.length, size = Math.min(h * 0.95, w * 0.95, (align === 'right' ? w * 0.6 : w) / (n * 0.62)), layers = [];
  for (const [i, [s, c]] of items.entries()) {
    const defs = `<defs>${grad('case', '#2b1520', '#5a3242', '#1f0e16')}${grad('metal', '#b48a5a', '#f3dcb6', '#9c7344')}${grad('col', dark(c, 0.14), lite(c, 0.18), dark(c, 0.22))}</defs>`;
    const x = (align === 'right' ? w * 0.4 : (w - size * (1 + (n - 1) * 0.62)) / 2) + i * size * 0.62;
    layers.push({ input: await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(size)}" height="${Math.round(size)}" viewBox="0 0 800 800">${defs}<ellipse cx="400" cy="735" rx="210" ry="22" fill="${dark(bg, 0.5)}" opacity=".3"/>${body(s, c)}</svg>`)).png({ compressionLevel: 1 }).toBuffer(), left: Math.round(Math.min(w - size, Math.max(0, x))), top: Math.round(h - size) });
  }
  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/><path d="M${w * 0.35} ${h}C${w * 0.45} ${h * 0.35} ${w * 0.75} ${h * 0.1} ${w} ${h * 0.05}V${h}z" fill="${lite(bg, 0.22)}"/></svg>`;
  return sharp(Buffer.from(back)).composite(layers).png({ compressionLevel: 1 }).toBuffer();
}
