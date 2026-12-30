/* 鼻头清洁 —— 零依赖 Canvas 解压小游戏
 * 画面全部程序生成，音效全部 WebAudio 合成，没有任何外部素材。 */
(() => {
'use strict';

/* ================= 基础工具 ================= */
const TAU = Math.PI * 2, WORLD = 2000, MM = 12;   // MM：1mm 角栓在画面上的长度（世界单位）
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const $ = id => document.getElementById(id);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a == null ? 1 : a})`;

/* ================= 客户与配置 ================= */
const CLIENTS = [
  { name: '部长',   tag: '油光发亮', skin: [231, 184, 156], sh: [148, 94, 72],  hi: [255, 238, 224], red: [226, 96, 84],  oil: 0.9 },
  { name: '新人',   tag: '白嫩多白头', skin: [243, 214, 196], sh: [176, 124, 106], hi: [255, 246, 238], red: [236, 120, 112], oil: 0.35 },
  { name: '前辈',   tag: '毛孔粗大', skin: [212, 162, 130], sh: [124, 78, 56],  hi: [244, 212, 186], red: [204, 82, 70],  oil: 0.6 },
  { name: '圣诞老人', tag: '红鼻子',   skin: [240, 196, 178], sh: [168, 112, 98], hi: [255, 240, 230], red: [232, 70, 62],  oil: 0.5, noseRed: true },
];
const DEFAULTS = { client: 0, count: 400, size: 1, len: 1, hard: 0.5, depth: 0.4, white: 0, hair: 0, bleed: false, mode: 'relax', sound: true, vibe: true };
const LS_KEY = 'blackhead.cfg.v1';
let cfg = Object.assign({}, DEFAULTS);
try { Object.assign(cfg, JSON.parse(localStorage.getItem(LS_KEY) || '{}')); } catch (e) { /* 隐私模式下忽略 */ }
const saveCfg = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(Object.assign({}, cfg, { seed: 0 }))); } catch (e) { /* ignore */ } };

let fromFriend = null;
(function readParams() {
  const q = new URLSearchParams(location.search);
  if (!q.has('s')) return;
  const num = (k, lo, hi, d) => (q.has(k) ? clamp(parseFloat(q.get(k)) || 0, lo, hi) : d);
  cfg.seed = (parseInt(q.get('s'), 10) || 0) >>> 0;
  cfg.client = num('c', 0, CLIENTS.length - 1, cfg.client) | 0;
  cfg.count = num('n', 100, 1200, cfg.count) | 0;
  cfg.size = num('z', 0.6, 1.6, cfg.size);
  cfg.len = num('l', 0.5, 2.5, cfg.len);
  cfg.hard = num('h', 0, 1, cfg.hard);
  cfg.depth = num('d', 0, 1, cfg.depth);
  cfg.white = num('w', 0, 100, cfg.white) | 0;
  cfg.hair = num('m', 0, 30, cfg.hair) | 0;
  if (q.has('b')) cfg.bleed = q.get('b') === '1';
  if (q.has('mode')) cfg.mode = q.get('mode') === 'rush' ? 'rush' : 'relax';
  if (q.get('by')) fromFriend = String(q.get('by')).slice(0, 12);
})();

function shareUrl() {
  const q = new URLSearchParams({
    s: String(cfg.seed || 1), c: cfg.client, n: cfg.count, z: cfg.size, l: cfg.len, h: cfg.hard, d: cfg.depth,
    w: cfg.white, m: cfg.hair, b: cfg.bleed ? 1 : 0, mode: cfg.mode,
  });
  return location.origin + location.pathname + '?' + q.toString();
}

/* ================= 音效（全部合成） ================= */
const Snd = (() => {
  let ac = null, master = null, buf = null, on = true;
  const loops = {};
  function ensure() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination);
    const n = ac.sampleRate * 2; buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function unlock() { if (ensure() && ac.state === 'suspended') ac.resume(); }
  function tone(f0, f1, dur, vol, type) {
    if (!ac || !on) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, ftype, f0, f1, q, vol, att) {
    if (!ac || !on) return;
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; s.loop = true;
    f.type = ftype; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (att || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function loop(name, level, ftype, freq, q) {
    if (!ac) return;
    let L = loops[name];
    if (!L) {
      if (level <= 0) return;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; s.loop = true;
      f.type = ftype; f.frequency.value = freq; f.Q.value = q;
      g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(master); s.start();
      L = loops[name] = { f, g };
    }
    L.g.gain.setTargetAtTime(on ? level : 0, ac.currentTime, 0.04);
    L.f.frequency.setTargetAtTime(freq, ac.currentTime, 0.05);
  }
  return {
    unlock,
    setOn(v) { on = v; if (!v) this.stopLoops(); },
    pop(k, combo) {                      // 「啵」
      const p = (1 + Math.min(combo, 30) * 0.03) / (0.7 + k * 0.6);
      tone(560 * p, 150 * p, 0.1, 0.5);
      noise(0.07, 'bandpass', 1900, 500, 1.1, 0.3);
    },
    tick() { tone(1100, 700, 0.03, 0.1); },
    snap() { noise(0.09, 'bandpass', 2600, 800, 2, 0.4); tone(320, 90, 0.09, 0.25, 'square'); },
    pluck() { tone(760, 200, 0.07, 0.3, 'triangle'); noise(0.05, 'highpass', 3000, 0, 0.7, 0.2); },
    swish() { noise(0.18, 'bandpass', 2600, 1200, 0.6, 0.12, 0.05); },
    rip() { noise(0.45, 'bandpass', 900, 4200, 0.8, 0.45, 0.02); },
    hurt() { tone(190, 90, 0.18, 0.3, 'sawtooth'); },
    chime() { [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, f * 1.005, 0.4, 0.2), i * 120)); },
    steam(d) { noise(d, 'highpass', 4200, 0, 0.5, 0.06, d * 0.3); },
    squeeze(v) { loop('sq', v * 0.28, 'bandpass', 500 + v * 700, 1.6); },
    suck(v) { loop('sk', v * 0.3, 'lowpass', 520, 0.8); },
    peel(v) { loop('pl', v * 0.3, 'bandpass', 2600, 0.7); },
    stopLoops() { if (ac) for (const k in loops) loops[k].g.gain.setTargetAtTime(0, ac.currentTime, 0.04); },
  };
})();
function vibe(ms) { if (cfg.vibe && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignore */ } } }

/* ================= 鼻子几何（世界坐标 2000×2000） ================= */
const NOSE = {
  cx: 1000, tipY: 1120, tipR: 300,
  alaL: { x: 650, y: 1235, r: 245 }, alaR: { x: 1350, y: 1235, r: 245 },
  nosL: { x: 815, y: 1445, rx: 118, ry: 70 }, nosR: { x: 1185, y: 1445, rx: 118, ry: 70 },
};

/** 毛孔密度：鼻头/鼻翼最密，鼻梁次之，脸颊稀疏，鼻孔里没有 */
function density(x, y) {
  const n = NOSE;
  for (const s of [n.nosL, n.nosR]) {
    const dx = (x - s.x) / (s.rx * 1.15), dy = (y - s.y) / (s.ry * 1.25);
    if (dx * dx + dy * dy < 1) return 0;
  }
  let w = 0.08;
  let d = Math.hypot(x - n.cx, y - n.tipY) / n.tipR;
  if (d < 1) w = 1;
  for (const a of [n.alaL, n.alaR]) { d = Math.hypot(x - a.x, y - a.y) / a.r; if (d < 1) w = Math.max(w, 0.95); }
  if (y < n.tipY) {
    const hw = 150 + (y / n.tipY) * 110, dx = Math.abs(x - n.cx);
    if (dx < hw) w = Math.max(w, 0.6); else if (dx < hw + 230) w = Math.max(w, 0.3);
  }
  if (y > n.tipY - 520 && y < n.tipY + 430 && Math.abs(x - n.cx) < 780) w = Math.max(w, 0.38);
  if (y > n.tipY + 430) w = Math.min(w, 0.1);
  if (x < 170 || x > WORLD - 170 || y < 120) w = Math.min(w, 0.07);
  return w;
}

/* ================= 运行时状态 ================= */
let phase = 'menu';            // menu | towel | clean | care | result
let pores = [], strips = [], parts = [], floats = [], extracted = [];
let soft = false, pain = 0, blockT = 0;
let tool = 'extractor', act = null;
let combo = 0, comboT = 0;
let stats = { total: 0, out: 0, longest: 0, maxCombo: 0, time: 0, snaps: 0 };
let timeLeft = 60, towelT = 0, towelOn = true;
let care = { sum0: 0, prog: 0, maskT: -1 };
let locateT = 0, shake = 0, dirty = true;
let ptr = { x: 0, y: 0, wx: 0, wy: 0, px: 0, py: 0, down: false, inside: false };
const cam = { x: 1000, y: 1150, z: 0.5 };
let camAnim = null, zMin = 0.4, zMax = 3;

const cv = $('stage'), ctx = cv.getContext('2d');
let vw = 1, vh = 1, dpr = 1;

/* ================= 世界生成 ================= */
function mkPore(x, y, r) {
  let len = (1.2 + Math.pow(r(), 2) * 5.2) * cfg.len;
  if (r() < 0.04) len *= 2 + r() * 2.4;                    // 偶尔一根超长的
  len = clamp(len, 0.4, 40);
  const rad = (6.5 + r() * 5) * cfg.size;
  return {
    x, y, r: rad, len: Math.round(len * 10) / 10, lenVis: clamp(len * MM, rad * 1.6, 420),
    hard: clamp(cfg.hard + (r() - 0.5) * 0.4, 0, 1),
    depth: clamp(cfg.depth + (r() - 0.5) * 0.4, 0, 1),
    type: 'black', ang: -Math.PI / 2 + (r() - 0.5) * 1.1, curl: (r() - 0.5) * 34,
    deep: r() < cfg.depth * 0.45,            // 深层：粉刺针/吸黑头仪只能顶出一半，必须用镊子
    prog: 0, stretch: 0, pdir: 0, state: 0, red: 0, blood: false, capTold: false, suck: 0,
  };
}

function buildWorld() {
  const r = mulberry32((cfg.seed || 1) >>> 0);
  pores = []; strips = []; parts = []; floats = []; extracted = [];
  const n = cfg.count | 0;
  const minD = clamp(24 * cfg.size * Math.sqrt(400 / n), 12, 60);
  const cell = 64, occ = new Map();
  const put = p => {
    const k = ((p.x / cell) | 0) + ',' + ((p.y / cell) | 0);
    let a = occ.get(k); if (!a) occ.set(k, a = []);
    a.push(p); pores.push(p);
  };
  const free = (x, y, d) => {
    const gx = (x / cell) | 0, gy = (y / cell) | 0;
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const a = occ.get(i + ',' + j); if (!a) continue;
      for (const q of a) if (Math.hypot(q.x - x, q.y - y) < d) return false;
    }
    return true;
  };
  let tries = 0;
  while (pores.length < n && tries < n * 80) {
    tries++;
    const x = 120 + r() * (WORLD - 240), y = 100 + r() * (WORLD - 220);
    if (r() > density(x, y)) continue;
    if (!free(x, y, minD)) continue;
    put(mkPore(x, y, r));
  }
  // 白头：更软、更短、更白
  const wn = Math.min(cfg.white | 0, Math.floor(pores.length * 0.5));
  for (let i = 0; i < wn; i++) {
    const p = pores[(r() * pores.length) | 0];
    if (p.type !== 'black') continue;
    p.type = 'white'; p.len = Math.max(0.4, Math.round(p.len * 0.6 * 10) / 10);
    p.lenVis = clamp(p.len * MM, p.r * 1.6, 420); p.hard *= 0.5; p.r *= 1.15;
  }
  // 鼻毛：长在鼻孔边缘，只能用镊子拔
  for (let i = 0; i < (cfg.hair | 0); i++) {
    const s = i % 2 ? NOSE.nosL : NOSE.nosR;
    const a = -Math.PI * (0.12 + r() * 0.76);
    const p = mkPore(s.x + Math.cos(a) * s.rx * (1.02 + r() * 0.28), s.y + Math.sin(a) * s.ry * (1.02 + r() * 0.32), r);
    p.type = 'hair'; p.r = 5; p.len = 0; p.lenVis = 46 + r() * 58; p.ang = -Math.PI / 2 + (r() - 0.5) * 1.7; p.hard = 0.3; p.depth = 0;
    put(p);
  }
  stats = { total: pores.length, out: 0, longest: 0, maxCombo: 0, time: 0, snaps: 0 };
  pain = 0; combo = 0; comboT = 0; blockT = 0; act = null; soft = false;
  dirty = true;
}

/* ================= 皮肤底图（每帧按镜头重绘） ================= */
let tex = null;
function mkTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), im = g.createImageData(256, 256), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const dark = Math.random() < 0.55;
    d[i] = dark ? 96 : 255; d[i + 1] = dark ? 52 : 246; d[i + 2] = dark ? 40 : 236;
    d[i + 3] = Math.random() * 30;
  }
  g.putImageData(im, 0, 0);
  // 细纹
  g.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(110,60,44,${0.03 + Math.random() * 0.05})`;
    const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * TAU, l = 6 + Math.random() * 14;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  tex = c;
}
function blob(g, x, y, rx, ry, c, a) {
  if (a <= 0.002) return;
  g.save(); g.translate(x, y); g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, rgb(c, a)); gr.addColorStop(0.55, rgb(c, a * 0.5)); gr.addColorStop(1, rgb(c, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
}
function drawSkin(g, x0, y0, x1, y1, z) {
  const cl = CLIENTS[cfg.client] || CLIENTS[0], S = cl.skin, D = cl.sh, H = cl.hi, R = cl.red, N = NOSE;
  g.fillStyle = rgb(S); g.fillRect(x0, y0, x1 - x0, y1 - y0);
  blob(g, 0, 1000, 720, 1500, D, 0.5); blob(g, WORLD, 1000, 720, 1500, D, 0.5);            // 两侧脸颊
  blob(g, 540, 1150, 250, 430, D, 0.36); blob(g, 1460, 1150, 250, 430, D, 0.36);          // 鼻翼旁沟
  blob(g, 838, 470, 100, 580, D, 0.5); blob(g, 1162, 470, 100, 580, D, 0.5);               // 鼻梁两侧
  blob(g, 1000, 420, 78, 500, H, 0.2 + 0.22 * cl.oil);                                    // 鼻梁高光
  blob(g, N.cx, N.tipY + 40, 400, 360, D, 0.3);                                           // 鼻头体积
  blob(g, N.cx, N.tipY - 40, 300, 270, H, 0.32);                                          // 鼻头亮面
  blob(g, N.cx, 1340, 270, 95, D, 0.38);                                                  // 鼻头下缘
  for (const a of [N.alaL, N.alaR]) {
    const sgn = a.x < N.cx ? -1 : 1;
    blob(g, a.x, a.y + 70, a.r * 1.2, a.r * 1.05, D, 0.5);
    blob(g, a.x + sgn * a.r * 0.92, a.y + 20, 95, 215, D, 0.38);                          // 鼻翼外缘
    blob(g, a.x, a.y - 20, a.r * 0.95, a.r * 0.85, H, 0.22);
    blob(g, a.x, a.y - 50, 80, 62, [255, 252, 248], 0.08 + 0.2 * cl.oil);
  }
  blob(g, 700, 1210, 62, 210, D, 0.42); blob(g, 1300, 1210, 62, 210, D, 0.42);            // 鼻翼沟
  for (const s of [N.nosL, N.nosR]) {                                                      // 鼻孔
    blob(g, s.x, s.y - 34, 108, 44, D, 0.6);
    blob(g, s.x, s.y - 58, 84, 24, H, 0.22);
    blob(g, s.x, s.y, 108, 66, [58, 24, 20], 0.92);
    blob(g, s.x, s.y + 6, 62, 36, [20, 8, 7], 1);
  }
  blob(g, 1000, 1545, 340, 78, D, 0.5);                                                   // 鼻底阴影
  blob(g, 1000, 1660, 46, 110, D, 0.26);                                                  // 人中
  blob(g, 1000, 1850, 600, 140, R, 0.16);                                                 // 嘴唇暗示
  blob(g, 470, 110, 430, 230, D, 0.42); blob(g, 1530, 110, 430, 230, D, 0.42);            // 眼窝
  blob(g, N.cx - 14, N.tipY - 34, 130, 105, [255, 252, 248], 0.22 + 0.3 * cl.oil);        // 鼻头油光
  if (cl.noseRed) blob(g, N.cx, N.tipY, 360, 300, R, 0.42);
  // 皮肤纹理：随镜头缩放，贴附在皮肤上
  if (tex) {
    g.fillStyle = g.createPattern(tex, 'repeat');
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (z > 1.1) { g.save(); g.scale(0.34, 0.34); g.fillRect(x0 / 0.34, y0 / 0.34, (x1 - x0) / 0.34, (y1 - y0) / 0.34); g.restore(); }
  }
}

/* ================= 角栓 / 毛孔绘制 ================= */
function plugShape(g, x, y, a, L, w, type) {
  const dx = Math.cos(a), dy = Math.sin(a), ex = x + dx * L, ey = y + dy * L;
  g.lineCap = 'round';
  g.strokeStyle = type === 'white' ? '#fffaf0' : '#f0dcaa';
  g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
  if (type === 'black') {                       // 黑头：露头那端被氧化发黑
    g.strokeStyle = '#3b241a'; g.lineWidth = w * 0.9;
    g.beginPath(); g.moveTo(x + dx * L * 0.55, y + dy * L * 0.55); g.lineTo(ex, ey); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.38)'; g.lineWidth = w * 0.26;
  g.beginPath();
  g.moveTo(x + dx * L * 0.12 - dy * w * 0.24, y + dy * L * 0.12 + dx * w * 0.24);
  g.lineTo(x + dx * L * 0.8 - dy * w * 0.24, y + dy * L * 0.8 + dx * w * 0.24);
  g.stroke();
}
function drawPore(g, p, before) {
  const r = p.r, RED = CLIENTS[cfg.client].red;
  if (p.red > 0.02) blob(g, p.x, p.y, r * 3.4, r * 3.4, RED, p.red * 0.36);
  g.fillStyle = 'rgba(72,30,22,0.24)';
  g.beginPath(); g.ellipse(p.x, p.y, r * 1.25, r * 1.05, 0, 0, TAU); g.fill();
  if (p.state === 2) {                          // 已清空：留下一个张开的毛孔
    g.fillStyle = 'rgba(58,22,16,0.34)';
    g.beginPath(); g.ellipse(p.x, p.y, r * 0.72, r * 0.56, 0, 0, TAU); g.fill();
    if (p.blood) { g.fillStyle = 'rgba(168,18,24,0.8)'; g.beginPath(); g.arc(p.x, p.y, r * 0.56, 0, TAU); g.fill(); }
    return;
  }
  if (p.type === 'hair') {
    const st = before ? 0 : p.stretch, L = p.lenVis;
    const a = st > 0 ? p.pdir : p.ang, dx = Math.cos(a), dy = Math.sin(a);
    g.strokeStyle = 'rgba(28,16,12,0.88)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p.x, p.y);
    g.quadraticCurveTo(p.x + dx * L * 0.5 + p.curl * (1 - st), p.y + dy * L * 0.5, p.x + dx * L * (1 + st * 0.6), p.y + dy * L * (1 + st * 0.6));
    g.stroke();
    return;
  }
  const vis = before ? 0 : p.prog;
  if (vis <= 0.02) {                            // 还埋着：只露出一个头
    const k = 1 - p.depth * 0.45;
    if (p.type === 'white') {
      g.strokeStyle = 'rgba(226,92,80,0.55)'; g.lineWidth = r * 0.34;
      g.beginPath(); g.arc(p.x, p.y, r * 1.05, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,250,236,0.96)';
      g.beginPath(); g.ellipse(p.x, p.y, r * 0.8 * k, r * 0.7 * k, 0, 0, TAU); g.fill();
    } else {
      g.fillStyle = 'rgba(34,19,14,0.93)';
      g.beginPath(); g.ellipse(p.x, p.y, r * 0.82 * k, r * 0.7 * k, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.2)';
      g.beginPath(); g.arc(p.x - r * 0.24, p.y - r * 0.26, r * 0.18, 0, TAU); g.fill();
    }
    return;
  }
  const st = before ? 0 : p.stretch;
  const a = st > 0 ? p.pdir : p.ang;
  plugShape(g, p.x, p.y, a, p.lenVis * (vis + (1 - vis) * st), r * 1.15, p.type);
  g.fillStyle = 'rgba(66,26,18,0.3)';
  g.beginPath(); g.ellipse(p.x, p.y, r * 1.0, r * 0.85, 0, 0, TAU); g.fill();
}

/* ================= 镜头 ================= */
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  vw = window.innerWidth; vh = window.innerHeight;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  zMin = Math.min(vw / 1260, vh / 1160); zMax = zMin * 8;   // 最远也要能看全整颗鼻子
  cam.z = clamp(cam.z, zMin, zMax); clampCam();
}
function clampCam() {
  const hw = vw / 2 / cam.z, hh = vh / 2 / cam.z;
  cam.x = hw * 2 >= WORLD ? WORLD / 2 : clamp(cam.x, hw, WORLD - hw);
  cam.y = hh * 2 >= WORLD ? WORLD / 2 : clamp(cam.y, hh, WORLD - hh);
}
const s2w = (sx, sy) => [(sx - vw / 2) / cam.z + cam.x, (sy - vh / 2) / cam.z + cam.y];
const w2s = (wx, wy) => [(wx - cam.x) * cam.z + vw / 2, (wy - cam.y) * cam.z + vh / 2];

