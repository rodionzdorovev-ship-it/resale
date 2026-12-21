// ===== Рессейлинг promo — deterministic frame renderer =====
const FPS = 60;
const P0 = 14.05;          // voice time where video pauses for the banner
const PD = 5.40;           // pause length (0.25 blur-in + banner 4.75 + 0.40 unblur while banner pops out)
const T_END = 53.10;       // voice timeline end (voice ends 51.88)
const F_END = T_END + PD;  // final duration

const $ = id => document.getElementById(id);
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, p) => a + (b - a) * p;
const PR = (t, a, b) => cl((t - a) / (b - a));
const E = {
  lin: x => x,
  inQ: x => x * x,
  inC: x => x * x * x,
  outQ: x => 1 - (1 - x) * (1 - x),
  outC: x => 1 - Math.pow(1 - x, 3),
  outQuint: x => 1 - Math.pow(1 - x, 5),
  io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  ioS: x => -(Math.cos(Math.PI * x) - 1) / 2,
  outBack: x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  outBackS: x => { const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  outEl: x => x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - .75) * (2 * Math.PI) / 3) + 1,
  outBounce: x => { const n1 = 7.5625, d1 = 2.75; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + .75; if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + .9375; return n1 * (x -= 2.625 / d1) * x + .984375; },
  inExpo: x => x === 0 ? 0 : Math.pow(2, 10 * x - 10),
  outExpo: x => x === 1 ? 1 : 1 - Math.pow(2, -10 * x),
};
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F') + '\u202F₽';

