// Canvas-made textures: grit noise, shop signboards (English + Devanagari),
// rooftop hoardings, cast-iron balcony railings.
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { srgb = true, repeat = false, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// ------------------------------------------------------------------ tileable grit noise (R: fine, G: blotchy, B: cracks)
let _noise;
export function noiseTexture() {
  if (_noise) return _noise;
  const N = 256;
  const [c, g] = canvas(N, N);
  const img = g.createImageData(N, N);
  const r = rnd(41);
  const grid = (cells) => { const a = []; for (let i = 0; i < cells * cells; i++) a.push(r()); return a; };
  const sample = (a, cells, x, y) => {
    const fx = (x / N) * cells, fy = (y / N) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const at = (i, j) => a[((j % cells) + cells) % cells * cells + (((i % cells) + cells) % cells)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
  const g4 = grid(4), g8 = grid(8), g16 = grid(16), g32 = grid(32), g64 = grid(64), g128 = grid(128);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fine = sample(g128, 128, x, y) * 0.5 + sample(g64, 64, x, y) * 0.3 + r() * 0.2;
    const blot = sample(g4, 4, x, y) * 0.45 + sample(g8, 8, x, y) * 0.3 + sample(g16, 16, x, y) * 0.17 + sample(g32, 32, x, y) * 0.08;
    const i = (y * N + x) * 4;
    img.data[i] = fine * 255; img.data[i + 1] = blot * 255; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // hairline cracks into blue
  g.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 26; k++) {
    let x = r() * N, y = r() * N, a = r() * 6.28;
    g.strokeStyle = `rgba(${0},${0},${0},0)`;
    for (let s = 0; s < 40; s++) {
      const nx = x + Math.cos(a) * 3, ny = y + Math.sin(a) * 3;
      for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(nx + ox, ny + oy);
        g.strokeStyle = 'rgba(255,255,0,0.9)'; g.globalCompositeOperation = 'multiply'; g.lineWidth = 0.8; g.stroke();
      }
      x = nx; y = ny; a += (r() - 0.5) * 0.9;
    }
  }
  g.globalCompositeOperation = 'source-over';
  _noise = tex(c, { srgb: false, repeat: true });
  return _noise;
}

// ------------------------------------------------------------------ shop signs (4:1), 4 columns x 16 rows
const SIGNS = [
  ['SHREE GANESH', 'GENERAL STORES', '#f2c230', '#1c1916', 'श्री गणेश'],
  ['KYANI & CO.', 'BAKERY · EST. 1904', '#efe6d2', '#7a1f1a'],
  ['NEW EMPIRE', 'TAILORS', '#1f5fa0', '#fff'],
  ['BOMBAY', 'CHEMISTS', '#2f8f83', '#fff', 'औषधालय'],
  ['XEROX · STD', 'LAMINATION', '#d9412b', '#fff'],
  ['MEHERNOSH', 'IRANI CAFÉ', '#2c3a2e', '#f2d79b'],
  ['JAI HIND', 'VADA PAV', '#e46f2e', '#fff', 'वडा पाव'],
  ['PARSI DAIRY', 'FARM', '#efe6d2', '#1f5fa0'],
  ['CONTRACTOR', 'OPTICIANS', '#141414', '#f2c230'],
  ['SAI KRUPA', 'PAAN CORNER', '#2f6f2a', '#fff', 'पान'],
  ['STRAND', 'BOOK STALL', '#7a1f1a', '#f2e3c6'],
  ['GOLDEN', 'JEWELLERS', '#3a1f4a', '#f2c230', 'ज्वेलर्स'],
  ['NATRAJ', 'SAREES', '#c43b6c', '#fff'],
  ['UDIPI', 'LUNCH HOME', '#f0b429', '#7a1f1a', 'उडपी'],
  ['FORT', 'WATCH CO.', '#efe6d2', '#141414'],
  ['ASHOK', 'ELECTRICALS', '#1f5fa0', '#f2c230'],
  ['KALA GHODA', 'ART SUPPLIES', '#141414', '#efe6d2'],
  ['SHIV SAGAR', 'PURE VEG', '#2f8f83', '#f2c230', 'शिव सागर'],
  ['COLABA', 'CAUSEWAY CO.', '#d9412b', '#f2e3c6'],
  ['NAZ', 'HAIR CUTTING', '#efe6d2', '#c8312b'],
  ['BHATIA', 'TRAVELS', '#f2c230', '#1f5fa0'],
  ['MARINE', 'STATIONERS', '#455a64', '#fff'],
  ['BADSHAH', 'COLD DRINK', '#c8312b', '#f2c230', 'बादशाह'],
  ['HIRA', 'MOBILE REPAIR', '#141414', '#2fd3c4'],
  ['DHOBI', 'DRY CLEAN', '#1f5fa0', '#fff', 'धोबी'],
  ['SASSOON', 'FISH MART', '#2f6f9f', '#fff'],
  ['ZOROASTRIAN', 'CO-OP BANK', '#efe6d2', '#2c3a2e'],
  ['RAJ', 'FOOTWEAR', '#7b4ea0', '#fff'],
  ['TAJ', 'PHOTO STUDIO', '#141414', '#f2c230'],
  ['GOKUL', 'SWEETS', '#f0b429', '#c8312b', 'गोकुल'],
  ['MUMBADEVI', 'HARDWARE', '#e46f2e', '#141414', 'मुंबादेवी'],
  ['KAIZAD', 'DIGITAL STUDIO', '#f2c230', '#141414'],
  ['ALLIBHOY', 'PERFUMERS', '#2c3a2e', '#f2d79b'],
  ['DEEPAK', 'MEDICAL', '#2f8f83', '#fff', 'मेडिकल'],
  ['GLOBE', 'RADIO HOUSE', '#d9412b', '#fff'],
  ['SARDAR', 'PAV BHAJI', '#f2c230', '#c8312b', 'सरदार'],
  ['OVAL', 'SPORTS', '#2f6f2a', '#fff'],
  ['MERWAN', 'CAKE SHOP', '#efe6d2', '#7a1f1a'],
  ['LAXMI', 'VASTRA BHANDAR', '#c43b6c', '#f2c230', 'लक्ष्मी'],
  ['GATEWAY', 'GUEST HOUSE', '#1f5fa0', '#fff'],
  ['BARISTA BOYS', 'COFFEE', '#141414', '#efe6d2'],
  ['ANAND', 'PRINTERS', '#455a64', '#f2c230'],
  ['NAVJIVAN', 'BOOK DEPOT', '#7a1f1a', '#fff', 'नवजीवन'],
  ['APOLLO', 'BUNDER TOURS', '#2f6f9f', '#f2c230'],
  ['CHHABRA', 'TEXTILES', '#e46f2e', '#fff'],
  ['NEW INDIA', 'TIFFIN SERVICE', '#2f8f83', '#f2e3c6'],
  ['MODERN', 'OPTICALS', '#efe6d2', '#1f5fa0'],
  ['BAGHDADI', 'RESTAURANT', '#c8312b', '#fff'],
  ['SURTI', 'FARSAN', '#f0b429', '#2c3a2e', 'सुरती'],
  ['BOMBAY', 'TALKIES CO.', '#3a1f4a', '#efe6d2'],
  ['GUPTA', 'XEROX', '#1f5fa0', '#fff'],
  ['ROYAL', 'TOBACCO', '#7a1f1a', '#f2c230'],
  ['IRANI', 'CHAI', '#2c3a2e', '#efe6d2', 'चाय'],
  ['DHARAMSI', 'STORES', '#f2c230', '#141414'],
  ['SAINT', 'XAVIER TUTORIALS', '#455a64', '#fff'],
  ['MAHIM', 'HALWA', '#e46f2e', '#fff3d4'],
  ['ELPHINSTONE', 'HOUSE', '#efe6d2', '#141414'],
  ['PRINCE', 'MEN\'S WEAR', '#141414', '#c8312b'],
  ['VICTORIA', 'ICE CREAM', '#c43b6c', '#fff'],
  ['MOTI', 'MAHAL', '#2f6f2a', '#f2c230', 'मोती'],
  ['HORNIMAN', 'TRADERS', '#7a1f1a', '#efe6d2'],
  ['STANDARD', 'BATTERIES', '#1f5fa0', '#f2c230'],
  ['NEW', 'KULFI CENTRE', '#f0b429', '#1f5fa0', 'कुल्फी'],
  ['ADARSH', 'CLINIC', '#efe6d2', '#2f8f83'],
];
export const SIGN_COLS = 4, SIGN_ROWS = 16;
let _signs;
export function signAtlas() {
  if (_signs) return _signs;
  const W = 1024, H = 1024, cw = W / SIGN_COLS, ch = H / SIGN_ROWS;
  const [c, g] = canvas(W, H);
  const r = rnd(9);
  SIGNS.slice(0, SIGN_COLS * SIGN_ROWS).forEach(([a, b, bg, fg, deva], i) => {
    const x = (i % SIGN_COLS) * cw, y = Math.floor(i / SIGN_COLS) * ch;
    g.save();
    g.translate(x, y);
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    // painted-board wear
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, ch - 6, cw, 6);
    g.strokeStyle = fg; g.globalAlpha = 0.85; g.lineWidth = 2; g.strokeRect(5, 5, cw - 10, ch - 10); g.globalAlpha = 1;
    g.fillStyle = fg; g.textBaseline = 'middle';
    const hasDeva = !!deva;
    const textW = hasDeva ? cw * 0.66 : cw - 20;
    g.font = `700 ${Math.round(ch * 0.38)}px "Hanken Grotesk", Arial, sans-serif`;
    let s = Math.min(1, textW / g.measureText(a).width);
    g.save(); g.translate(hasDeva ? 12 : cw / 2, ch * 0.36); g.scale(s, 1); g.textAlign = hasDeva ? 'left' : 'center'; g.fillText(a, 0, 0); g.restore();
    g.font = `600 ${Math.round(ch * 0.22)}px "DM Mono", monospace`;
    s = Math.min(1, textW / g.measureText(b).width);
    g.save(); g.translate(hasDeva ? 12 : cw / 2, ch * 0.74); g.scale(s, 1); g.textAlign = hasDeva ? 'left' : 'center'; g.fillText(b, 0, 0); g.restore();
    if (hasDeva) {
      g.font = `700 ${Math.round(ch * 0.4)}px "Nirmala UI", "Mangal", "Noto Sans Devanagari", sans-serif`;
      g.textAlign = 'center';
      const dw = g.measureText(deva).width; const ds = Math.min(1, (cw * 0.3) / dw);
      g.save(); g.translate(cw * 0.83, ch * 0.52); g.scale(ds, 1); g.fillText(deva, 0, 0); g.restore();
    }
    // dust and sun-fade
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`; g.fillRect(r() * cw, r() * ch, r() * 30, r() * 4); }
    g.restore();
  });
  _signs = tex(c);
  return _signs;
}
export function signUV(i) {
  i = ((i % (SIGN_COLS * SIGN_ROWS)) + SIGN_COLS * SIGN_ROWS) % (SIGN_COLS * SIGN_ROWS);
  const u0 = (i % SIGN_COLS) / SIGN_COLS, v1 = 1 - Math.floor(i / SIGN_COLS) / SIGN_ROWS;
  return [u0, v1 - 1 / SIGN_ROWS, u0 + 1 / SIGN_COLS, v1];
}

// ------------------------------------------------------------------ rooftop hoardings (2:1), 2 x 4
const ADS = [
  { bg: '#c8312b', fg: '#fff', big: 'KAALI PEELI', small: 'A typeface from 400 taxi doors', tag: 'kaizadcontractor.in' },
  { bg: '#f2c230', fg: '#141414', big: 'Chai?', small: 'IRANI CHAI · BUN MASKA · SINCE 1931', tag: 'Café Mehernosh' },
  { bg: '#1f3f73', fg: '#f2e3c6', big: 'HIGH TIDE', small: 'Live tide alerts for Marine Drive', tag: 'Download free' },
  { bg: '#efe6d2', fg: '#7a1f1a', big: 'Dabba Route', small: '5,000 lunches. Zero mix-ups.', tag: 'Since 1890-ish' },
  { bg: '#2f8f83', fg: '#fff', big: 'MONSOON SALE', small: 'Umbrellas · Raincoats · Gumboots', tag: 'Crawford Market' },
  { bg: '#141414', fg: '#f2c230', big: 'THE DECO LEDGER', small: 'Every Art Deco building in Bombay', tag: 'Open archive' },
  { bg: '#e46f2e', fg: '#fff', big: 'Banganga', small: 'SOUND FESTIVAL · DEC', tag: 'Free entry' },
  { bg: '#f2e3c6', fg: '#1c1916', big: 'Bombay Brew', small: 'Cold coffee, hot afternoons', tag: 'Colaba · Fort · Bandra' },
];
let _ads;
export function adAtlas() {
  if (_ads) return _ads;
  const W = 1024, H = 1024, cw = 512, ch = 256;
  const [c, g] = canvas(W, H);
  ADS.forEach((a, i) => {
    const x = (i % 2) * cw, y = Math.floor(i / 2) * ch;
    g.save(); g.translate(x, y);
    g.fillStyle = a.bg; g.fillRect(0, 0, cw, ch);
    g.fillStyle = a.fg;
    g.font = `400 ${a.big.length > 10 ? 76 : 104}px "Instrument Serif", Georgia, serif`;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText(a.big, 30, 132);
    g.font = '500 22px "DM Mono", monospace';
    g.fillText(a.small.toUpperCase(), 32, 182);
    g.globalAlpha = 0.75; g.font = '600 18px "Hanken Grotesk", sans-serif'; g.fillText(a.tag, 32, 226); g.globalAlpha = 1;
    g.strokeStyle = a.fg; g.lineWidth = 3; g.strokeRect(12, 12, cw - 24, ch - 24);
    // weathering
    const grd = g.createLinearGradient(0, 0, 0, ch); grd.addColorStop(0, 'rgba(255,255,255,0.08)'); grd.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = grd; g.fillRect(0, 0, cw, ch);
    g.restore();
  });
  _ads = tex(c);
  return _ads;
}
export function adUV(i) {
  i = ((i % 8) + 8) % 8;
  const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / 4;
  return [u0, v1 - 0.25, u0 + 0.5, v1];
}

// ------------------------------------------------------------------ cast-iron balcony railing (alpha)
let _rail;
export function railingTexture() {
  if (_rail) return _rail;
  const [c, g] = canvas(256, 64);
  g.clearRect(0, 0, 256, 64);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 6);          // top rail
  g.fillRect(0, 58, 256, 6);         // bottom rail
  g.fillRect(0, 22, 256, 3);         // mid rail
  for (let x = 4; x < 256; x += 16) {
    g.fillRect(x, 0, 3, 64);
    g.beginPath(); g.ellipse(x + 9.5, 40, 5, 10, 0, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.arc(x + 9.5, 14, 4, 0, Math.PI * 2); g.stroke();
  }
  _rail = tex(c, { srgb: false, repeat: true });
  return _rail;
}

// ------------------------------------------------------------------ light streak (reflections on wet road / water)
let _streak;
export function streakTexture() {
  if (_streak) return _streak;
  const [c, g] = canvas(64, 256);
  const img = g.createImageData(64, 256);
  const r = rnd(5);
  for (let y = 0; y < 256; y++) {
    const along = y / 255;
    const fall = Math.pow(1 - along, 1.6) * (0.6 + 0.4 * Math.sin(y * 0.35 + r() * 2) ** 2);
    for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 31.5;
      const w = 0.25 + along * 0.75;
      const a = Math.max(0, 1 - (dx * dx) / (w * w)) * fall * (r() < 0.12 ? 0.4 : 1);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  _streak = tex(c, { srgb: false });
  return _streak;
}