/* ================= 抽取 / 计数 ================= */
function pop(p, how) {
  if (p.state === 2) return;
  p.state = 2; p.prog = 0; p.stretch = 0;
  stats.out++;
  if (p.len > stats.longest) stats.longest = p.len;
  extracted.push({ len: p.len, w: p.r, type: p.type });
  combo++; comboT = 1.4;
  if (combo > stats.maxCombo) stats.maxCombo = combo;
  Snd.pop(clamp(p.r / 14, 0, 1.2), combo); vibe(8);
  parts.push({ k: 'plug', x: p.x, y: p.y, vx: Math.cos(p.ang) * 90 + rnd(-70, 70), vy: Math.sin(p.ang) * 90 - rnd(130, 230), rot: p.ang, vr: rnd(-9, 9), L: p.lenVis, w: p.r * 1.15, type: p.type, t: 0, life: 0.75 });
  parts.push({ k: 'ring', x: p.x, y: p.y, r: p.r, t: 0, life: 0.32 });
  p.red = Math.min(1, p.red + 0.18);
  if (cfg.bleed && how !== 'tissue' && how !== 'strip' && Math.random() < 0.3) {
    p.blood = true;
    for (let i = 0; i < 5; i++) parts.push({ k: 'dot', x: p.x, y: p.y, vx: rnd(-90, 90), vy: rnd(-150, 20), r: rnd(1.5, 3.2), c: 'rgba(176,20,26,0.9)', t: 0, life: rnd(0.3, 0.55), g: 500 });
  }
  if (p.len >= 9) floats.push({ x: p.x, y: p.y, txt: p.len.toFixed(1) + 'mm', t: 0 });
  if (combo >= 3) showCombo();
  dirty = true;
}
function pluck(p) {
  p.state = 2; stats.out++; extracted.push({ len: 0, w: 2.6, type: 'hair' });
  combo++; comboT = 1.4; if (combo > stats.maxCombo) stats.maxCombo = combo;
  Snd.pluck(); vibe(14);
  parts.push({ k: 'hair', x: p.x, y: p.y, vx: rnd(-60, 60), vy: -rnd(160, 260), rot: p.ang, vr: rnd(-12, 12), L: p.lenVis, t: 0, life: 0.7 });
  if (combo >= 3) showCombo();
  dirty = true;
}
function snapPlug(p) {                          // 镊子拔太快，断了
  p.prog = 0.22; p.stretch = 0; p.red = Math.min(1, p.red + 0.45);
  stats.snaps++; pain = Math.min(1, pain + 0.22);
  Snd.snap(); vibe(40); shake = 5;
  toast('断了！慢一点，匀速往外拉');
  for (let i = 0; i < 6; i++) parts.push({ k: 'dot', x: p.x, y: p.y, vx: rnd(-120, 120), vy: rnd(-160, 40), r: rnd(1.5, 3), c: 'rgba(240,220,170,0.9)', t: 0, life: 0.4, g: 400 });
}
function nearestPore(x, y, R, ok) {
  let best = null, bd = R * R;
  for (const p of pores) {
    if (p.state === 2) continue;
    if (ok && !ok(p)) continue;
    const dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const remaining = () => stats.total - stats.out;
const redSum = () => { let s = 0; for (const p of pores) s += p.red; return s; };

/* ================= 工具 ================= */
function toolDown(wx, wy) {
  const R = Math.max(26, 34 / cam.z);
  if (tool === 'hand') { act = { type: 'pan', sx: ptr.x, sy: ptr.y, cx: cam.x, cy: cam.y }; return; }
  if (tool === 'extractor') {
    const p = nearestPore(wx, wy, R, q => q.type !== 'hair');
    act = { type: 'ext', pore: p, x: wx, y: wy };
    if (!p) toast('这里没有可挤的，挪一挪');
  } else if (tool === 'tweezers') {
    const p = nearestPore(wx, wy, R * 1.1, q => q.type === 'hair' || q.prog >= 0.15);
    if (!p) {
      const any = nearestPore(wx, wy, R, q => q.type !== 'hair');
      toast(any ? '它还没冒头，先用粉刺针挤一下' : '这里没东西可夹');
      return;
    }
    const isHair = p.type === 'hair';
    const need = isHair ? 44 : 30 + p.lenVis * 0.9 * (0.7 + p.hard * 0.8) * (soft ? 0.75 : 1);
    act = { type: 'tweez', pore: p, isHair, sx: wx, sy: wy, need, lx: wx, ly: wy, lt: performance.now(), last: 0 };
    p.stretch = 0.001; p.pdir = p.ang;
  } else if (tool === 'suction') {
    act = { type: 'suck', x: wx, y: wy };
  } else if (tool === 'strip') {
    const hit = stripEndNear(wx, wy);
    if (hit) {
      hit.s.state = 'peeling'; hit.s.dir = hit.dir;
      act = { type: 'peel', st: hit.s, p0: hit.s.peeled, sx: wx, sy: wy, done: 0, x: wx, y: wy };
    } else if (strips.length >= 3) {
      toast('鼻贴最多同时贴 3 条');
    } else {
      act = { type: 'draw', pts: [{ x: wx, y: wy }], cum: [0], len: 0 };
    }
  } else if (tool === 'tissue') {
    act = { type: 'wipe', x: wx, y: wy, sw: 0 };
  }
}
function toolMove(wx, wy) {
  const a = act; if (!a) return;
  a.x = wx; a.y = wy;
  if (a.type === 'pan') {
    cam.x = a.cx - (ptr.x - a.sx) / cam.z; cam.y = a.cy - (ptr.y - a.sy) / cam.z; clampCam(); camAnim = null;
  } else if (a.type === 'ext') {
    if (a.pore && Math.hypot(wx - a.pore.x, wy - a.pore.y) > Math.max(60, 70 / cam.z)) toolUp();
  } else if (a.type === 'tweez') {
    const p = a.pore, d = Math.hypot(wx - a.sx, wy - a.sy);
    const now = performance.now(), dt = Math.max(0.004, (now - a.lt) / 1000);
    const speed = Math.hypot(wx - a.lx, wy - a.ly) / dt;
    a.lx = wx; a.ly = wy; a.lt = now;
    p.pdir = Math.atan2(wy - a.sy, wx - a.sx);
    if (a.isHair) { p.stretch = clamp(d / a.need, 0, 1.5); if (d >= a.need) { pluck(p); act = null; } return; }
    p.stretch = clamp(d / a.need, 0, 1);
    pain = Math.min(1, pain + 0.04 * dt);
    if (d >= a.need) { pop(p, 'tweezers'); act = null; return; }
    if (p.stretch > 0.4 && speed > 2300 * (1.1 - 0.5 * p.hard) * (soft ? 1.2 : 1)) { snapPlug(p); act = null; }
  } else if (a.type === 'draw') {
    const last = a.pts[a.pts.length - 1], d = Math.hypot(wx - last.x, wy - last.y);
    if (d > 22 && a.len < 1500) { a.pts.push({ x: wx, y: wy }); a.len += d; a.cum.push(a.len); }
  } else if (a.type === 'peel') {
    const st = a.st, at = clamp(a.p0 + Math.hypot(wx - a.sx, wy - a.sy) / st.len, 0, 1);
    st.peeled = at;
    const n = Math.floor(at * st.items.length);
    while (a.done < n) {
      const it = st.items[st.dir > 0 ? a.done : st.items.length - 1 - a.done]; a.done++;
      const p = it.p; if (p.state === 2) continue;
      if (p.deep || p.type === 'hair') { if (p.type !== 'hair') p.prog = Math.max(p.prog, 0.45); continue; }
      pop(p, 'strip'); st.got++;
    }
    Snd.peel(1);
    if (Math.random() < 0.35) Snd.tick();
    if (at >= 1) finishStrip(st);
  }
}
function toolUp() {
  const a = act; act = null;
  Snd.stopLoops();
  if (!a) return;
  if (a.type === 'tweez' && a.pore.state !== 2) a.pore.stretch = 0;
  else if (a.type === 'draw') {
    if (a.len < 300) { toast('鼻贴要贴长一点，顺着鼻翼划过去'); return; }
    makeStrip(a.pts, a.cum, a.len);
  } else if (a.type === 'peel' && a.st.state === 'peeling') {
    a.st.state = 'ready';
    if (a.st.peeled > 0.02) toast('按住翘起的那头，继续往下撕');
  }
}

/* ---- 鼻贴 ---- */
function ptAt(pts, cum, a) {
  let i = 1; while (i < cum.length - 1 && cum[i] < a) i++;
  const t = (a - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return { x: lerp(pts[i - 1].x, pts[i].x, t), y: lerp(pts[i - 1].y, pts[i].y, t) };
}
function polyInfo(pts, cum, x, y) {
  let best = 1e9, at = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1;
    const t = clamp(((x - a.x) * vx + (y - a.y) * vy) / L2, 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
    if (d < best) { best = d; at = cum[i - 1] + Math.sqrt(L2) * t; }
  }
  return { d: best, at };
}
const STRIP_HW = 75;
function makeStrip(pts, cum, len) {
  const items = [];
  for (const p of pores) {
    if (p.state === 2 || p.type === 'hair') continue;
    const info = polyInfo(pts, cum, p.x, p.y);
    if (info.d < STRIP_HW + p.r * 0.5) items.push({ p, at: info.at, done: false });
  }
  items.sort((a, b) => a.at - b.at);
  strips.push({ pts, cum, len, items, state: 'dry', dry: 0, peeled: 0, dir: 1, got: 0 });
  Snd.swish();
  toast('等它干透（约 3 秒），再从一端慢慢揭开');
}
function stripEndNear(x, y) {
  const tol = Math.max(70, 60 / cam.z);
  for (const s of strips) {
    if (s.state !== 'ready') continue;
    if (s.peeled > 0.02) {                       // 撕到一半：只能从翘起的那头接着撕
      const f = ptAt(s.pts, s.cum, s.dir > 0 ? s.peeled * s.len : s.len - s.peeled * s.len);
      if (Math.hypot(f.x - x, f.y - y) < tol) return { s, dir: s.dir };
      continue;
    }
    const a = s.pts[0], b = s.pts[s.pts.length - 1];
    if (Math.hypot(a.x - x, a.y - y) < tol) return { s, dir: 1 };
    if (Math.hypot(b.x - x, b.y - y) < tol) return { s, dir: -1 };
  }
  return null;
}
function finishStrip(st) {
  strips.splice(strips.indexOf(st), 1); act = null;
  Snd.stopLoops(); Snd.rip(); vibe([20, 30, 40]); shake = 7;
  if (st.got > 0) showStripView(st); else toast('这张鼻贴没粘到东西，换个位置再贴');
}
function bandPath(g, pts, cum, a0, a1) {
  if (a1 - a0 < 1) return false;
  g.beginPath();
  const s0 = ptAt(pts, cum, a0); g.moveTo(s0.x, s0.y);
  for (let i = 0; i < pts.length; i++) if (cum[i] > a0 && cum[i] < a1) g.lineTo(pts[i].x, pts[i].y);
  const s1 = ptAt(pts, cum, a1); g.lineTo(s1.x, s1.y);
  return true;
}
function drawStrips(g) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of strips) {
    const a0 = s.dir > 0 ? s.peeled * s.len : 0, a1 = s.dir > 0 ? s.len : s.len - s.peeled * s.len;
    if (bandPath(g, s.pts, s.cum, a0, a1)) {
      g.strokeStyle = 'rgba(60,25,15,0.16)'; g.lineWidth = STRIP_HW * 2 + 12; g.stroke();
      g.strokeStyle = `rgba(252,250,246,${0.5 + 0.36 * s.dry})`; g.lineWidth = STRIP_HW * 2; g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.5 - 0.42 * s.dry})`; g.lineWidth = STRIP_HW * 0.55; g.stroke();
      if (s.state === 'ready') {                 // 干透了：两端提示可揭
        for (const e of [s.pts[0], s.pts[s.pts.length - 1]]) {
          const pu = 0.5 + 0.5 * Math.sin(performance.now() / 260);
          g.strokeStyle = `rgba(232,86,63,${0.35 + 0.5 * pu})`; g.lineWidth = 7;
          g.beginPath(); g.arc(e.x, e.y, 46 + pu * 10, 0, TAU); g.stroke();
        }
      }
    }
    if (s.peeled > 0.01) {                       // 已揭起的部分：连到手指
      const f = ptAt(s.pts, s.cum, s.dir > 0 ? s.peeled * s.len : s.len - s.peeled * s.len);
      const tx = act && act.st === s ? act.x : f.x, ty = act && act.st === s ? act.y : f.y;
      g.strokeStyle = 'rgba(60,25,15,0.14)'; g.lineWidth = STRIP_HW * 2 + 8;
      g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = 'rgba(236,226,208,0.96)'; g.lineWidth = STRIP_HW * 1.8;
      g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(tx, ty); g.stroke();
      g.fillStyle = 'rgba(52,30,22,0.85)';
      for (let i = 0; i < Math.min(s.got, 40); i++) {
        const u = Math.random(), px = lerp(f.x, tx, u) + rnd(-40, 40), py = lerp(f.y, ty, u) + rnd(-40, 40);
        g.beginPath(); g.arc(px, py, rnd(3, 6), 0, TAU); g.fill();
      }
    }
  }
  if (act && act.type === 'draw' && act.pts.length > 1) {   // 正在贴：半透明预览
    g.strokeStyle = 'rgba(252,250,246,0.42)'; g.lineWidth = STRIP_HW * 2;
    g.beginPath(); g.moveTo(act.pts[0].x, act.pts[0].y);
    for (const p of act.pts) g.lineTo(p.x, p.y);
    g.lineTo(act.x, act.y); g.stroke();
  }
}

/* ================= 逐帧更新 ================= */
function update(dt) {
  if (phase === 'towel') {
    towelT += dt;
    $('towelBar').style.width = clamp(towelT / 3.5, 0, 1) * 100 + '%';
    if (towelT >= 3.5 && towelOn) { towelOn = false; $('bTowel').disabled = false; $('towelTxt').textContent = '毛孔张开了，可以开工'; }
  }
  if (phase === 'clean' || phase === 'care') {
    if (phase === 'clean') {
      stats.time += dt;
      if (cfg.mode === 'rush') {
        timeLeft -= dt;
        if (timeLeft <= 0) { timeLeft = 0; finish(); return; }
        if (Math.ceil(timeLeft) !== Math.ceil(timeLeft + dt)) dirty = true;
      }
    }
    pain = Math.max(0, pain - 0.11 * dt);
    if (blockT > 0) blockT -= dt;
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { combo = 0; hideCombo(); } }
    for (const s of strips) if (s.state === 'dry') {
      s.dry = Math.min(1, s.dry + dt / 3);
      if (s.dry >= 1) { s.state = 'ready'; Snd.tick(); toast('干透了，按住鼻贴的一端慢慢揭开'); }
    }
    const a = act;
    if (a && blockT <= 0) {
      if (a.type === 'ext') {
        const p = a.pore;
        if (!p) { pain = Math.min(1, pain + 0.4 * dt); }
        else if (p.state === 2) { pain = Math.min(1, pain + 0.5 * dt); p.red = Math.min(1, p.red + 1.2 * dt); }
        else {
          const cap = p.deep ? 0.55 : 1;
          const rate = 1.5 * (1 - 0.6 * p.hard) * (1 - 0.5 * p.depth) * (soft ? 1.7 : 1);
          p.prog = Math.min(cap, p.prog + rate * dt);
          p.red = Math.min(1, p.red + 0.1 * dt);
          Snd.squeeze(0.3 + p.prog * 0.7);
          if (p.prog >= 1) { pop(p, 'extractor'); act = null; Snd.stopLoops(); }
          else if (p.prog >= cap) {
            pain = Math.min(1, pain + 0.2 * dt);
            if (!p.capTold) { p.capTold = true; toast('太深了，挤不出来 —— 换镊子夹住往外拉'); }
          }
        }
      } else if (a.type === 'suck') {
        Snd.suck(1); pain = Math.min(1, pain + 0.05 * dt);
        let n = 0;
        for (const p of pores) {
          const d = Math.hypot(p.x - a.x, p.y - a.y);
          if (d > 130) continue;
          if (p.state === 2) { p.red = Math.min(1, p.red + 0.22 * dt); continue; }
          if (p.type === 'hair') continue;
          const cap = p.deep ? 0.55 : 1;
          p.suck += dt * 3.2 * (1 - 0.5 * p.hard) * (soft ? 1.5 : 1);
          p.prog = Math.min(cap, p.prog + dt * 3.0 * (soft ? 1.5 : 1));
          p.red = Math.min(1, p.red + 0.26 * dt);
          if (p.suck >= 1) {
            if (p.prog >= cap && cap >= 1) { pop(p, 'suction'); n++; }
            else if (!p.capTold) { p.capTold = true; toast('这颗太深，吸不动 —— 换镊子'); }
          }
        }
        if (n) Snd.tick();
      } else if (a.type === 'wipe') {
        a.sw -= dt; if (a.sw <= 0) { a.sw = 0.16; Snd.swish(); }
        for (const p of pores) {
          if (Math.hypot(p.x - a.x, p.y - a.y) > 130) continue;
          if (p.state !== 2 && p.type !== 'hair' && p.prog > 0.05) pop(p, 'tissue');
          p.red = Math.max(0, p.red - 0.55 * dt); p.blood = false;
        }
      } else if (a.type === 'cotton') {
        a.sw -= dt; if (a.sw <= 0) { a.sw = 0.2; Snd.swish(); }
        for (const p of pores) {
          if (Math.hypot(p.x - a.x, p.y - a.y) > 170) continue;
          p.red = Math.max(0, p.red - 1.5 * dt); p.blood = false;
        }
      }
    }
    if (pain >= 1) { pain = 0.6; blockT = 1.6; act = null; Snd.stopLoops(); Snd.hurt(); vibe([60, 40, 60]); toast('客户被弄疼了，轻一点！'); shake = 8; }
    if (phase === 'care') {
      for (const p of pores) if (p.red > 0) p.red = Math.max(0, p.red - 0.3 * dt);   // 化妆水在全脸慢慢起效
      const sum = redSum();
      care.prog = care.sum0 > 0.02 ? clamp(1 - sum / care.sum0, 0, 1) : 1;
      $('careBar').style.width = care.prog * 100 + '%';
      if (care.maskT < 0 && care.prog >= 0.85) {
        care.maskT = 0; act = null; Snd.chime();
        $('careTxt').textContent = '敷上面膜，收缩毛孔…';
      }
      if (care.maskT >= 0) { care.maskT += dt; if (care.maskT > 2.8) { finish(); return; } }
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.t += dt;
    if (q.t >= q.life) { parts.splice(i, 1); continue; }
    if (q.k !== 'ring') { q.vy += (q.g || 380) * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.vr) q.rot += q.vr * dt; }
  }
  for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += dt; if (floats[i].t > 0.9) floats.splice(i, 1); }
  if (locateT > 0) locateT -= dt;
  if (shake > 0.2) shake *= Math.pow(0.02, dt); else shake = 0;
  if (camAnim) {
    const k = 1 - Math.exp(-dt * 9);
    cam.x = lerp(cam.x, camAnim.x, k); cam.y = lerp(cam.y, camAnim.y, k); cam.z = lerp(cam.z, camAnim.z, k);
    clampCam();
    if (Math.hypot(cam.x - camAnim.x, cam.y - camAnim.y) < 2 && Math.abs(cam.z - camAnim.z) < 0.01) camAnim = null;
  }
  if (dirty) syncHud();
}

/* ================= 渲染 ================= */
function drawWorld(g, w, h, c, opt) {
  const z = c.z;
  g.save();
  g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-c.x, -c.y);
  const x0 = c.x - w / 2 / z, x1 = c.x + w / 2 / z, y0 = c.y - h / 2 / z, y1 = c.y + h / 2 / z;
  drawSkin(g, x0, y0, x1, y1, z);
  const m = 480;
  for (const p of pores) {
    if (p.x < x0 - m || p.x > x1 + m || p.y < y0 - m || p.y > y1 + m) continue;
    drawPore(g, p, opt.before);
  }
  if (!opt.still) {
    drawStrips(g);
    for (const q of parts) {
      const u = q.t / q.life;
      if (q.k === 'ring') { g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - u)})`; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.y, q.r * (1 + u * 2.2), 0, TAU); g.stroke(); }
      else if (q.k === 'dot') { g.fillStyle = q.c; g.globalAlpha = 1 - u; g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.fill(); g.globalAlpha = 1; }
      else if (q.k === 'hair') { g.save(); g.globalAlpha = 1 - u; g.translate(q.x, q.y); g.rotate(q.rot); g.strokeStyle = 'rgba(28,16,12,0.9)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(q.L, 0); g.stroke(); g.restore(); }
      else { g.save(); g.globalAlpha = 1 - u * u; g.translate(q.x, q.y); g.rotate(q.rot); plugShape(g, 0, 0, 0, q.L, q.w, q.type); g.restore(); }
    }
    for (const f of floats) {
      g.globalAlpha = 1 - f.t / 0.9; g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = `700 ${22 / z}px -apple-system,"PingFang SC",sans-serif`;
      g.fillText(f.txt, f.x, f.y - 30 / z - f.t * 60 / z); g.globalAlpha = 1;
    }
  }
  if (phase === 'towel') drawTowel(g);
  if (phase === 'care' && care.maskT >= 0) drawMask(g, clamp(care.maskT / 0.6, 0, 1));
  g.restore();
}
function drawTowel(g) {
  g.save();
  g.shadowColor = 'rgba(60,25,15,0.35)'; g.shadowBlur = 50; g.shadowOffsetY = 18;
  g.fillStyle = '#fbf8f3';
  const x = 330, y = 380, w = 1340, h = 1400, r = 90;
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
  g.restore();
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (tex) { g.fillStyle = g.createPattern(tex, 'repeat'); g.globalAlpha = 0.9; g.fillRect(x, y, w, h); g.globalAlpha = 1; }
  g.strokeStyle = 'rgba(170,148,128,0.2)'; g.lineWidth = 6;
  for (let i = 0; i < 60; i++) { g.beginPath(); g.moveTo(x, y + i * 26); g.lineTo(x + w, y + i * 26 + 18); g.stroke(); }
  g.strokeStyle = 'rgba(170,148,128,0.12)';
  for (let i = 0; i < 50; i++) { g.beginPath(); g.moveTo(x + i * 30, y); g.lineTo(x + i * 30 - 18, y + h); g.stroke(); }
  for (const fx of [0.3, 0.62]) {                       // 毛巾的褶皱
    const gr = g.createLinearGradient(x + w * fx - 60, 0, x + w * fx + 60, 0);
    gr.addColorStop(0, 'rgba(120,96,80,0)'); gr.addColorStop(0.5, 'rgba(120,96,80,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0.18)');
    g.fillStyle = gr; g.fillRect(x + w * fx - 60, y, 120, h);
  }
  g.restore();
}
function drawMask(g, a) {
  g.save(); g.globalAlpha = 0.72 * a;
  g.fillStyle = '#fdfcfa';
  const x = 420, y = 300, w = 1160, h = 1340, r = 240;
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
  g.globalAlpha = a;                              // 鼻孔处留出两个洞
  g.fillStyle = 'rgba(46,18,15,0.86)';
  for (const s of [NOSE.nosL, NOSE.nosR]) { g.beginPath(); g.ellipse(s.x, s.y, s.rx * 0.9, s.ry * 0.85, 0, 0, TAU); g.fill(); }
  g.restore();
}
function drawToolHead() {
  if (phase !== 'clean' && phase !== 'care') return;
  if (!ptr.inside && !ptr.down) return;
  const a = act, x = ptr.x, y = ptr.y;
  ctx.save();
  if (phase === 'care') {
    ctx.translate(x, y); ctx.rotate(-0.3);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.shadowColor = 'rgba(43,26,22,0.3)'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(180,220,210,0.55)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
  } else if (tool === 'extractor') {
    let cx = x, cy = y, R = 18;
    if (a && a.type === 'ext' && a.pore) { [cx, cy] = w2s(a.pore.x, a.pore.y); R = Math.max(12, a.pore.r * cam.z * 2.1); }
    const press = a && a.type === 'ext';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(43,26,22,0.25)'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(cx + R * 0.7 + 3, cy + R * 0.7 + 5); ctx.lineTo(cx + R * 0.7 + 86, cy + R * 0.7 + 92); ctx.stroke();
    const gr = ctx.createLinearGradient(cx, cy - R, cx + R * 2, cy + R * 2);
    gr.addColorStop(0, '#f7f9fb'); gr.addColorStop(0.5, '#aab4bd'); gr.addColorStop(1, '#e9eef2');
    ctx.strokeStyle = gr; ctx.lineWidth = press ? 6 : 7;
    ctx.beginPath(); ctx.arc(cx, cy, R * (press ? 0.94 : 1), 0, TAU); ctx.stroke();
    ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(cx + R * 0.7, cy + R * 0.7); ctx.lineTo(cx + R * 0.7 + 86, cy + R * 0.7 + 92); ctx.stroke();
  } else if (tool === 'tweezers') {
    const grip = a && a.type === 'tweez';
    ctx.lineCap = 'round'; ctx.strokeStyle = '#c3ccd4'; ctx.lineWidth = 6;
    const sp = grip ? 4 : 12;
    ctx.beginPath(); ctx.moveTo(x - sp, y); ctx.lineTo(x + 66, y + 96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + sp, y + 2); ctx.lineTo(x + 84, y + 84); ctx.stroke();
  } else if (tool === 'suction') {
    const R = 120 * cam.z, on = a && a.type === 'suck';
    ctx.fillStyle = on ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(43,26,22,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, R * 0.82, 0, TAU); ctx.stroke();
    if (on) { const pu = (performance.now() / 300) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - pu)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R * (1 - pu * 0.7), 0, TAU); ctx.stroke(); }
  } else if (tool === 'tissue') {
    ctx.translate(x, y); ctx.rotate(a && a.type === 'wipe' ? 0.2 : -0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.shadowColor = 'rgba(43,26,22,0.3)'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.rect(-46, -40, 92, 80); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(43,26,22,0.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-46, -8); ctx.lineTo(46, -8); ctx.stroke();
  }
  ctx.restore();
}
function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  const sx = shake ? rnd(-shake, shake) : 0, sy = shake ? rnd(-shake, shake) : 0;
  drawWorld(ctx, vw, vh, { x: cam.x + sx / cam.z, y: cam.y + sy / cam.z, z: cam.z }, { before: false, still: false });
  if (phase === 'towel') {                       // 蒸汽
    const t = performance.now() / 1000;
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.25 + i / 9) % 1;
      blob(ctx, vw * (0.2 + 0.6 * ((i * 0.37) % 1)), vh * (0.85 - u * 0.7), 90 + u * 120, 90 + u * 120, [255, 255, 255], 0.3 * (1 - u));
    }
  }
  if (locateT > 0 && phase === 'clean') {         // 找找看：圈出还没清的
    const pu = (performance.now() / 400) % 1;
    for (const p of pores) {
      if (p.state === 2) continue;
      const [x, y] = w2s(p.x, p.y);
      if (x < -30 || y < -30 || x > vw + 30 || y > vh + 30) continue;
      ctx.strokeStyle = `rgba(255,230,90,${0.9 * (1 - pu)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 12 + pu * 16, 0, TAU); ctx.stroke();
    }
  }
  if (pain > 0.55 && phase === 'clean') {        // 痛感提示
    const a = (pain - 0.55) / 0.45 * 0.35;
    const gr = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
    gr.addColorStop(0, 'rgba(230,40,30,0)'); gr.addColorStop(1, `rgba(230,40,30,${a})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
  }
  drawToolHead();
}