// pose tracks: [[t,{props},ease], ...]
function track(keys) {
  const props = new Set(); keys.forEach(k => Object.keys(k[1]).forEach(p => props.add(p)));
  // fill forward
  const full = []; let cur = {};
  keys.forEach(k => { cur = Object.assign({}, cur, k[1]); full.push([k[0], cur, k[2]]); });
  return t => {
    if (t <= full[0][0]) return full[0][1];
    for (let i = 1; i < full.length; i++) {
      if (t <= full[i][0]) {
        const a = full[i - 1], b = full[i], p = (E[b[2] || 'io'])((t - a[0]) / (b[0] - a[0])); const o = {};
        for (const k in b[1]) { const va = a[1][k] === undefined ? b[1][k] : a[1][k]; o[k] = va + (b[1][k] - va) * p; }
        return o;
      }
    }
    return full[full.length - 1][1];
  };
}
function setT(el, o) {
  if (!o || o.o <= 0.001) { el.style.visibility = 'hidden'; el.style.opacity = 0; return; }
  el.style.visibility = 'visible';
  el.style.opacity = o.o === undefined ? 1 : o.o;
  const x = o.x || 0, y = o.y || 0, s = o.s === undefined ? 1 : o.s;
  let tr = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%)`;
  if (o.ry || o.rx) tr += ` perspective(2200px) rotateX(${(o.rx || 0).toFixed(2)}deg) rotateY(${(o.ry || 0).toFixed(2)}deg)`;
  tr += ` rotate(${(o.r || 0).toFixed(2)}deg) scale(${(o.sx === undefined ? s : o.sx).toFixed(4)},${(o.sy === undefined ? s : o.sy).toFixed(4)})`;
  el.style.transform = tr;
}
const hide = el => { el.style.visibility = 'hidden'; el.style.opacity = 0; };
// pop helper: element appears at t0 with overshoot, optional exit at t1
function popS(t, t0, dur = .35, ease = 'outBack') { return E[ease](PR(t, t0, t0 + dur)); }
// slam: from big to 1
function slam(t, t0, dur = .22, from = 2.6) { const p = PR(t, t0, t0 + dur); return lerp(from, 1, E.outQuint(p)); }

// ---------- phone geometry ----------
const SW = 600 / 1170, SH = 1298 / 2532;
function focus(sx, sy, s, tx, ty) { const dx = sx * SW + 16 - 316, dy = sy * SH + 16 - 665; return { x: tx - dx * s, y: ty - dy * s, s }; }

const phonePose = track([
  [0.00, { x: 540, y: 1560, s: .86, r: -12, ry: 30, rx: 0, o: 1 }],
  [0.45, { x: 540, y: 900, s: .86, r: -3, ry: 8 }, 'outBackS'],
  [0.95, { x: 540, y: 880, s: .86, r: -2, ry: 4 }],
  [1.40, Object.assign(focus(343, 400, 1.62, 540, 780), { r: 0, ry: 0 }), 'io'],
  [2.70, Object.assign(focus(343, 400, 1.75, 540, 790), { r: 0, ry: 0 }), 'lin'],
  [3.25, { x: 540, y: 1030, s: .78, r: 4, ry: -10 }, 'io'],
  [3.94, { x: 540, y: 960, s: .84, r: 0, ry: 0 }, 'io'],
  [4.45, focus(585, 1300, 1.0, 540, 900), 'io'],
  [6.15, focus(585, 1250, 1.22, 540, 840), 'lin'],
  [6.74, { x: 520, y: 900, s: .86, r: -2, ry: 6 }, 'io'],
  [7.55, { x: 520, y: 900, s: .86, r: -2, ry: 6 }],
  [7.95, Object.assign(focus(343, 400, 1.55, 540, 720), { r: 0, ry: 0 }), 'io'],
  [9.15, Object.assign(focus(343, 400, 1.62, 540, 720), { r: 0, ry: 0 }), 'lin'],
  [9.65, { x: 540, y: 1080, s: .74, r: 3, ry: -10 }, 'io'],
  [14.05, { x: 540, y: 1060, s: .76, r: 1, ry: -4 }, 'lin'],
  [14.45, { x: 540, y: 2500, s: .76, r: 16, ry: 0 }, 'inC'],
  [16.75, { x: 540, y: 2500, s: .86, r: 10, ry: 0 }],
  [17.15, { x: 540, y: 880, s: .86, r: -2, ry: 6 }, 'outBackS'],
  [17.35, { x: 540, y: 880, s: .86, r: -2, ry: 6 }],
  [17.95, Object.assign(focus(590, 1530, 1.42, 540, 820), { r: 0, ry: 0 }), 'io'],
  [18.89, Object.assign(focus(590, 1530, 1.5, 540, 820), { r: 0, ry: 0 }), 'lin'],
  [19.20, { x: -600, y: 900, s: .86, r: -24, ry: 0 }, 'inC'],
  [22.69, { x: -600, y: 900, s: .86, r: -24, ry: 0 }],
  [22.70, { x: 540, y: 2500, s: .8, r: 0, ry: 0 }],
  [23.10, { x: 540, y: 1060, s: .76, r: 2, ry: -6 }, 'outBackS'],
  [25.30, { x: 540, y: 1040, s: .78, r: -1, ry: 4 }, 'lin'],
  [26.30, { x: 540, y: 1020, s: .8, r: 0, ry: 0 }, 'io'],
  [26.55, { x: 540, y: 880, s: .86, r: -3, ry: 10 }, 'outBackS'],
  [27.65, { x: 540, y: 870, s: .88, r: 2, ry: -8 }, 'lin'],
  [28.25, focus(585, 2370, 1.0, 540, 1180), 'io'],
  [28.60, focus(585, 2370, 1.12, 540, 1160), 'outC'],
  [29.21, focus(585, 2370, 1.12, 540, 1160), 'lin'],
  [29.50, { x: 540, y: 880, s: .86, r: 2, ry: -8 }, 'outBackS'],
  [30.55, { x: 540, y: 880, s: .86, r: -2, ry: 8 }, 'lin'],
  [30.85, { x: 540, y: 1120, s: .66, r: 0, ry: 0 }, 'io'],
  [32.90, { x: 540, y: 1100, s: .68, r: 0, ry: 0 }, 'lin'],
  [33.20, { x: 540, y: 1080, s: .7, r: -2, ry: 6 }, 'io'],
  [34.75, { x: 540, y: 1060, s: .76, r: 1, ry: -4 }, 'lin'],
  [35.05, { x: 540, y: 1040, s: .8, r: 0, ry: 0 }, 'outBack'],
  [35.70, { x: 540, y: 1040, s: .8, r: 0, ry: 0 }],
  [37.90, { x: 540, y: 1080, s: .74, r: -3, ry: 0 }, 'lin'],
  [38.33, { x: 540, y: 1080, s: .74, r: -3, ry: 0 }],
  [38.70, { x: 540, y: 1330, s: .6, r: 0, ry: 0 }, 'io'],
  [40.50, { x: 540, y: 1330, s: .6, r: 0, ry: 0 }],
  [40.90, { x: 540, y: 1060, s: .74, r: -2, ry: -26 }, 'io'],
  [43.70, { x: 540, y: 1040, s: .78, r: 2, ry: 20 }, 'ioS'],
  [44.50, { x: 540, y: 1040, s: .78, r: 2, ry: 16 }, 'lin'],
  [44.85, { x: 540, y: 2600, s: .78, r: 14, ry: 0 }, 'inC'],
  [47.60, { x: 540, y: 2600, s: .5, r: -8, ry: 0 }],
  [48.10, { x: 540, y: 860, s: .5, r: -2, ry: 0 }, 'outBackS'],
  [53.10, { x: 540, y: 850, s: .52, r: 1, ry: 0 }, 'lin'],
]);

// screens schedule [t, name, transition]
const SCR = [
  [0, '03_home_15k', 'cut'], [3.98, '01_start', 'flip'], [6.74, '03_home_15k', 'up'],
  [16.7, '02_welcome_sheet', 'cut'], [22.7, '13_published', 'cut'], [25.33, '16_buyer_chat', 'left'],
  [26.33, '06_chat', 'left'], [27.69, '07_buy', 'left'], [29.21, '23_biz', 'left'], [30.01, '24_factory', 'left'],
  [30.61, '21_levelup', 'punch'], [31.11, '22_lvl6', 'punch'], [31.61, '23_lvl8', 'punch'], [32.11, '25_lvl12', 'punch'],
  [32.97, '25_top', 'left'], [34.81, '17_king', 'punch'], [35.75, '19_home_0', 'glitch'],
  [38.33, '05_item', 'up'], [40.56, '20_home_1m', 'left'], [47.5, '25_top', 'cut'],
];
const imgs = {};
function initScreens() {
  const scr = $('scr'); const names = [...new Set(SCR.map(s => s[1]))];
  names.forEach(n => { const im = document.createElement('img'); im.className = 's'; im.src = 'assets/screens/' + n + '.png'; scr.insertBefore(im, $('island')); imgs[n] = im; });
}
function renderScreens(T) {
  let i = 0; for (let k = 0; k < SCR.length; k++) if (SCR[k][0] <= T) i = k;
  Object.values(imgs).forEach(im => { im.style.opacity = 0; im.style.transform = ''; im.style.filter = ''; });
  const [t0, name, tr] = SCR[i]; const cur = imgs[name]; const prev = i > 0 ? imgs[SCR[i - 1][1]] : null;
  const dur = tr === 'punch' ? .2 : tr === 'glitch' ? .32 : .3; const p = PR(T, t0, t0 + dur);
  const set = (im, o, t, f) => { im.style.opacity = o; im.style.transform = t || ''; im.style.filter = f || ''; };
  if (p >= 1 || tr === 'cut' || !prev || prev === cur) { set(cur, 1); return; }
  const e = E.outC(p);
  if (tr === 'left') { set(prev, 1, `translateX(${-260 * e}px)`, `brightness(${1 - .5 * e})`); set(cur, 1, `translateX(${600 * (1 - e)}px)`); cur.style.boxShadow = '-20px 0 40px rgba(0,0,0,.4)'; }
  else if (tr === 'up') { set(prev, 1, `translateY(${-200 * e}px)`, `brightness(${1 - .5 * e})`); set(cur, 1, `translateY(${1298 * (1 - e)}px)`); }
  else if (tr === 'flip') { if (p < .5) set(prev, 1, `scaleX(${1 - E.inQ(p * 2)})`); else set(cur, 1, `scaleX(${E.outQ((p - .5) * 2)})`); }
  else if (tr === 'punch') { set(prev, 1); set(cur, e, `scale(${1.25 - .25 * e})`); }
  else if (tr === 'glitch') { const f = Math.floor(T * 60); const sw = (f % 4) < 2; const j = (rng(f)() - .5) * 60 * (1 - p); set(sw ? cur : prev, 1, `translateX(${j}px)`, `hue-rotate(${sw ? 90 : 0}deg) saturate(2)`); }
}

// ---------- particles ----------
const COINB = [ // t, x, y, n, mode
  [3.52, 540, 330, 24, 'burst'], [25.78, 540, 420, 18, 'burst'], [34.84, 540, 640, 22, 'burst'],
  [36.35, 540, -120, 22, 'rain'], [43.82, 540, 300, 26, 'burst'], [51.06, 540, 800, 20, 'burst'], [39.88, 540, 660, 10, 'burst'],
];
const CONFB = [[30.64, 540, 800, 34], [31.14, 540, 800, 26], [31.64, 540, 800, 26], [32.14, 540, 800, 26], [34.84, 540, 700, 70], [43.82, 540, 320, 80], [51.06, 540, 820, 64], [15.63, 540, 880, 40]];
const PUFFB = [[6.32, 700, 1180, 9], [13.30, 540, 1060, 10], [15.63, 540, 880, 14], [43.82, 540, 300, 10], [48.14, 540, 300, 8]];
const COLS = ['#cf2a1f', '#ffd54a', '#1a8cff', '#119a4a', '#7b3fe4', '#ff7a00', '#ffffff'];
const parts = [];
function initParticles() {
  COINB.forEach((b, bi) => { const r = rng(100 + bi); for (let i = 0; i < b[3]; i++) { const el = document.createElement('div'); el.className = 'a coin'; el.textContent = '₽'; $('coins').appendChild(el);
    const rain = b[4] === 'rain';
    parts.push({ el, kind: 'coin', t0: b[0] + (rain ? r() * .9 : r() * .05), x0: rain ? 60 + r() * 960 : b[1], y0: rain ? -120 - r() * 200 : b[2], vx: rain ? (r() - .5) * 80 : (r() - .5) * 1900, vy: rain ? 500 + r() * 500 : -700 - r() * 1500, g: 2600, w: 6 + r() * 10, s: .7 + r() * .6, life: rain ? 2.6 : 1.9, rot: (r() - .5) * 60 }); } });
  CONFB.forEach((b, bi) => { const r = rng(300 + bi); for (let i = 0; i < b[3]; i++) { const el = document.createElement('div'); el.className = 'a conf'; el.style.background = COLS[Math.floor(r() * COLS.length)]; $('confs').appendChild(el);
    const ang = r() * Math.PI * 2, sp = 600 + r() * 1700; parts.push({ el, kind: 'conf', t0: b[0], x0: b[1], y0: b[2], vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 900, g: 1500, k: 2.2, w: 8 + r() * 14, rz: r() * 360, wz: (r() - .5) * 900, s: .8 + r() * .8, life: 2.4 }); } });
  PUFFB.forEach((b, bi) => { const r = rng(500 + bi); for (let i = 0; i < b[3]; i++) { const el = document.createElement('div'); el.className = 'a puff'; $('puffs').appendChild(el);
    const ang = r() * Math.PI * 2; parts.push({ el, kind: 'puff', t0: b[0], x0: b[1] + Math.cos(ang) * 200, y0: b[2] + Math.sin(ang) * 80, vx: Math.cos(ang) * (200 + r() * 260), vy: Math.sin(ang) * (80 + r() * 120) - 40, s: .8 + r() * 1.2, life: .9 }); } });
}
function renderParticles(T) {
  for (const p of parts) {
    const t = T - p.t0;
    if (t < 0 || t > p.life) { if (p.el.style.visibility !== 'hidden') hide(p.el); continue; }
    if (p.kind === 'coin') {
      const x = p.x0 + p.vx * t, y = p.y0 + p.vy * t + .5 * p.g * t * t;
      const o = Math.min(1, (p.life - t) / .35), s = p.s * Math.min(1, t / .08);
      setT(p.el, { x, y, s: 1, sx: s * Math.cos(p.w * t), sy: s, r: p.rot * t, o });
    } else if (p.kind === 'conf') {
      const e = (1 - Math.exp(-p.k * t)) / p.k;
      const x = p.x0 + p.vx * e, y = p.y0 + (p.vy + p.g / p.k) * e - p.g * t / p.k;
      setT(p.el, { x, y, s: 1, sx: p.s, sy: p.s * Math.cos(p.w * t), r: p.rz + p.wz * t, o: Math.min(1, (p.life - t) / .5) });
    } else {
      const e = E.outC(t / p.life);
      setT(p.el, { x: p.x0 + p.vx * e, y: p.y0 + p.vy * e, s: p.s * (0.5 + e * 1.4), o: .85 * (1 - e) });
    }
  }
}

// ---------- shakes & flashes ----------
const SHAKES = [[1.38, 10], [3.52, 22], [6.30, 16], [9.50, 8], [11.06, 8], [12.95, 12], [13.28, 18], [15.63, 26], [17.97, 10], [20.12, 8], [22.24, 8], [25.78, 14], [28.62, 14], [30.64, 8], [31.14, 8], [31.64, 8], [32.14, 8], [34.84, 18], [35.50, 26], [35.92, 16], [36.62, 12], [39.88, 12], [43.82, 26], [48.14, 18], [50.95, 10], [51.06, 18]];
const FLASH = [[3.52, .55], [15.63, .6], [34.84, .5], [43.82, .6], [51.06, .35]];
function shake(T) { let x = 0, y = 0, r = 0; for (const [t0, a] of SHAKES) { const t = T - t0; if (t < 0 || t > .6) continue; const d = a * Math.exp(-t * 9); x += d * Math.sin(t * 2 * Math.PI * 23); y += d * Math.cos(t * 2 * Math.PI * 19); r += d * .03 * Math.sin(t * 2 * Math.PI * 13); } return { x, y, r }; }
function flash(T) { let o = 0; for (const [t0, a] of FLASH) { const t = T - t0; if (t >= 0 && t < .5) o += a * Math.exp(-t * 12); } return Math.min(1, o); }

// ---------- subtitles ----------
const CHUNK_STARTS = [0, 4, 8, 11, 12, 14, 17, 21, 24, 26, 29, 31, 33, 35, 38, 41, 42, 45, 47, 49, 52, 55, 56, 59, 61, 64, 67, 70, 72, 75, 80, 83, 86, 88, 92, 94, 97, 100, 104, 106, 109, 111, 114, 117, 121];
const chunks = [];
function initSubs() {
  for (let c = 0; c < CHUNK_STARTS.length; c++) {
    const a = CHUNK_STARTS[c], b = c + 1 < CHUNK_STARTS.length ? CHUNK_STARTS[c + 1] : WORDS.length;
    const el = document.createElement('div'); el.className = 'chunk';
    const ws = [];
    for (let i = a; i < b; i++) { const sp = document.createElement('span'); sp.className = 'w'; sp.textContent = WORDS[i][0]; el.appendChild(sp); el.appendChild(document.createTextNode(' ')); ws.push({ el: sp, t: WORDS[i][1], e: WORDS[i][2] }); }
    $('subs').appendChild(el);
    const start = WORDS[a][1] - .06;
    const lastEnd = WORDS[b - 1][2];
    const nextStart = b < WORDS.length ? WORDS[b][1] - .06 : 99;
    const end = Math.min(nextStart, lastEnd + .45);
    chunks.push({ el, ws, start, end });
  }
}
function renderSubs(T) {
  for (const c of chunks) {
    if (T < c.start || T >= c.end) { if (c.el.style.opacity !== '0') c.el.style.opacity = 0; continue; }
    const p = PR(T, c.start, c.start + .14), q = PR(T, c.end - .08, c.end);
    c.el.style.opacity = Math.min(E.outC(p) * 1, 1 - q);
    c.el.style.transform = `translateY(${(1 - E.outBack(p)) * 34}px) scale(${.86 + .14 * E.outBack(p)})`;
    for (let i = 0; i < c.ws.length; i++) {
      const w = c.ws[i]; const nt = i + 1 < c.ws.length ? c.ws[i + 1].t : c.end;
      const on = T >= w.t - .03 && T < nt - .03;
      w.el.classList.toggle('on', on);
      const k = PR(T, w.t - .03, w.t + .14); const bump = on ? 1 + .13 * Math.sin(Math.PI * k) : 1;
      w.el.style.transform = `scale(${bump.toFixed(3)})`;
    }
  }
}

// ---------- chart ----------
const CH_PTS = (() => { const r = rng(77); const pts = []; for (let i = 0; i <= 24; i++) { const x = i / 24 * 860 + 20; const base = 380 - Math.pow(i / 24, 1.6) * 330; pts.push([x, base + (r() - .5) * 46 * (i % 2 ? 1 : -.4)]); } pts[0][1] = 385; pts[24][1] = 40; return pts; })();
function renderChart(p) {
  const n = CH_PTS.length - 1, f = p * n, k = Math.floor(f), fr = f - k;
  const pts = CH_PTS.slice(0, k + 1);
  if (k < n) pts.push([lerp(CH_PTS[k][0], CH_PTS[k + 1][0], fr), lerp(CH_PTS[k][1], CH_PTS[k + 1][1], fr)]);
  const d = 'M ' + pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L ');
  $('chartLine').setAttribute('d', d);
  const last = pts[pts.length - 1];
  $('chartFill').setAttribute('d', d + ` L ${last[0].toFixed(1)} 420 L 20 420 Z`);
  $('chartDot').setAttribute('cx', last[0]); $('chartDot').setAttribute('cy', last[1]);
}

// ---------- main scene render (voice time T) ----------
let routeLen = 0;
function renderScene(T) {
  // background
  const kz = 1.06 + .04 * Math.sin(T * .21);
  $('kraft').style.transform = `translate(${Math.sin(T * .13) * 30}px,${Math.cos(T * .1) * 40}px) scale(${kz})`;
  let dark = 0; dark = Math.max(dark, PR(T, 35.49, 35.62) * (1 - PR(T, 38.2, 38.45)));
  $('dark').style.opacity = (dark * .93).toFixed(3);
  $('redflash').style.opacity = (Math.max(0, .55 * Math.exp(-(T - 35.49) * 7)) * (T >= 35.49 ? 1 : 0) + (T >= 35.89 ? .3 * Math.exp(-(T - 35.89) * 9) : 0)).toFixed(3);

  // sunburst
  const BUR = [[3.5, 4.4, 540, 330, 1], [15.55, 16.75, 540, 880, 1.1], [34.8, 35.5, 540, 1000, 1.2], [43.78, 44.55, 540, 300, 1], [50.95, 60, 540, 820, 1]];
  let bo = null;
  for (const [a, b, x, y, s] of BUR) if (T >= a && T < b) { const o = Math.min(E.outC(PR(T, a, a + .25)), 1 - PR(T, b - .25, b)); bo = { x, y, s: s * (.6 + .4 * E.outC(PR(T, a, a + .4))), r: T * 14, o: o * .9 }; }
  setT($('burst1'), bo);

  // phone
  const pp = phonePose(T);
  // floating idle
  pp.y += Math.sin(T * 2.1) * 6; pp.r += Math.sin(T * 1.3) * .6;
  if (T >= 35.49 && T < 35.8) { pp.x += (rng(Math.floor(T * 60))() - .5) * 50; }
  if (T >= 39.85 && T < 40.1) { }
  setT($('phone'), pp);
  renderScreens(T);
  // loading bar overlay (start screen)
  const onStart = T >= 4.1 && T < 6.75;
  ['loadMask', 'loadBar', 'loadPct'].forEach(id => $(id).style.display = onStart ? 'block' : 'none');
  if (onStart) { const lp = E.io(PR(T, 4.4, 6.2)); $('loadFill').style.width = (lp * 100).toFixed(2) + '%'; $('loadPct').textContent = Math.round(lp * 100) + '%'; $('loadMask').style.display = lp < 1 ? 'block' : 'none'; }
  // highlight balance
  const hlo = (T >= 7.7 && T < 9.3) ? Math.min(PR(T, 7.7, 7.9), 1 - PR(T, 9.1, 9.3)) * (0.75 + .25 * Math.sin(T * 12)) : 0;
  $('hlBal').style.opacity = hlo.toFixed(3);
  // tap ripple on pay button (screen coords)
  { const r = $('tapRip'); const t = T - 28.55; if (t >= 0 && t < .5) { r.style.left = (585 * SW - 80) + 'px'; r.style.top = (2370 * SH - 80) + 'px'; r.style.opacity = (1 - t / .5) * .9; r.style.transform = `scale(${.3 + t * 3})`; } else r.style.opacity = 0; }

  // ===== Scene A: money label =====
  {
    const el = $('lblMoney'); let o = null;
    if (T >= 1.38 && T < 4.75) {
      let v = 15000;
      if (T >= 2.78) v = lerp(15000, 1000000, E.inExpo(PR(T, 2.78, 3.52)));
      if (T >= 3.94) v = lerp(1000000, 15000, E.io(PR(T, 3.98, 4.45)));
      $('lblMoneyNum').textContent = fmt(v);
      const gold = T >= 3.52 && T < 3.98;
      el.style.background = gold ? 'linear-gradient(180deg,#ffe58a,#ffc21a)' : '#fbf7ee';
      el.style.borderTopColor = gold ? '#22160f' : '#cf2a1f';
      $('lblMoneyCap').textContent = T < 2.78 ? 'стартовый капитал' : T < 3.52 ? 'капитал' : T < 3.94 ? 'цель — миллион' : '◀◀ перемотка';
      $('lblMoneyCap').style.color = gold ? '#22160f' : '#cf2a1f';
      let s = popS(T, 1.38, .38) * (1 + .12 * E.outBack(PR(T, 3.52, 3.8)) - .12 * E.io(PR(T, 3.94, 4.2)));
      if (T >= 2.78 && T < 3.52) s *= 1 + .05 * Math.sin(T * 60);
      const out = E.inC(PR(T, 4.45, 4.75));
      o = { x: 540 - out * 900, y: 330, s, r: -3 + 2 * Math.sin(T * 2), o: 1 };
    }
    setT(el, o);
  }
  // ===== Scene B: stamp "с нуля" =====
  setT($('stNull'), T >= 6.26 && T < 6.95 ? { x: 760, y: 1180, s: slam(T, 6.26), r: -12, o: Math.min(PR(T, 6.26, 6.3) * 1, 1 - PR(T, 6.75, 6.95)) } : null);
  // ===== Scene C: bank card, goal, crown, king stamp =====
  {
    let o = null;
    if (T >= 9.3 && T < 14.45) {
      const p = E.outBackS(PR(T, 9.3, 9.85));
      const q = E.io(PR(T, 10.45, 10.9));
      const x = lerp(lerp(540, 540, p), 290, q), y = lerp(lerp(1000, 560, p), 250, q);
      const s = lerp(lerp(.3, 1.08, p), .52, q);
      const ry = lerp(-200, 0, E.outC(PR(T, 9.3, 9.95))) + q * 6;
      const out = E.inC(PR(T, 14.05, 14.35));
      o = { x: x - out * 700, y: y - out * 200, s, ry, rx: 8 * (1 - q), r: lerp(-4, -10, q), o: PR(T, 9.3, 9.36) };
      $('cardShine').style.left = (-60 + 220 * E.io(PR(T, 9.7, 10.3))) + '%';
    }
    setT($('bankCard'), o);
    setT($('lblGoal'), T >= 10.62 && T < 14.45 ? { x: 580 + E.inC(PR(T, 14.05, 14.35)) * 900, y: 520, s: popS(T, 10.62, .4) * (1 + .04 * Math.sin(T * 3)), r: 3, o: 1 } : null);
    if (T >= 12.6 && T < 14.45) {
      const p = PR(T, 12.62, 13.0); const y = lerp(-300, 340, E.outBounce(p)); const out = E.inC(PR(T, 14.05, 14.3));
      setT($('crown'), { x: 590 + out * 900, y: y - out * 300, s: 1 + .05 * Math.sin(T * 5), r: lerp(-30, 8, E.outC(p)) + 4 * Math.sin(T * 3), o: 1 });
    } else hide($('crown'));
    setT($('stKing'), T >= 13.26 && T < 14.45 ? { x: 540, y: 1080 + E.inC(PR(T, 14.05, 14.35)) * 900, s: slam(T, 13.26), r: -7, o: PR(T, 13.26, 13.3) } : null);
  }
  // ===== Scene D: logo =====
  {
    const vis = T >= 14.2 && T < 17.2; const out = E.inC(PR(T, 16.78, 17.1));
    setT($('tape1'), vis ? { x: 300, y: 690 - out * 1200, s: popS(T, 14.3, .2, 'outC') * 1, r: -32, o: PR(T, 14.3, 14.32) } : null);
    setT($('tape2'), vis ? { x: 800, y: 1110 - out * 1200, s: popS(T, 14.45, .2, 'outC'), r: -28, o: PR(T, 14.45, 14.47) } : null);
    setT($('appIcon'), vis ? { x: 540, y: 560 - out * 1200, s: popS(T, 14.57, .45) * (1 + .03 * Math.sin(T * 4)), r: lerp(-25, 4, E.outBack(PR(T, 14.57, 15))) , o: PR(T, 14.57, 14.6) } : null);
    setT($('stLogo'), vis && T >= 15.6 ? { x: 540, y: 880 - out * 1200, s: slam(T, 15.6, .2, 2.8) * (1 + .015 * Math.sin(T * 6)), r: -5, o: PR(T, 15.6, 15.63) } : null);
    setT($('lblShip'), vis && T >= 15.95 ? { x: 540 + (1 - E.outBackS(PR(T, 15.95, 16.35))) * 1100, y: 1140 - out * 1200, s: 1, r: 2, o: 1 } : null);
  }
  // ===== Scene E: profession stamp =====
  setT($('stPro'), T >= 17.95 && T < 19.1 ? { x: 540, y: 300 - E.inC(PR(T, 18.85, 19.1)) * 700, s: slam(T, 17.95, .2, 2.4), r: -4, o: PR(T, 17.95, 17.99) } : null);
  // ===== Scene F: map =====
  {
    let o = null;
    if (T >= 18.85 && T < 23.1) {
      const inn = E.outBackS(PR(T, 18.88, 19.3)); const out = E.inC(PR(T, 22.72, 23.05));
      o = { x: lerp(1700, 540, inn), y: 800 - out * 1500, s: 1, r: lerp(10, -2, inn), o: 1 };
      // pins
      const pin = (id, ring, t0) => { const el = $(id); const p = PR(T, t0, t0 + .5); el.style.visibility = T >= t0 ? 'visible' : 'hidden'; el.style.transform = `translateY(${(1 - E.outBounce(p)) * -260}px)`; const rr = $(ring); const k = ((T - t0 - .3) % 1 + 1) % 1; rr.style.opacity = T >= t0 + .3 ? (1 - k) * .8 : 0; const sz = 40 + k * 160; rr.style.width = rr.style.height = sz + 'px'; rr.style.left = -sz / 2 + 'px'; rr.style.top = -sz / 2 + 'px'; };
      pin('pinGZ', 'ringGZ', 19.95); pin('pinMSK', 'ringMSK', 22.1);
      // route
      const rp = E.io(PR(T, 21.35, 22.55));
      const pathEl = $('routeDraw'); if (!routeLen) routeLen = pathEl.getTotalLength();
      pathEl.style.strokeDasharray = routeLen; pathEl.style.strokeDashoffset = routeLen * (1 - rp);
      const pt = pathEl.getPointAtLength(routeLen * rp);
      const tv = T >= 21.3; const arr = E.outBack(PR(T, 22.55, 22.8));
      setT($('truck'), tv ? { x: pt.x, y: pt.y - 50, s: popS(T, 21.3, .3) * (1 + .15 * arr * (1 - PR(T, 22.8, 23))), r: Math.sin(T * 30) * 3, o: 1 } : null);
      // products -> box
      const prod = (id, t0, x0, y0) => { if (T < t0 || T > 21.45) { hide($(id)); return; } const p = popS(T, t0, .3); const fly = E.inC(PR(T, 21.0, 21.35)); setT($(id), { x: lerp(x0, 820, fly), y: lerp(y0, 760, fly), s: p * (1 - fly * .8), r: (x0 - 600) / 20 + Math.sin(T * 4) * 3, o: 1 - fly * .5 }); };
      prod('prod1', 20.61, 520, 700, 1); prod('prod2', 20.85, 700, 560);
      setT($('prod3'), T >= 20.95 && T < 21.45 ? { x: 820, y: 760, s: popS(T, 20.95, .3) * (1 + .12 * Math.sin(PR(T, 21.0, 21.4) * Math.PI)), r: 0, o: 1 - PR(T, 21.35, 21.45) } : null);
    }
    setT($('map'), o);
  }
  // ===== Scene G: price tags & profit =====
  {
    const out = E.inC(PR(T, 26.3, 26.6));
    setT($('tagBuy'), T >= 23.7 && T < 26.6 ? { x: 270 - out * 800, y: 300, s: popS(T, 23.73, .35), r: -6, o: 1 } : null);
    setT($('tagArrow'), T >= 24.3 && T < 26.6 ? { x: 540, y: 300 - out * 600, s: popS(T, 24.35, .3), r: 0, o: 1 } : null);
    setT($('tagSell'), T >= 24.69 && T < 26.6 ? { x: 810 + out * 800, y: 320, s: popS(T, 24.69, .35), r: 5, o: 1 } : null);
    setT($('lblProfit'), T >= 25.72 && T < 26.6 ? { x: 540, y: 560 - out * 900, s: slam(T, 25.72, .22, 2.2), r: -3, o: PR(T, 25.72, 25.76) } : null);
  }
  // ===== Scene H: paid stamp, capital label, chart =====
  setT($('stPaid'), T >= 28.6 && T < 29.4 ? { x: 560, y: 820, s: slam(T, 28.6, .2), r: -10, o: Math.min(PR(T, 28.6, 28.64), 1 - PR(T, 29.2, 29.4)) } : null);
  {
    let o = null; let v = 15000, cap = 'капитал';
    if (T >= 30.6 && T < 38.45) {
      if (T < 32.97) v = lerp(15000, 480000, E.io(PR(T, 30.65, 32.9)));
      else if (T < 34.81) v = lerp(480000, 965000, E.outC(PR(T, 32.97, 34.7)));
      else if (T < 35.85) v = 1000000;
      else v = lerp(1000000, 0, E.inQ(PR(T, 35.9, 36.9)));
      if (T >= 32.97 && T < 34.81) cap = 'до миллиона…';
      if (T >= 34.81 && T < 35.85) cap = 'миллион!';
      if (T >= 35.85) cap = 'капитал';
      $('lblCapNum').textContent = fmt(v); $('lblCapCap').textContent = cap;
      $('capBar').style.width = (v / 1000000 * 100).toFixed(2) + '%';
      const red = T >= 35.85; const gold = T >= 34.81 && T < 35.85;
      $('lblCapNum').style.color = red ? '#d22a1f' : '#22160f';
      $('lblCap').style.background = gold ? 'linear-gradient(180deg,#ffe58a,#ffc21a)' : '#fbf7ee';
      let s = popS(T, 30.6, .4) * (1 + .1 * E.outBack(PR(T, 34.81, 35.1)) * (1 - PR(T, 35.4, 35.8)));
      let x = 540, r = -2;
      if (T >= 35.9 && T < 37.0) { const j = rng(Math.floor(T * 60))(); x += (j - .5) * 24; r += (j - .5) * 4; }
      const out = E.inC(PR(T, 38.2, 38.45));
      o = { x, y: 250 - out * 600, s, r, o: 1 };
    }
    setT($('lblCap'), o);
    const cv = T >= 30.6 && T < 33.3;
    setT($('chart'), cv ? { x: 540, y: 560, s: 1, r: 0, o: Math.min(PR(T, 30.6, 30.8), 1 - PR(T, 33.0, 33.3)) } : null);
    if (cv) renderChart(E.io(PR(T, 30.65, 32.9)));
  }
  // ===== Scene K: decisions =====
  {
    const vis = T >= 38.3 && T < 40.9; const out = E.inC(PR(T, 40.5, 40.85));
    setT($('btnBuy'), vis ? { x: lerp(-500, 540, E.outBackS(PR(T, 38.4, 38.8))) - out * 1100, y: 330, s: 1 + .03 * Math.sin(T * 6), r: -3, o: 1 } : null);
    setT($('orTxt'), vis && T >= 38.8 ? { x: 540, y: 520, s: popS(T, 38.8, .3) * (1 - out), r: 0, o: 1 } : null);
    const press = T >= 39.85 && T < 40.1 ? 1 - .1 * Math.sin(PR(T, 39.85, 40.1) * Math.PI) : 1;
    setT($('btnSell'), vis ? { x: lerp(1600, 540, E.outBackS(PR(T, 38.65, 39.05))) + out * 1100, y: 710, s: (1 + .03 * Math.sin(T * 6 + 1)) * press * (T >= 39.85 ? 1 + .08 * E.outBack(PR(T, 39.9, 40.2)) : 1), r: 3, o: 1 } : null);
    const hv = T >= 39.35 && T < 40.5;
    const hp = E.io(PR(T, 39.35, 39.8));
    setT($('hand'), hv ? { x: lerp(980, 640, hp), y: lerp(1300, 820, hp) + (T >= 39.8 && T < 40.0 ? -18 * Math.sin(PR(T, 39.8, 40.0) * Math.PI) : 0), s: 1, r: -10, o: Math.min(PR(T, 39.35, 39.45), 1 - PR(T, 40.3, 40.5)) } : null);
    const rt = T - 39.85; setT($('handRip'), rt >= 0 && rt < .45 ? { x: 600, y: 730, s: .4 + rt * 4, r: 0, o: 1 - rt / .45 } : null);
  }
  // ===== Scene L: free =====
  {
    const gv = T >= 40.7 && T < 43.85;
    const sh = PR(T, 41.5, 43.75); const j = Math.sin(T * (30 + sh * 40)) * sh * 12;
    setT($('gift'), gv ? { x: 540 + j, y: 320, s: popS(T, 40.72, .4) * (1 + sh * .25) * (T > 43.7 ? 1 + PR(T, 43.7, 43.85) * .5 : 1), r: j * .8, o: 1 } : null);
    const out = E.inC(PR(T, 44.5, 44.8));
    setT($('stFree'), T >= 43.8 && T < 44.8 ? { x: 540, y: 320 - out * 700, s: slam(T, 43.8, .22, 2.8), r: -6, o: PR(T, 43.8, 43.84) } : null);
    setT($('tagZero'), T >= 44.0 && T < 44.8 ? { x: 860 + out * 600, y: 520, s: popS(T, 44.0, .35), r: 12, o: 1 } : null);
  }
  // ===== Scene M: profile =====
  {
    const vis = T >= 44.55 && T < 48.0; const out = E.inC(PR(T, 47.62, 47.95));
    const p = E.outBackS(PR(T, 44.6, 45.05));
    setT($('profile'), vis ? { x: 540, y: lerp(1500, 860, p) - out * 1500, s: lerp(.7, 1, p), r: lerp(6, -1, p), o: 1 } : null);
    const pl = $('profLink'); const lk = T >= 45.8 ? .5 + .5 * Math.sin((T - 45.8) * 8) : 0;
    pl.style.boxShadow = T >= 45.8 ? `0 0 0 ${4 + 6 * lk}px rgba(26,111,224,${.25 + .3 * lk})` : 'none';
    pl.style.transform = `scale(${1 + (T >= 46.6 && T < 46.9 ? .05 * Math.sin(PR(T, 46.6, 46.9) * Math.PI) : 0)})`;
    setT($('arrowUp'), vis && T >= 44.9 ? { x: 540, y: 330 + Math.sin(T * 7) * 26 - out * 900, s: popS(T, 44.9, .35), r: 0, o: 1 } : null);
  }
  // ===== Scene N: end card =====
  {

    if (T >= 47.95) {
      setT($('stLogo'), { x: 540, y: 300, s: slam(T, 48.1, .22, 2.4) * .78 * (1 + .015 * Math.sin(T * 5)), r: -4, o: PR(T, 48.1, 48.14) });
      if (T < 48.1) hide($('stLogo'));
    }
    if (T >= 50.55) { const p = PR(T, 50.58, 50.95); setT($('crown'), { x: 395, y: lerp(-300, 520, E.outBounce(p)), s: .62, r: -22 + 3 * Math.sin(T * 3), o: 1 }); }
    setT($('stNo1'), T >= 51.04 ? { x: 790, y: 600, s: slam(T, 51.04, .22, 2.6) * (1 + .03 * Math.sin(T * 6)), r: 12, o: PR(T, 51.04, 51.08) } : null);
    setT($('cta'), T >= 48.6 ? { x: 540, y: 1295, s: popS(T, 48.6, .45) * (1 + .045 * Math.sin((T - 48.6) * 7)), r: 0, o: 1 } : null);
    setT($('chipHead'), T >= 51.95 ? { x: 540, y: 1480, s: popS(T, 51.95, .4), r: 0, o: 1 } : null);
    if (T >= 51.95) $('chipHead').textContent = '↑ ссылка в шапке профиля';
  }

  renderParticles(T);
  renderSubs(T);
  // camera
  const sk = shake(T); let wz = 1;
  $('world').style.transform = `translate(${sk.x.toFixed(2)}px,${sk.y.toFixed(2)}px) rotate(${sk.r.toFixed(3)}deg) scale(${wz})`;
  $('flash').style.opacity = flash(T).toFixed(3);
}

function render(F) {
  let T, pk = 0;
  if (F < P0) T = F;
  else if (F < P0 + PD) { T = P0; const u = F - P0; pk = Math.min(E.outC(u / .25), 1 - E.inQ(PR(u, PD - .4, PD))); }
  else T = F - PD;
  renderScene(T);
  // grain moves on final time
  const g = rng(Math.floor(F * 60) + 9);
  $('grain').style.transform = `translate(${(g() * 60 - 30).toFixed(1)}px,${(g() * 60 - 30).toFixed(1)}px)`;
  const st = $('stage');
  st.style.filter = pk > 0.001 ? `blur(${(pk * 14).toFixed(2)}px) brightness(${(1 - .45 * pk).toFixed(3)}) saturate(${(1 - .3 * pk).toFixed(3)})` : '';
  return { T, pk };
}

window.__init = async () => {
  // move chart behind phone
  $('world').insertBefore($('chart'), $('phone'));
  initScreens(); initParticles(); initSubs();
  await document.fonts.ready;
  await Promise.all([...document.images].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
  await Promise.all(['assets/kraft.jpg', 'assets/grain.png', 'assets/grunge.png', 'assets/icon512.png', 'assets/screens/05_item.png', 'assets/screens/04_taobao.png', 'assets/screens/26_bank_15k.png'].map(src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; })));
  return { F_END, FPS, P0, PD };
};
window.__render = render;
