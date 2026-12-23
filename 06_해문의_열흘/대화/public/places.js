const LINE = '#3a1f2b';
const P = (g, d, fill, stroke, lw = 2) => { const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = g.lineCap = 'round'; g.stroke(p); } return p; };
const clipIn = (g, path, fn) => { g.save(); g.clip(path); fn(); g.restore(); };
// 장소 그림. 640×400에 그린 뒤 도트로 바꾼다. 때(day/dusk/night)와 비(rain)에 따라 빛이 달라진다.
const SKY = {
  day: ['#2f7fd6', '#7fc0ee', '#dff1f2'], dusk: ['#4a3f86', '#e2697a', '#ffc46b'],
  night: ['#0a0d30', '#1c2a62', '#3b4f8c'], dawn: ['#3b5a9e', '#c79ac0', '#ffd9a6'], rain: ['#6d7f94', '#93a5b2', '#b9c6c8'],
};
const R = (g, x, y, w, h, f, s, lw = 2) => { if (f) { g.fillStyle = f; g.fillRect(x, y, w, h); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.strokeRect(x, y, w, h); } };
const grad = (g, y0, y1, cs) => { const r = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => r.addColorStop(i / (cs.length - 1), c)); return r; };
const circ = (g, x, y, r, f, s, lw = 2) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw; g.stroke(); } };
const txt = (g, t, x, y, c, px = 12, al = 'center', bold) => { g.font = `${px}px G`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
const glow = (g, x, y, r, c) => { g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); };
const dark = t => t === 'night' || t === 'dusk';

function cloud(g, x, y, s, t, seed) {
  const r = rng(seed), top = { day: '#ffffff', dusk: '#ffd9a8', night: '#4a5c96', dawn: '#ffe9d6', rain: '#a9b7bf' }[t], bot = { day: '#a9cdea', dusk: '#b2567e', night: '#232f66', dawn: '#c69fc4', rain: '#7c8d9b' }[t];
  const bl = []; for (let i = 0; i < 26; i++) { const u = r(), v = r(); bl.push([x + (u - .5) * 190 * s * (1 - v * .7), y - v * 105 * s, (18 + r() * 20) * s]); }
  for (const [a, b, c] of bl) circ(g, a + 7 * s, b + 9 * s, c, bot);
  for (const [a, b, c] of bl) circ(g, a, b, c * .92, top);
  g.fillStyle = bot; g.globalAlpha = .55; for (const [a, b, c] of bl.slice(0, 12)) { g.beginPath(); g.arc(a + 6 * s, b + 8 * s, c * .6, .2, 2.6); g.fill(); } g.globalAlpha = 1;
}
function sky(g, t, h = 400) {
  R(g, 0, 0, 640, h, grad(g, 0, h, SKY[t]));
  if (t === 'night') { const r = rng(9); for (let i = 0; i < 110; i++) R(g, r() * 640 | 0, r() * h * .75 | 0, r() > .85 ? 3 : 2, 2, r() > .5 ? '#fff' : '#9db4ff'); }
}
function sea(g, t, y0, y1) {
  const c = { day: ['#1f6fc0', '#3fa0d8'], dusk: ['#7a3f78', '#e58a68'], night: ['#0a1238', '#1c2f66'], dawn: ['#5a6cae', '#d8b0b8'], rain: ['#5c7080', '#7b8f99'] }[t];
  R(g, 0, y0, 640, y1 - y0, grad(g, y0, y1, c));
  const r = rng(4), l = { day: '#bfe6f7', dusk: '#ffd58e', night: '#7f9ce0', dawn: '#ffe3c8', rain: '#a4b4bb' }[t];
  for (let i = 0; i < 90; i++) { const v = r(), y = y0 + 3 + v * v * (y1 - y0 - 6); R(g, r() * 640 | 0, y | 0, (4 + v * 34) | 0, 1 + v * 2 | 0, l); }
  if (t === 'dusk') { circ(g, 190, y0 - 12, 26, '#fff0b8'); for (let i = 0; i < 14; i++) R(g, 190 - 26 + r() * 20, y0 + 4 + i * 7, 20 + r() * 26, 3, '#fff0b8'); }
  if (t === 'night') { circ(g, 470, 62, 20, '#fdf6cf'); circ(g, 479, 56, 17, '#141c4c'); }
}
const inkOf = t => ({ day: '#2d2438', dusk: '#2a1636', night: '#0c0c26', dawn: '#33284a', rain: '#2a3038' })[t];
function tree(g, x, y, s, t, seed = 3) {
  const r = rng(seed), c = { day: ['#1f5c3a', '#3f9a4a', '#8fd05a'], dusk: ['#3a2340', '#7a4650', '#d98a58'], night: ['#0a1a2c', '#16324a', '#2a5468'], dawn: ['#2c4a56', '#5a8a74', '#c8d090'], rain: ['#2c4a44', '#4a7462', '#7a9f7a'] }[t];
  R(g, x - 5 * s, y - 50 * s, 10 * s, 50 * s, inkOf(t));
  const b = []; for (let i = 0; i < 34; i++) b.push([x + (r() - .5) * 96 * s, y - 50 * s - r() * 82 * s, (12 + r() * 12) * s]);
  c.forEach((k, i) => b.forEach(([a, d, e], j) => { if (j % 3 >= i - 0 || i === 0) circ(g, a - i * 5 * s, d - i * 6 * s, e * (1 - i * .27), k); }));
}
function pole(g, x, y0, y1, t) {
  const k = inkOf(t); R(g, x - 4, y0, 8, y1 - y0, { day: '#8d8a92', dusk: '#54385a', night: '#1c2246', dawn: '#6b6480', rain: '#6f757c' }[t], k, 2);
  R(g, x - 34, y0 + 14, 68, 5, k); R(g, x - 26, y0 + 32, 52, 5, k); for (const d of [-30, -16, 16, 30]) R(g, x + d - 2, y0 + 7, 5, 7, '#e8e6e0');
}
const wire = (g, a, b, c, d, t, sag = 22) => { g.strokeStyle = inkOf(t); g.lineWidth = 1.6; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2, (b + d) / 2 + sag, c, d); g.stroke(); };
function tint(g, t) {
  const c = { dusk: 'rgba(255,170,130,1)', night: 'rgba(84,92,170,1)', dawn: 'rgba(232,206,232,1)', rain: 'rgba(188,200,214,1)' }[t];
  if (!c) return; g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(0, 0, 640, 400); g.restore();
}
function rainFx(g) { const r = rng(77); g.strokeStyle = 'rgba(226,238,248,.85)'; g.lineWidth = 1.4; for (let i = 0; i < 150; i++) { const x = r() * 660, y = r() * 400, l = 14 + r() * 18; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * .28, y + l); g.stroke(); } }
function clockFace(g, x, y, r, h, m, rim = '#6b3d26', face = '#fff8e2') {
  circ(g, x, y, r + r * .16, rim, LINE, 2); circ(g, x, y, r, face, LINE, 1.5);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; R(g, x + Math.sin(a) * r * .82 - 1, y - Math.cos(a) * r * .82 - 1, r > 16 ? 3 : 2, r > 16 ? 3 : 2, LINE); }
  const hand = (a, l, w) => { g.strokeStyle = LINE; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
  hand((h % 12 + m / 60) * Math.PI / 6, r * .5, Math.max(2, r * .11)); hand(m * Math.PI / 30, r * .76, Math.max(1.4, r * .07));
}
// 실내 창문: 바깥 하늘을 비친다
function win(g, x, y, w, h, t, fn) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); R(g, x, y, w, h, grad(g, y, y + h, SKY[t])); fn && fn(); g.restore();
  R(g, x, y, w, h, null, '#e9dcc4', 8); R(g, x - 4, y - 4, w + 8, h + 8, null, LINE, 2); R(g, x + 4, y + 4, w - 8, h - 8, null, LINE, 1.5); R(g, x + w / 2 - 4, y, 8, h, '#e9dcc4', LINE, 1.5);
}
function roomTint(g, t) { const c = { dusk: 'rgba(255,208,170,1)', night: 'rgba(196,186,214,1)', rain: 'rgba(214,218,226,1)', dawn: 'rgba(226,212,232,1)' }[t]; if (c) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(0, 0, 640, 400); g.restore(); } }