/* ================= HUD ================= */
const hudCache = {};
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function syncHud() {
  dirty = false;
  setTxt('sLeft', remaining()); setTxt('sOut', stats.out); setTxt('sLong', stats.longest.toFixed(1));
  setTxt('sTime', Math.ceil(timeLeft));
  const c = clamp(1 - pain, 0, 1), m = $('meter');
  $('meterFill').style.width = c * 100 + '%';
  m.classList.toggle('warn', c >= 0.35 && c < 0.65);
  m.classList.toggle('bad', c < 0.35);
}
let toastTimer = 0;
function toast(msg) {
  const el = $('toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2300);
}
function showCombo() {
  const el = $('combo'); el.textContent = '连击 ×' + combo; el.classList.remove('hidden');
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function hideCombo() { $('combo').classList.add('hidden'); }

/* ================= 输入 ================= */
const pointers = new Map();
let pinch = null, panning = false;
function setPtr(e) {
  ptr.x = e.clientX; ptr.y = e.clientY;
  const [wx, wy] = s2w(ptr.x, ptr.y); ptr.wx = wx; ptr.wy = wy;
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); Snd.unlock();
  try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  setPtr(e); ptr.down = true; ptr.inside = true; ptr.px = e.clientX; ptr.py = e.clientY; camAnim = null;
  if (phase !== 'clean' && phase !== 'care') return;
  if (pointers.size === 2) { if (act) toolUp(); panning = false; startPinch(); return; }
  if (pointers.size > 2) return;
  if (e.pointerType === 'mouse' && e.button !== 0) { panning = true; return; }
  if (blockT > 0) return;
  if (phase === 'care') { act = { type: 'cotton', x: ptr.wx, y: ptr.wy, sw: 0 }; return; }
  toolDown(ptr.wx, ptr.wy);
});
cv.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (p) { p.x = e.clientX; p.y = e.clientY; }
  setPtr(e); ptr.inside = true;
  if (pinch && pointers.size >= 2) { applyPinch(); return; }
  if (panning) { cam.x -= (e.clientX - ptr.px) / cam.z; cam.y -= (e.clientY - ptr.py) / cam.z; ptr.px = e.clientX; ptr.py = e.clientY; clampCam(); camAnim = null; return; }
  if (act) toolMove(ptr.wx, ptr.wy);
});
function endPtr(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) { ptr.down = false; panning = false; if (act) toolUp(); }
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', () => { ptr.inside = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [wx, wy] = s2w(e.clientX, e.clientY);
  cam.z = clamp(cam.z * Math.exp(-e.deltaY * 0.0016), zMin, zMax);
  const [nx, ny] = s2w(e.clientX, e.clientY);
  cam.x += wx - nx; cam.y += wy - ny; clampCam(); camAnim = null;
}, { passive: false });
function startPinch() {
  const [a, b] = [...pointers.values()];
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [wx, wy] = s2w(mx, my);
  pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z: cam.z, wx, wy };
}
function applyPinch() {
  const [a, b] = [...pointers.values()];
  const d = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  cam.z = clamp(pinch.z * d / pinch.d, zMin, zMax);
  const [nx, ny] = s2w(mx, my);
  cam.x += pinch.wx - nx; cam.y += pinch.wy - ny; clampCam();
}
window.addEventListener('keydown', e => {
  if (phase !== 'clean') return;
  const order = ['extractor', 'tweezers', 'suction', 'strip', 'tissue', 'hand'];
  const i = parseInt(e.key, 10) - 1;
  if (i >= 0 && i < order.length) setTool(order[i]);
});

/* ================= 流程 ================= */
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function setTool(t) {
  tool = t;
  document.querySelectorAll('#toolbar button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  const tips = {
    extractor: '粉刺针：按住一颗黑头，看它慢慢冒出来', tweezers: '镊子：夹住冒头的角栓，匀速往外拉',
    suction: '吸黑头仪：按住滑过一片区域', strip: '鼻贴：顺着鼻翼划一条线，等干透再揭开',
    tissue: '纸巾：擦掉只出来一半的角栓，顺便擦红', hand: '单指拖动平移，双指捏合缩放',
  };
  toast(tips[t]);
}
function startGame() {
  Snd.unlock();
  cfg.seed = cfg.seed || ((Math.random() * 4294967295) >>> 0);
  buildWorld();
  cam.x = 1000; cam.y = 1200; cam.z = clamp(zMin * 1.1, zMin, zMax); clampCam();
  phase = 'towel'; towelT = 0; towelOn = true; timeLeft = 60; locateT = 0;
  show('menu', false); show('result', false); show('stripView', false);
  show('top', true); show('towelUI', true); show('toolbar', false); show('careUI', false); show('meter', false);
  show('stTimeBox', cfg.mode === 'rush');
  $('bTowel').disabled = true; $('towelTxt').textContent = '热毛巾敷鼻中…'; $('towelBar').style.width = '0%';
  Snd.steam(3.5);
  dirty = true;
}
function beginClean(isSoft) {
  soft = isSoft; phase = 'clean';
  show('towelUI', false); show('toolbar', true); show('meter', true);
  show('stTimeBox', cfg.mode === 'rush');
  setTool('extractor');
  if (!isSoft) toast('没热敷，毛孔没张开，黑头会更顽固');
  dirty = true;
}
function startCare() {
  if (phase !== 'clean') return;
  phase = 'care'; act = null; Snd.stopLoops();
  care = { sum0: redSum(), prog: 0, maskT: -1 };
  show('toolbar', false); show('careUI', true); show('meter', false);
  $('careTxt').textContent = care.sum0 < 0.02 ? '敷上面膜，收缩毛孔…' : '用化妆棉擦掉红肿';
  toast('最后一步：护理收尾');
}
function finish() {
  phase = 'result'; act = null; Snd.stopLoops(); Snd.chime(); hideCombo();
  show('toolbar', false); show('careUI', false); show('meter', false); show('top', false);
  const out = stats.out, total = stats.total, rate = total ? out / total : 0, red = total ? redSum() / total : 0;
  let title;
  if (cfg.mode === 'rush') title = out >= 220 ? '闪电手速' : out >= 120 ? '手稳心细' : '热身完毕';
  else if (out >= total && total > 0) title = red < 0.16 ? '毛孔清道夫' : '清完了，但客户哭了';
  else if (stats.longest >= 14) title = '长条猎手';
  else if (rate >= 0.85) title = '解压达人';
  else if (rate >= 0.5) title = '半途而废';
  else title = '见好就收';
  $('rTitle').textContent = title;
  $('rSub').textContent = `${CLIENTS[cfg.client].name}的鼻子 · 清出 ${out}/${total} 颗（${Math.round(rate * 100)}%）` + (stats.snaps ? ` · 拔断 ${stats.snaps} 根` : '');
  $('rOut').textContent = out; $('rLong').textContent = stats.longest.toFixed(1);
  $('rCombo').textContent = stats.maxCombo;
  $('rTime').textContent = cfg.mode === 'rush' ? '60s' : fmtTime(stats.time);
  $('rSeed').textContent = '题目编号 ' + cfg.seed + ' · 同一编号 = 同一颗鼻子';
  const still = { x: 1000, y: 1180, z: 360 / 900 };
  drawWorld($('cBefore').getContext('2d'), 360, 360, still, { before: true, still: true });
  drawWorld($('cAfter').getContext('2d'), 360, 360, still, { before: false, still: true });
  drawTissue($('cTissue'), extracted);
  show('bMore', cfg.mode === 'relax' && remaining() > 0);
  show('result', true);
}
const fmtTime = s => (s >= 60 ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : Math.ceil(s) + 's');