const PLACE = {
  home(g, t) {
    R(g, 0, 0, 640, 300, '#e6dcc0'); for (let x = 0; x < 640; x += 32) { R(g, x, 0, 2, 300, '#d5c7a2'); for (let y = 14; y < 290; y += 36) { circ(g, x + 17, y + (x / 32 % 2) * 18, 3, '#c9a98a'); } }
    R(g, 0, 290, 640, 110, '#c98f4a'); R(g, 0, 284, 640, 10, '#8a5a30', LINE, 2); for (let i = 0; i < 9; i++) wire(g, 320 + (i - 4) * 60, 294, 320 + (i - 4) * 150, 400, 'day', 0);
    win(g, 210, 46, 200, 138, t, () => { cloud(g, 340, 176, .8, t, 5); R(g, 200, 160, 230, 40, t === 'night' ? '#131a40' : '#5b8a66'); });
    P(g, 'M190 36 H262 C256 100 240 140 206 190 H190Z', '#8fc0d8', LINE, 2); P(g, 'M430 36 H358 C364 100 380 140 414 190 H430Z', '#8fc0d8', LINE, 2);
    R(g, 40, 60, 104, 128, '#fff', LINE, 2); R(g, 40, 60, 104, 30, '#d8453a', LINE, 2); txt(g, '8월', 92, 76, '#fff', 24); for (let i = 1; i <= 31; i++) { const q = i, cx = 50 + (q % 7) * 14.5, cy = 102 + ((q / 7) | 0) * 17; R(g, cx, cy, 6, 6, q % 7 === 0 ? '#d8453a' : '#7a7484'); if (q === 23) circ(g, cx + 3, cy + 3, 8, null, '#d8453a', 2.5); }
    R(g, 452, 70, 160, 10, '#a06a3a', LINE, 2); const bk = ['#b8453f', '#3f6fae', '#e0b040', '#4f8f62', '#7a5a9a', '#d87f4a', '#5a5a6a']; for (let i = 0; i < 9; i++) R(g, 460 + i * 13, 32 + (i * 7 % 11), 12, 38 - (i * 7 % 11), bk[i % 7], LINE, 1.5);
    P(g, 'M582 70 L588 40 H604 L608 70Z', '#caa23a', LINE, 2);
    R(g, 176, 214, 300, 12, '#a86c38', LINE, 2); R(g, 190, 226, 90, 96, '#94582c', LINE, 2); R(g, 200, 240, 70, 32, '#a86c38', LINE, 1.5); R(g, 200, 280, 70, 32, '#a86c38', LINE, 1.5); circ(g, 235, 256, 3, '#f0d890'); circ(g, 235, 296, 3, '#f0d890'); R(g, 452, 226, 12, 104, '#94582c', LINE, 2);
    R(g, 296, 178, 104, 36, '#4a4654', LINE, 2); circ(g, 318, 196, 13, '#23202a', '#9a96a6', 2); circ(g, 378, 196, 13, '#23202a', '#9a96a6', 2); R(g, 336, 184, 24, 12, '#c8c4d0', LINE, 1); R(g, 336, 201, 24, 5, '#d8453a');
    R(g, 414, 202, 44, 12, '#3f6b52', LINE, 1.5); R(g, 418, 192, 38, 10, '#7a3a4a', LINE, 1.5);
    circ(g, 548, 236, 46, '#dcebf0', LINE, 2); for (let i = 0; i < 5; i++) { g.save(); g.translate(548, 236); g.rotate(i * 1.2566); P(g, 'M0 0 C10 -14 24 -30 8 -38 C-6 -36 -8 -14 0 0Z', '#5aa6c8', LINE, 1.4); g.restore(); } for (let r = 16; r < 46; r += 10) circ(g, 548, 236, r, null, '#8a98a4', 1.4); circ(g, 548, 236, 8, '#f4f4f0', LINE, 1.6); R(g, 543, 282, 10, 42, '#c9d4d8', LINE, 2); R(g, 514, 322, 68, 14, '#dcebf0', LINE, 2);
    P(g, 'M20 330 H168 L150 392 H0Z', '#eef0f4', LINE, 2); P(g, 'M20 330 H168 L160 356 H12Z', '#8fb2d8', LINE, 2);
    roomTint(g, t);
    if (t === 'night') { glow(g, 320, 20, 260, 'rgba(120,96,40,.75)'); }
  },
  station(g, t) {
    sky(g, t, 260); cloud(g, 520, 150, 1.15, t, 21); cloud(g, 90, 120, .7, t, 8);
    R(g, 0, 210, 640, 40, { day: '#4f8f62', dusk: '#5a3a58', night: '#101c34', dawn: '#5f7c86', rain: '#5b7268' }[t]);
    R(g, 0, 248, 640, 60, { day: '#6a9a58', dusk: '#6a4658', night: '#16203a', dawn: '#6f8a86', rain: '#66806e' }[t]); g.save();
    R(g, 0, 306, 640, 94, '#d9cdb4'); for (let y = 306, i = 0; y < 400; y += 12 + i * 4, i++) { R(g, 0, y, 640, 1.5, '#b3a488'); for (let x = -((i % 2) * 30); x < 640; x += 60 + i * 6) R(g, x, y, 1.5, 12 + i * 4, '#b3a488'); }
    R(g, 130, 170, 380, 138, '#efe3c6', LINE, 2.4); R(g, 130, 276, 380, 32, '#a4553c', LINE, 2); for (let x = 140; x < 510; x += 24) R(g, x, 276, 1.5, 32, '#7c3a2a');
    P(g, 'M108 172 L150 112 H490 L532 172Z', '#3f7a94', LINE, 2.4); for (let x = 168; x < 490; x += 18) wire(g, x, 114, 320 + (x - 320) * 1.22, 172, 'day', 0);
    P(g, 'M250 172 V92 L320 56 L390 92 V172Z', '#f7ecd2', LINE, 2.4); P(g, 'M238 98 L320 52 L402 98 L402 86 L320 40 L238 86Z', '#2f5f78', LINE, 2.2);
    clockFace(g, 320, 98, 22, PLACE.fixed ? 6 : 3, PLACE.fixed ? 28 : 40, '#c9a24a');
    R(g, 244, 136, 152, 30, '#2a5a8c', LINE, 2); txt(g, '해 문 역', 320, 152, '#fff', 24);
    R(g, 262, 196, 116, 112, '#4a3c44', LINE, 2); R(g, 268, 202, 50, 106, '#9cc6cc', LINE, 1.6); R(g, 322, 202, 50, 106, '#9cc6cc', LINE, 1.6); R(g, 310, 246, 4, 20, '#e8c860'); R(g, 326, 246, 4, 20, '#e8c860');
    for (const x of [152, 200, 402, 450]) { R(g, x, 196, 38, 56, '#9cc6cc', LINE, 2); R(g, x + 18, 196, 2, 56, LINE); R(g, x, 222, 38, 2, LINE); }
    R(g, 540, 196, 66, 126, '#4f9a8a', LINE, 2.4); R(g, 548, 214, 50, 76, '#c8e4e0', LINE, 2); R(g, 560, 224, 26, 34, '#e8a83a', LINE, 2); R(g, 540, 190, 66, 16, '#2f6f62', LINE, 2); txt(g, '공중전화', 573, 199, '#fff', 12);
    R(g, 40, 300, 92, 10, '#9a6838', LINE, 2); R(g, 40, 282, 92, 8, '#9a6838', LINE, 2); R(g, 48, 310, 6, 24, LINE); R(g, 118, 310, 6, 24, LINE);
    g.restore();
    tree(g, 60, 292, 1.1, t, 11); tree(g, 628, 330, 1.2, t, 31);
    tint(g, t);
    if (dark(t)) { for (const x of [152, 200, 402, 450]) R(g, x + 2, 198, 34, 52, '#ffd978'); R(g, 270, 204, 46, 102, '#ffe39a'); R(g, 324, 204, 46, 102, '#ffe39a'); R(g, 550, 216, 46, 72, '#d8f4e8'); R(g, 560, 224, 26, 34, '#c87820', LINE, 2); glow(g, 320, 260, 190, 'rgba(150,100,30,.6)'); glow(g, 573, 250, 90, 'rgba(60,120,100,.5)'); clockFace(g, 320, 98, 22, PLACE.fixed ? 6 : 3, PLACE.fixed ? 28 : 40, '#c9a24a', '#fff3bc'); }
  },
  watch(g, t) {
    R(g, 0, 0, 640, 296, '#6f4a34'); for (let x = 0; x < 640; x += 40) R(g, x, 0, 2, 296, '#4d3024'); R(g, 0, 236, 640, 60, '#54342a', LINE, 2);
    win(g, 30, 40, 116, 170, t, () => cloud(g, 90, 200, .7, t, 6)); txt(g, '당시정', 88, 70, '#c23a34', 24);
    const cl = [[196, 60, 24, 1, 10], [262, 48, 18, 7, 25], [322, 66, 28, 10, 8], [392, 46, 20, 4, 50], [452, 70, 24, 11, 35], [520, 50, 22, 2, 20], [586, 70, 26, 8, 5], [184, 130, 18, 5, 45], [240, 116, 22, 9, 15], [392, 116, 22, 6, 40], [520, 124, 20, 12, 30], [590, 142, 18, 3, 55]];
    for (const [x, y, r, h, m] of cl) clockFace(g, x, y, r, PLACE.sync ? 3 : h, PLACE.sync ? 0 : m, ['#8a4a28', '#c9a24a', '#3f6f74', '#a23a34'][x % 4]);
    R(g, 296, 108, 52, 126, '#7c3f22', LINE, 2.4); clockFace(g, 322, 136, 17, PLACE.sync ? 3 : 12, PLACE.sync ? 0 : 20, '#c9a24a'); R(g, 306, 162, 32, 62, '#3a2018', LINE, 2); wire(g, 322, 164, 330, 206, 'day', 0); circ(g, 331, 208, 8, '#f0c850', LINE, 1.6);
    R(g, 432, 134, 60, 74, '#a06a3a', LINE, 2); P(g, 'M432 134 L462 108 L492 134Z', '#a23a34', LINE, 2); circ(g, 462, 160, 14, '#fff8e2', LINE, 1.6); R(g, 454, 182, 16, 20, '#3a2018', LINE, 1.5);
    R(g, 0, 296, 640, 104, '#8a5630', LINE, 2.4); R(g, 0, 286, 640, 16, '#b87c44', LINE, 2.4);
    R(g, 40, 312, 250, 74, '#cfe6ea', LINE, 2.4); R(g, 48, 320, 234, 58, '#26324a'); for (let i = 0; i < 7; i++) { R(g, 60 + i * 32, 330, 8, 38, '#7a4a30'); circ(g, 64 + i * 32, 349, 8, '#fff8e2', '#d8b858', 2.4); } P(g, 'M52 374 L90 324 H110 L72 374Z', 'rgba(255,255,255,.45)');
    P(g, 'M520 288 L540 214 L500 176', null, LINE, 8); P(g, 'M520 288 L540 214 L500 176', null, '#4f8f62', 4); P(g, 'M468 190 L494 160 L518 180 L508 206Z', '#4f8f62', LINE, 2.4); R(g, 500, 282, 46, 8, '#3f7050', LINE, 2);
    R(g, 380, 276, 70, 12, '#e6ddc4', LINE, 1.6); for (let i = 0; i < 6; i++) circ(g, 392 + i * 9, 279 + (i % 2) * 3, 3, i % 2 ? '#c9a24a' : '#8a96a4', LINE, 1);
    roomTint(g, t); glow(g, 484, 240, 130, 'rgba(150,110,40,.85)'); if (t === 'night') glow(g, 300, 0, 280, 'rgba(110,80,40,.5)');
  },
  video(g, t) {
    R(g, 0, 0, 640, 300, '#d9d4c8'); R(g, 0, 300, 640, 100, '#a9b4b8'); for (let i = 0; i < 12; i++) wire(g, 320 + (i - 6) * 60, 300, 320 + (i - 6) * 150, 400, 'day', 0); for (const y of [316, 340, 372]) R(g, 0, y, 640, 1.5, '#7f8c92');
    const col = ['#c23a34', '#2f5f9e', '#e8b030', '#3f8f62', '#7a4a90', '#e87f3a', '#222834', '#4aa3b8', '#d8d2c0', '#b0486a'], r = rng(13);
    const shelf = (x, y, w, rows) => { R(g, x - 6, y - 8, w + 12, rows * 52 + 14, '#8a6a48', LINE, 2.4); for (let k = 0; k < rows; k++) { const yy = y + k * 52; R(g, x, yy, w, 44, '#3a2c28'); for (let i = x + 2; i < x + w - 10;) { const bw = 11 + (r() * 3 | 0), c = col[r() * 10 | 0]; R(g, i, yy + 3, bw, 41, c, LINE, 1.2); R(g, i + 2, yy + 8 + (r() * 6 | 0), bw - 4, 12, r() > .4 ? '#fff' : '#f7d85a'); R(g, i + 3, yy + 32, bw - 6, 5, '#fff'); i += bw + 1; } R(g, x - 6, yy + 44, w + 12, 8, '#b08a5c', LINE, 1.6); } };
    shelf(16, 88, 176, 4); shelf(214, 88, 170, 4);
    R(g, 14, 20, 178, 48, '#c23a34', LINE, 2.4); txt(g, '신프로 1박2일', 103, 45, '#fff', 24); R(g, 214, 20, 170, 48, '#2f5f9e', LINE, 2.4); txt(g, '구프로 2박3일', 299, 45, '#fff', 24);
    const post = (x, y, a, b, s) => { R(g, x, y, 74, 102, a, LINE, 2); P(g, `M${x} ${y + 74} C${x + 20} ${y + 40} ${x + 50} ${y + 40} ${x + 74} ${y + 78} V${y + 102} H${x}Z`, b); circ(g, x + 48, y + 28, 13, '#fbe9a0'); txt(g, s, x + 37, y + 90, '#fff', 12); };
    post(410, 26, '#26386e', '#0f1734', '밤기차'); post(494, 34, '#d8683a', '#7c2430', '여름손님'); post(564, 22, '#3f8f8a', '#1c4a50', '등대');
    R(g, 404, 236, 236, 164, '#e8b030', LINE, 2.4); R(g, 394, 224, 246, 16, '#fff3d4', LINE, 2.4); R(g, 404, 330, 236, 12, '#c23a34'); txt(g, '새로나 비디오', 520, 300, '#7c2430', 24);
    R(g, 556, 142, 84, 82, '#3a3640', LINE, 2.4); R(g, 566, 152, 60, 48, '#8fd0e0', LINE, 2); P(g, 'M566 200 L586 172 L600 186 L612 168 L626 200Z', '#2f5f9e'); R(g, 566, 206, 60, 10, '#23202a'); R(g, 612, 208, 8, 5, '#e8453a');
    R(g, 410, 196, 60, 28, '#5a5666', LINE, 2); R(g, 418, 203, 34, 8, '#23202a'); R(g, 458, 204, 6, 6, '#5ae07a'); for (let i = 0; i < 4; i++) R(g, 484, 216 - i * 9, 48, 9, ['#222834', '#3a3640', '#222834', '#4a4654'][i], LINE, 1.3);
    roomTint(g, t); R(g, 180, 0, 280, 8, '#fff'); glow(g, 320, 0, 230, 'rgba(90,96,90,.7)'); if (t !== 'day') glow(g, 596, 176, 70, 'rgba(60,120,140,.7)');
  },
  record(g, t) {
    R(g, 0, 0, 640, 300, '#4a5a6e'); for (let y = 0; y < 300; y += 30) R(g, 0, y, 640, 1.5, '#38465a'); R(g, 0, 300, 640, 100, '#7a4a34'); for (let i = 0; i < 12; i++) wire(g, 320 + (i - 6) * 60, 300, 320 + (i - 6) * 150, 400, 'day', 0);
    win(g, 24, 44, 120, 160, t, () => { cloud(g, 80, 190, .6, t, 15); }); txt(g, '소리사', 84, 74, '#f2c230', 24);
    const col = ['#c23a34', '#e8b030', '#2f8f8a', '#d87fa0', '#34508e', '#e6ddc4', '#7a4a90', '#e87f3a'], r = rng(20);
    R(g, 168, 20, 300, 196, '#6b4430', LINE, 2.4); for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { const x = 180 + i * 72, y = 32 + k * 92, a = col[(i + k * 3) % 8], b = col[(i * 3 + k + 2) % 8]; circ(g, x + 40, y + 32, 30, '#17141c'); R(g, x, y, 62, 64, a, LINE, 2); [() => circ(g, x + 31, y + 34, 18, b), () => P(g, `M${x + 6} ${y + 58} L${x + 30} ${y + 14} L${x + 56} ${y + 58}Z`, b), () => { for (let q = 0; q < 5; q++) R(g, x + 6, y + 10 + q * 10, 50, 5, b); }, () => R(g, x + 12, y + 14, 38, 38, b)][(i + k) % 4](); R(g, x - 4, y + 66, 72, 8, '#a06a3a', LINE, 1.5); }
    R(g, 492, 30, 124, 178, '#8a5a38', LINE, 2.4); for (let k = 0; k < 7; k++) for (let i = 0; i < 6; i++) { R(g, 498 + i * 19, 36 + k * 24, 17, 20, col[r() * 8 | 0], LINE, 1); R(g, 500 + i * 19, 40 + k * 24, 13, 6, '#fff'); }
    R(g, 0, 250, 640, 16, '#c08a50', LINE, 2.4); R(g, 0, 266, 640, 134, '#94603a', LINE, 2.4); for (let i = 0; i < 6; i++) R(g, 14 + i * 106, 280, 94, 108, '#7c4c2c', LINE, 2);
    R(g, 30, 222, 128, 30, '#2f2a34', LINE, 2.4); g.beginPath(); g.ellipse(86, 222, 46, 11, 0, 0, 7); g.fillStyle = '#17141c'; g.fill(); g.strokeStyle = '#6a6676'; g.stroke(); g.beginPath(); g.ellipse(86, 221, 14, 4, 0, 0, 7); g.fillStyle = '#c23a34'; g.fill(); P(g, 'M146 210 L132 214 L108 222', null, '#d8d4e0', 3);
    R(g, 484, 214, 60, 38, '#e6ddc4', LINE, 2); R(g, 494, 204, 40, 12, '#e6ddc4', LINE, 2); txt(g, '신청곡', 514, 234, '#c23a34', 12); R(g, 504, 207, 20, 3, LINE);
    R(g, 566, 176, 62, 76, '#2f2a34', LINE, 2.4); circ(g, 597, 224, 20, '#4a4654', '#8a8696', 2); circ(g, 597, 192, 9, '#4a4654', '#8a8696', 2);
    roomTint(g, t); glow(g, 320, 0, 240, 'rgba(130,90,40,.6)');
  },
  school(g, t) {
    sky(g, t, 240); cloud(g, 180, 150, 1.4, t, 41); cloud(g, 560, 110, .8, t, 17);
    R(g, 0, 214, 640, 40, { day: '#3f8052', dusk: '#54365a', night: '#0f1c34', dawn: '#567880', rain: '#567064' }[t]);
    R(g, 90, 96, 440, 162, '#eadfc8', LINE, 2.4); R(g, 90, 88, 440, 12, '#b0a48c', LINE, 2); R(g, 276, 62, 72, 196, '#f6eedc', LINE, 2.4); R(g, 270, 54, 84, 12, '#b0a48c', LINE, 2); clockFace(g, 312, 88, 14, 12, 10, '#5a5666');
    for (let f = 0; f < 3; f++) for (let i = 0; i < 10; i++) { const x = 102 + i * 43; if (x > 262 && x < 344) continue; R(g, x, 112 + f * 48, 32, 28, '#7fb4c8', LINE, 1.8); R(g, x + 15, 112 + f * 48, 2, 28, '#f6eedc'); R(g, x, 142 + f * 48, 32, 4, '#c8b898'); }
    R(g, 294, 208, 36, 50, '#4a5a6e', LINE, 2); R(g, 296, 120, 32, 24, '#7fb4c8', LINE, 1.8); R(g, 296, 162, 32, 24, '#7fb4c8', LINE, 1.8);
    P(g, 'M0 254 H640 V400 H0Z', '#dcb884'); const r = rng(6); for (let i = 0; i < 260; i++) R(g, r() * 640, 258 + r() * 142, 2 + r() * 8, 2, r() > .5 ? '#c49a62' : '#ecd2a4');
    P(g, 'M60 320 C200 290 460 290 600 326 M20 366 C200 326 460 326 640 372', null, '#fff', 3);
    R(g, 408, 246, 118, 34, '#b8b0a4', LINE, 2.4); R(g, 396, 240, 142, 10, '#d8d0c0', LINE, 2); R(g, 466, 164, 5, 76, '#5a5666', LINE, 1.4); P(g, 'M452 158 L486 150 V178 L452 170Z', '#8a96a4', LINE, 2); R(g, 444, 158, 10, 12, '#5a5666', LINE, 1.5);
    R(g, 150, 80, 4, 180, '#d8d8e0', LINE, 1); P(g, 'M154 84 C170 78 186 92 200 84 V108 C186 116 170 102 154 108Z', '#fff', LINE, 1.6);
    R(g, 20, 330, 74, 8, '#4f8fb8', LINE, 2); for (const x of [26, 84]) R(g, x, 250, 5, 130, '#4f8fb8', LINE, 1.6); R(g, 20, 270, 74, 6, '#4f8fb8', LINE, 2);
    tree(g, 590, 300, 1.7, t, 51);
    tint(g, t); if (dark(t)) { R(g, 102, 160, 32, 28, '#ffd978'); R(g, 296, 210, 32, 46, '#ffe39a'); glow(g, 312, 230, 100, 'rgba(140,100,40,.6)'); }
  },
  pier(g, t) {
    sky(g, t, 214); if (t !== 'night') { cloud(g, 470, 200, 1.7, t, 61); cloud(g, 90, 160, .8, t, 62); } sea(g, t, 212, 400);
    P(g, 'M0 212 C60 176 130 170 210 212Z', { day: '#4f8f7a', dusk: '#5a3a68', night: '#0f1838', dawn: '#6a7ca0', rain: '#667a80' }[t]);
    P(g, 'M640 292 L330 226 L330 216 L640 262Z', '#c4bcae', LINE, 2.2); P(g, 'M640 330 L330 236 V226 L640 292Z', '#8c8478', LINE, 2.2);
    R(g, 322, 134, 26, 90, '#e8453a', LINE, 2.4); R(g, 322, 158, 26, 18, '#fff', LINE, 1.8); R(g, 316, 128, 38, 8, '#fff', LINE, 2); R(g, 325, 110, 20, 20, '#fbe9a0', LINE, 2); P(g, 'M320 112 L335 96 L350 112Z', '#a82e2e', LINE, 2);
    const tp = (x, y, s) => { P(g, `M${x} ${y} l${-22 * s} ${22 * s} l${8 * s} ${8 * s} l${18 * s} ${-16 * s} l${18 * s} ${16 * s} l${8 * s} ${-8 * s} l${-18 * s} ${-20 * s} l${2 * s} ${-22 * s} h${-14 * s}Z`, '#a49c92', LINE, 2); P(g, `M${x + 2 * s} ${y + 8 * s} l${20 * s} ${22 * s} l${6 * s} ${-6 * s} l${-18 * s} ${-20 * s}Z`, '#6e675f'); };
    for (let i = 0; i < 8; i++) tp(376 + i * 36, 258 + i * 11, .7 + i * .07);
    P(g, 'M0 400 V336 C160 318 420 330 640 372 V400Z', '#cfc6b6', LINE, 2.4); P(g, 'M0 400 V352 C160 334 420 346 640 386 V400Z', '#a89f90');
    for (const x of [90, 300]) { R(g, x, 312, 24, 28, '#5a5666', LINE, 2.2); R(g, x - 6, 306, 36, 9, '#74707e', LINE, 2.2); }
    P(g, 'M30 262 L46 288 H134 L156 258 L120 264 H54Z', '#f4f0e6', LINE, 2.2); P(g, 'M34 270 L46 288 H134 L147 270Z', '#2f6fa8', LINE, 1.6); R(g, 70, 238, 34, 26, '#f4f0e6', LINE, 2); R(g, 76, 244, 10, 10, '#4a5a6e'); R(g, 90, 244, 10, 10, '#4a5a6e'); R(g, 112, 212, 3, 50, LINE); P(g, 'M115 214 L138 222 L115 230Z', '#e8453a', LINE, 1.4);
    tint(g, t); if (t === 'dusk') { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .35; circ(g, 190, 200, 27, '#fff0b8'); g.restore(); glow(g, 190, 200, 160, 'rgba(150,80,30,.7)'); }
    if (dark(t)) { R(g, 326, 111, 18, 18, '#fff6c0'); glow(g, 335, 120, 80, 'rgba(190,170,90,.9)'); if (t === 'night') { g.save(); g.globalCompositeOperation = 'lighter'; P(g, 'M335 118 L0 60 V110Z', 'rgba(150,140,80,.35)'); g.restore(); const r = rng(8); for (let i = 0; i < 9; i++) { const x = r() * 280; R(g, x, 208, 4, 3, '#fff3b0'); R(g, x, 216, 3, 12, '#c8a860'); } } }
  },
  snack(g, t) {
    R(g, 0, 0, 640, 280, '#f2dfb4'); R(g, 0, 170, 640, 116, '#8fc2b4', LINE, 2); for (let x = 0; x < 640; x += 26) R(g, x, 170, 1.5, 116, '#6a9f92'); for (let y = 196; y < 286; y += 26) R(g, 0, y, 640, 1.5, '#6a9f92');
    R(g, 0, 286, 640, 114, '#b8a48c'); for (const y of [300, 326, 362]) R(g, 0, y, 640, 1.5, '#93806a');
    win(g, 448, 36, 170, 120, t, () => { cloud(g, 540, 150, .7, t, 9); });
    R(g, 24, 20, 236, 128, '#fff', LINE, 2.4); R(g, 24, 20, 236, 26, '#e8453a', LINE, 2); txt(g, '영자네 분식', 142, 34, '#fff', 24);
    [['떡볶이', '500'], ['오뎅', '100'], ['라면', '800'], ['순대', '1000'], ['쫄면', '1200'], ['김밥', '700']].forEach(([a, b], i) => { const x = 36 + (i % 2) * 114, y = 66 + (i / 2 | 0) * 28; txt(g, a, x, y, '#2d2438', 12, 'left'); txt(g, b, x + 96, y, '#c23a34', 12, 'right'); });
    R(g, 290, 30, 120, 112, '#d8efe8', LINE, 2); txt(g, '얼음 넣은', 350, 64, '#2f6fa8', 12); txt(g, '냉 콩국수', 350, 90, '#2f6fa8', 24); txt(g, '개시', 350, 118, '#c23a34', 12);
    circ(g, 350, 0, 0); R(g, 0, 236, 250, 164, '#d8d8dc', LINE, 2.4); R(g, 0, 226, 262, 14, '#f0f0f2', LINE, 2.4);
    R(g, 14, 196, 108, 34, '#b8bcc4', LINE, 2.4); R(g, 20, 198, 96, 14, '#d8402a'); const r = rng(3); for (let i = 0; i < 22; i++) R(g, 24 + r() * 80, 198 + r() * 9, 12, 4, i % 4 ? '#f7a07a' : '#f7d890', '#8a2018', 1); R(g, 136, 190, 100, 40, '#b8bcc4', LINE, 2.4); for (let i = 0; i < 7; i++) { R(g, 146 + i * 13, 164 + (i % 3) * 5, 2, 34, '#c09058'); P(g, `M${142 + i * 13} 196 q8 -8 0 -14 q10 -2 8 8Z`, '#e8c078', LINE, 1.2); }
    g.globalAlpha = .5; for (const x of [50, 90, 170, 210]) P(g, `M${x} 186 C${x - 14} 168 ${x + 14} 156 ${x} 136`, null, '#fff', 5); g.globalAlpha = 1;
    P(g, 'M330 330 H640 L640 346 H318Z', '#e87f3a', LINE, 2.4); R(g, 372, 346, 8, 54, '#8a96a4', LINE, 1.6); R(g, 590, 346, 8, 54, '#8a96a4', LINE, 1.6); g.beginPath(); g.ellipse(440, 326, 44, 9, 0, 0, 7); g.fillStyle = '#7fc48a'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 2; g.stroke(); g.beginPath(); g.ellipse(440, 322, 34, 6, 0, 0, 7); g.fillStyle = '#d8402a'; g.fill(); R(g, 540, 288, 22, 40, '#9fd4e8', LINE, 2); R(g, 580, 300, 18, 28, '#d8d8dc', LINE, 2); R(g, 344, 372, 40, 10, '#c23a34', LINE, 2); 
    roomTint(g, t); if (dark(t)) glow(g, 320, 0, 260, 'rgba(120,90,40,.6)');
  },
  hill(g, t) {
    sky(g, t, 250); if (t !== 'night') cloud(g, 130, 150, 1.1, t, 71); sea(g, t, 196, 250);
    const k = { day: '#6a9f6a', dusk: '#6a4060', night: '#101a38', dawn: '#6a8490', rain: '#64786c' }[t]; P(g, 'M0 236 C120 214 240 232 360 222 C480 212 560 226 640 214 V400 H0Z', k);
    const r = rng(33), rf = ['#c2583a', '#3f7a94', '#4f8f62', '#8a96a4', '#b88a4a'], ls = []; for (let i = 0; i < 80; i++) { const y = 234 + (i / 80) * 86, s = .5 + (i / 80) * .9, x = r() * 660 - 10; R(g, x, y, 24 * s, 14 * s, '#e6dcc4', inkOf(t), 1); P(g, `M${x - 3} ${y} L${x + 5 * s} ${y - 8 * s} H${x + 19 * s} L${x + 24 * s + 3} ${y}Z`, rf[i % 5], inkOf(t), 1); ls.push([x + 4 * s, y + 4 * s, 5 * s, 5 * s]); ls.push([x + 14 * s, y + 4 * s, 5 * s, 5 * s]); }
    R(g, 330, 236, 60, 22, '#efe3c6', inkOf(t), 1.5); P(g, 'M324 238 L340 224 H380 L396 238Z', '#3f7a94', inkOf(t), 1.5); circ(g, 360, 232, 5, '#fff8e2', inkOf(t), 1.4);
    P(g, 'M0 330 C140 300 300 316 420 330 C520 340 600 326 640 316 V400 H0Z', '#6fae4f', LINE, 2.2); P(g, 'M0 366 C160 336 340 350 640 356 V400 H0Z', '#4a8a44'); for (let i = 0; i < 90; i++) { const x = r() * 640, y = 340 + r() * 58; P(g, `M${x} ${y} l-3 -9 M${x} ${y} l3 -10`, null, i % 3 ? '#8fd05a' : '#2f6a3a', 1.6); }
    R(g, 60, 302, 130, 9, '#a06a3a', LINE, 2.2); R(g, 60, 284, 130, 9, '#a06a3a', LINE, 2.2); R(g, 70, 311, 7, 28, LINE); R(g, 172, 311, 7, 28, LINE);
    R(g, 0, 330 - 20, 0, 0); for (let x = 240; x < 640; x += 44) R(g, x, 304, 6, 34, '#e8e4da', LINE, 1.6); P(g, 'M236 312 H640 M236 326 H640', null, '#e8e4da', 4);
    tree(g, 600, 344, 1.9, t, 81);
    tint(g, t); if (dark(t)) { for (const [x, y, w, h] of ls) if (r() > .35) R(g, x, y, Math.max(2, w), Math.max(2, h), r() > .3 ? '#ffe08a' : '#ffb45a'); circ(g, 360, 232, 5, '#fffbd8'); glow(g, 320, 270, 300, 'rgba(100,70,30,.45)'); }
  },
  crossing(g, t) {
    sky(g, t, 236); if (t !== 'night') { cloud(g, 430, 214, 2, t, 91); cloud(g, 110, 130, .8, t, 92); } sea(g, t, 226, 286);
    P(g, 'M0 276 H640 V400 H0Z', '#7fae5a', LINE, 2); const r = rng(14); for (let i = 0; i < 120; i++) { const x = r() * 640, y = 284 + r() * 40; P(g, `M${x} ${y} l-3 -10 M${x} ${y} l3 -11`, null, i % 3 ? '#a8d468' : '#3f7a3f', 1.6); }
    P(g, 'M0 318 H640 V356 H0Z', '#a4988c', LINE, 2); for (let x = 4; x < 640; x += 30) P(g, `M${x} 320 h14 l-4 34 h-16Z`, '#6b4a38', LINE, 1.2); R(g, 0, 326, 640, 5, '#d8d8e0', LINE, 1.5); R(g, 0, 344, 640, 5, '#d8d8e0', LINE, 1.5);
    P(g, 'M270 276 H372 L520 400 H170Z', '#8e8a94', LINE, 2); P(g, 'M250 322 H404 L432 352 H226Z', '#b89868', LINE, 2); R(g, 236, 326, 184, 4, '#d8d8e0'); R(g, 226, 344, 206, 4, '#d8d8e0'); P(g, 'M316 360 L312 400 H330 L326 360Z', '#fff');
    pole(g, 80, 60, 330, t); pole(g, 560, 90, 320, t); for (const [a, b] of [[-30, 7], [30, 7], [-22, 26], [22, 26]]) { wire(g, 80 + a, 60 + b, 560 + a, 90 + b, t, 60); wire(g, 80 + a, 60 + b, -60, 40 + b, t, 20); wire(g, 560 + a, 90 + b, 700, 110 + b, t, 20); }
    R(g, 452, 150, 10, 206, '#e8c030', LINE, 2); for (let y = 160; y < 350; y += 30) R(g, 452, y, 10, 14, '#23202a'); g.save(); g.translate(457, 164); for (const a of [.6, -.6]) { g.save(); g.rotate(a); R(g, -40, -6, 80, 12, '#f4e04a', LINE, 2); R(g, -24, -6, 12, 12, '#23202a'); R(g, 12, -6, 12, 12, '#23202a'); g.restore(); } g.restore(); R(g, 430, 198, 54, 22, '#23202a', LINE, 2); circ(g, 443, 209, 8, '#a82e2e', '#5a5666', 2); circ(g, 471, 209, 8, '#5a2020', '#5a5666', 2);
    P(g, 'M452 262 L250 120 L254 112 L460 256Z', '#fff', LINE, 1.8); for (let i = 0; i < 5; i++) { const x = 430 - i * 42, y = 246 - i * 30; P(g, `M${x} ${y} l-18 -13 l5 -8 l18 13Z`, '#e8453a'); }
    tint(g, t); if (dark(t)) { circ(g, 443, 209, 7, '#ff6a50'); glow(g, 443, 209, 60, 'rgba(190,40,30,.8)'); }
  },
  platform(g, t) {
    sky(g, t, 250); cloud(g, 160, 190, 1.3, t, 95); R(g, 0, 214, 640, 50, { day: '#4f8f62', dusk: '#5a3a58', night: '#101c34', dawn: '#6a8490', rain: '#5b7268' }[t]);
    R(g, 0, 262, 640, 60, '#8c8074', LINE, 2); for (let x = 0; x < 640; x += 26) R(g, x, 296, 14, 12, '#5a4438'); R(g, 0, 294, 640, 4, '#d8d8e0', LINE, 1.2); R(g, 0, 308, 640, 4, '#d8d8e0', LINE, 1.2);
    if (PLACE.train) { R(g, 250, 116, 400, 170, '#e8e0cc', LINE, 2.6); R(g, 250, 210, 400, 40, '#2f7a5a', LINE, 2); R(g, 250, 250, 400, 36, '#5a5666', LINE, 2); R(g, 250, 106, 400, 14, '#8a8696', LINE, 2); for (let i = 0; i < 4; i++) { R(g, 346 + i * 78, 142, 62, 48, '#7fb4c8', LINE, 2.2); P(g, `M${352 + i * 78} 188 l20 -44 h12 l-20 44Z`, '#c8e4ec'); } R(g, 268, 136, 54, 114, '#2f7a5a', LINE, 2.4); R(g, 278, 146, 34, 44, '#7fb4c8', LINE, 2); for (let i = 0; i < 6; i++) circ(g, 290 + i * 66, 292, 13, '#3a3640', LINE, 2); }
    P(g, 'M0 322 H640 V400 H0Z', '#cfc4ae', LINE, 2.4); R(g, 0, 330, 640, 8, '#f4d04a'); for (let x = 0; x < 640; x += 54) P(g, `M${x} 340 l-16 60`, null, '#a89c86', 1.6); R(g, 0, 366, 640, 1.5, '#a89c86');
    R(g, 0, 40, 640, 14, '#3f6f84', LINE, 2.4); P(g, 'M0 40 V0 H640 V40Z', '#5a8a9c'); for (const x of [40, 236, 610]) R(g, x, 54, 12, 280, '#e6dcc4', LINE, 2.2);
    R(g, 70, 88, 150, 62, '#fff', LINE, 2.4); R(g, 70, 132, 150, 18, '#2a5a8c', LINE, 1.5); txt(g, '해 문', 145, 112, '#1c2438', 36); txt(g, '송당 ← → 서천포', 145, 142, '#fff', 12); R(g, 100, 54, 3, 34, LINE); R(g, 188, 54, 3, 34, LINE);
    clockFace(g, 430, 80, 20, PLACE.fixed ? 6 : 3, PLACE.fixed ? 40 : 40, '#5a5666'); R(g, 560, 58, 26, 20, '#8a96a4', LINE, 2); P(g, 'M556 78 L590 78 L596 92 H550Z', '#b8c0c8', LINE, 2);
    R(g, 62, 300, 110, 10, '#9a6838', LINE, 2.2); R(g, 62, 278, 110, 8, '#9a6838', LINE, 2.2); R(g, 72, 310, 7, 30, LINE); R(g, 154, 310, 7, 30, LINE);
    tint(g, t); if (t === 'dawn') glow(g, 120, 240, 220, 'rgba(120,80,40,.6)');
  },
};
const placeCache = {};
function place(name, t) {
  const inside = !['station', 'school', 'pier', 'hill', 'crossing', 'platform'].includes(name);
  const k = [name, t, PLACE.fixed, PLACE.sync, PLACE.train].join();
  if (placeCache[k]) return placeCache[k];
  const c = mk(W, H), g = c.getContext('2d'); g.lineJoin = 'round';
  PLACE[name](g, t); if (t === 'rain' && !inside) rainFx(g);
  return placeCache[k] = quantize(c, 24, 30);
}