function drawTissue(c, list) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, w, h);
  const r = mulberry32(list.length * 977 + 13);
  g.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(150,130,110,${0.04 + r() * 0.06})`;
    const x = r() * w, y = r() * h, a = r() * TAU, l = 8 + r() * 22;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.strokeStyle = 'rgba(150,130,110,0.18)'; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  if (!list.length) {
    g.fillStyle = '#a08c80'; g.font = '600 22px -apple-system,"PingFang SC",sans-serif'; g.textAlign = 'center';
    g.fillText('纸巾上干干净净 —— 一颗都没清出来', w / 2, h / 2); return;
  }
  blob(g, w / 2, h * 0.54, w * 0.36, h * 0.3, [226, 200, 120], 0.22);       // 油渍
  const items = list.slice().sort((a, b) => a.len - b.len);              // 长的画在最上面
  const n = items.length, show = Math.min(n, 520);
  let maxLen = 1; for (const it of items) if (it.len > maxLen) maxLen = it.len;
  const k = clamp(130 / (maxLen * MM), 0.2, 1);                          // 最长的一根也要放得下
  for (let i = 0; i < show; i++) {
    const it = items[n - show + i], a = r() * TAU, rr = Math.sqrt(r());
    const x = w / 2 + Math.cos(a) * w * 0.33 * rr, y = h * 0.54 + Math.sin(a) * h * 0.27 * rr, rot = r() * TAU;
    if (it.type === 'hair') {
      g.strokeStyle = 'rgba(28,16,12,0.85)'; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(rot) * 46 * k, y + Math.sin(rot) * 46 * k); g.stroke();
    } else plugShape(g, x, y, rot, Math.max(8, it.len * MM * k), Math.max(3.5, it.w * k * 1.2), it.type);
  }
}
function showStripView(st) {
  const c = $('cStrip'), g = c.getContext('2d'), w = c.width, h = c.height;
  g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(236,226,208,0.96)'; g.strokeStyle = 'rgba(60,25,15,0.18)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(40, 60); g.lineTo(w - 40, 50); g.lineTo(w - 34, h - 56); g.lineTo(46, h - 48); g.closePath(); g.fill(); g.stroke();
  const r = mulberry32(st.got * 131 + 7);
  for (let i = 0; i < st.got; i++) {
    const x = 70 + r() * (w - 140), y = 76 + r() * (h - 150), a = r() * TAU;
    plugShape(g, x, y, a, rnd(14, 44), rnd(6, 10), r() < 0.25 ? 'white' : 'black');
  }
  $('stripTxt').textContent = `鼻贴背面 · 一口气粘下 ${st.got} 颗`;
  show('stripView', true);
}

/* ---- 成绩图 ---- */
function makeCard() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1440;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 1440); gr.addColorStop(0, '#fff4ec'); gr.addColorStop(1, '#f6cdb9');
  g.fillStyle = gr; g.fillRect(0, 0, 1080, 1440);
  g.textAlign = 'center'; g.fillStyle = '#2b1a16';
  g.font = '800 64px -apple-system,"PingFang SC",sans-serif'; g.fillText('鼻头清洁', 540, 110);
  g.font = '600 34px -apple-system,"PingFang SC",sans-serif'; g.fillStyle = '#7a5c52';
  g.fillText($('rTitle').textContent + ' · ' + CLIENTS[cfg.client].name + '的鼻子', 540, 166);
  const still = { x: 1000, y: 1180, z: 480 / 900 };
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = 480;
  for (let i = 0; i < 2; i++) {
    const t = tmp.getContext('2d'); t.clearRect(0, 0, 480, 480);
    drawWorld(t, 480, 480, still, { before: i === 0, still: true });
    const x = i === 0 ? 40 : 560;
    g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, 210, 480, 480, 36) : g.rect(x, 210, 480, 480); g.clip();
    g.drawImage(tmp, x, 210); g.restore();
    g.fillStyle = '#7a5c52'; g.font = '600 30px -apple-system,"PingFang SC",sans-serif';
    g.fillText(i === 0 ? '清理前' : '清理后', x + 240, 740);
  }
  g.fillStyle = '#2b1a16'; g.font = '800 76px -apple-system,"PingFang SC",sans-serif';
  g.fillText(stats.out + ' 颗', 270, 850);
  g.fillText(stats.longest.toFixed(1) + ' mm', 810, 850);
  g.fillStyle = '#7a5c52'; g.font = '600 30px -apple-system,"PingFang SC",sans-serif';
  g.fillText('清出角栓', 270, 898); g.fillText('最长一根', 810, 898);
  g.fillText('最高连击 ×' + stats.maxCombo + ' · 用时 ' + fmtTime(stats.time), 540, 960);
  g.save(); g.translate(180, 1010); g.scale(1, 1); g.drawImage($('cTissue'), 0, 0, 720, 300); g.restore();
  g.fillStyle = '#7a5c52'; g.font = '500 24px -apple-system,"PingFang SC",sans-serif';
  g.fillText('题目编号 ' + cfg.seed + ' · 打开链接挑战同一颗鼻子', 540, 1380);
  g.fillStyle = '#a08c80'; g.font = '500 20px -apple-system,"PingFang SC",sans-serif';
  g.fillText('仅供娱乐，请勿模仿', 540, 1416);
  return c;
}

/* ================= 菜单 ================= */
function buildMenu() {
  const box = $('clients');
  CLIENTS.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `${c.name}<small>${c.tag}</small>`;
    b.addEventListener('click', () => { cfg.client = i; saveCfg(); syncMenu(); preview(); });
    box.appendChild(b);
  });
  const fmt = {
    count: v => v + ' 颗', size: v => Math.round(v * 100) + '%', len: v => Math.round(v * 100) + '%',
    hard: v => (v < 0.34 ? '软' : v < 0.67 ? '中' : '硬'), depth: v => (v < 0.34 ? '浅' : v < 0.67 ? '中' : '深'),
    white: v => v + ' 颗', hair: v => v + ' 根',
  };
  document.querySelectorAll('#menu input[type=range]').forEach(el => {
    el.addEventListener('input', () => {
      cfg[el.dataset.k] = parseFloat(el.value); saveCfg(); syncMenu(); schedulePreview();
    });
  });
  document.querySelectorAll('#menu [data-tog]').forEach(b => b.addEventListener('click', () => {
    cfg[b.dataset.tog] = !cfg[b.dataset.tog]; saveCfg(); syncMenu();
  }));
  document.querySelectorAll('#menu [data-mode]').forEach(b => b.addEventListener('click', () => {
    cfg.mode = b.dataset.mode; saveCfg(); syncMenu();
  }));
  syncMenu();
  function syncMenu() {
    document.querySelectorAll('#clients button').forEach((b, i) => b.classList.toggle('on', i === cfg.client));
    document.querySelectorAll('#menu input[type=range]').forEach(el => {
      const k = el.dataset.k;
      if (parseFloat(el.value) !== cfg[k]) el.value = cfg[k];
      el.nextElementSibling.textContent = fmt[k](cfg[k]);
    });
    document.querySelectorAll('#menu [data-tog]').forEach(b => b.classList.toggle('on', !!cfg[b.dataset.tog]));
    document.querySelectorAll('#menu [data-mode]').forEach(b => b.classList.toggle('on', cfg.mode === b.dataset.mode));
    Snd.setOn(cfg.sound);
    $('bSound').textContent = cfg.sound ? '音效开' : '音效关';
  }
  window.__syncMenu = syncMenu;
  if (fromFriend) { const b = $('banner'); b.textContent = `来自「${fromFriend}」的挑战：同一颗鼻子，看你能清出多少`; b.classList.remove('hidden'); }
}
let pvTimer = 0;
function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(preview, 220); }
function preview() { if (phase !== 'menu') return; buildWorld(); }

/* ================= 事件绑定 ================= */
document.querySelectorAll('#toolbar button').forEach(b => b.addEventListener('click', () => { Snd.unlock(); if (act) toolUp(); setTool(b.dataset.tool); }));
$('bStart').addEventListener('click', startGame);
$('bMax').addEventListener('click', () => {
  Object.assign(cfg, { count: 1200, size: 1.3, len: 2.5, hard: 0.1, depth: 0.15, white: 60, hair: 12 });
  saveCfg(); window.__syncMenu(); preview(); toast('爽感拉满：1200 颗，又长又软');
});
$('bTowel').addEventListener('click', () => beginClean(true));
$('bSkip').addEventListener('click', () => beginClean(false));
$('bSound').addEventListener('click', () => { cfg.sound = !cfg.sound; saveCfg(); window.__syncMenu(); Snd.unlock(); });
$('bFind').addEventListener('click', () => {
  if (phase !== 'clean') return;
  const left = pores.filter(p => p.state !== 2);
  if (!left.length) { toast('已经一颗不剩了'); return; }
  locateT = 2.6;
  let best = left[0], bd = 1e9;
  for (const p of left) { const d = Math.hypot(p.x - cam.x, p.y - cam.y); if (d < bd) { bd = d; best = p; } }
  camAnim = { x: best.x, y: best.y, z: Math.max(cam.z, zMin * 2.4) };
  toast('黄圈 = 还没清的，共 ' + left.length + ' 颗');
});
let doneArmed = 0;
$('bDone').addEventListener('click', () => {
  if (phase !== 'clean') return;
  if (remaining() > 0 && Date.now() - doneArmed > 3000) {
    doneArmed = Date.now();
    toast(`还有 ${remaining()} 颗没清，再点一次「完成」直接收工`); return;
  }
  startCare();
});
$('bCareSkip').addEventListener('click', finish);
$('stripView').addEventListener('click', () => show('stripView', false));
$('bAgain').addEventListener('click', () => {
  cfg.seed = 0; phase = 'menu'; show('result', false); show('menu', true); buildWorld();
});
$('bMore').addEventListener('click', () => { show('result', false); phase = 'clean'; show('top', true); show('toolbar', true); show('meter', true); dirty = true; });
$('bLink').addEventListener('click', async () => {
  const url = shareUrl(), txt = `我在《鼻头清洁》清出了 ${stats.out} 颗角栓，最长一根 ${stats.longest.toFixed(1)}mm。同一颗鼻子，你来试试：${url}`;
  try { await navigator.clipboard.writeText(txt); toast('挑战链接已复制，去发给朋友吧'); }
  catch (e) { prompt('复制下面的链接发给朋友', txt); }
});
$('bSave').addEventListener('click', async () => {
  const card = makeCard();
  const blob = await new Promise(res => card.toBlob(res, 'image/png'));
  const file = new File([blob], 'blackhead-' + cfg.seed + '.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: '鼻头清洁', text: '我清出了 ' + stats.out + ' 颗角栓' }); return; } catch (e) { /* 用户取消，继续走下载 */ }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('成绩图已保存（手机上也可用浏览器打开后长按图片保存）');
});
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
document.addEventListener('visibilitychange', () => { if (document.hidden) Snd.stopLoops(); });

/* ================= 启动 ================= */
// 调试/自动化测试用的只读入口（不影响玩法）
window.__bh = {
  get pores() { return pores; }, get phase() { return phase; }, get stats() { return stats; },
  get soft() { return soft; }, cam, w2s, s2w, strips: () => strips, card: () => makeCard(),
};
mkTex();
buildMenu();
resize();
buildWorld();
cam.x = 1000; cam.y = 1200; cam.z = clamp(zMin * 1.1, zMin, zMax); clampCam();
let last = performance.now();
(function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); render();
  requestAnimationFrame(loop);
})(last);
})();
