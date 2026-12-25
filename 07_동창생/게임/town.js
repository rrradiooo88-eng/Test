'use strict';
// 비스듬히 내려다본 동네를 점 하나하나로 그린다. 한 칸은 32×16점이고, x는 오른쪽 아래, y는 왼쪽 아래로 간다.
const MW = 46, MH = 26, TW = 16, TH = 8;
const iso = (x, y, z = 0) => [(x - y) * TW, (x + y) * TH - z];
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mul = (c, k, t = [1, 1, 1]) => 'rgb(' + hex(c).map((v, i) => Math.max(0, Math.min(255, v * k * t[i])) | 0).join() + ')';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// 건물: 이름, 자리(x,y,가로,세로), 높이, 벽 색, 지붕, 간판 색, 문이 있는 칸
const B = {
  역: ['청연역', 0, 3, 4, 4, 34, '#e9dcc0', 'tile', '#2f5d8a', [2, 7]], 점집: ['선녀보살', 5, 4, 2, 3, 24, '#d8b98a', 'giwa', '#a3262a', [6, 7]], 커피숍: ['커피숍 약속', 8, 3, 3, 4, 40, '#9a5b3c', 'flat', '#4a2c20', [9, 7]],
  만리장성: ['만리장성', 14, 3, 4, 4, 54, '#c9443a', 'giwa', '#d9a52b', [16, 7]], 은행: ['청연은행', 19, 3, 4, 4, 50, '#d5dbe0', 'flat', '#1f5fa8', [21, 7]],
  집: ['', 1, 10, 3, 3, 26, '#e6d3ae', 'red', '', [2, 13]], 은실집: ['', 5, 10, 3, 3, 26, '#d9c7b0', 'blue', '', [6, 13]], 대여점: ['책 대여점', 9, 10, 2, 3, 28, '#f0e6cf', 'flat', '#2f7d4f', [10, 13]],
  파출소: ['역전파출소', 14, 10, 3, 3, 24, '#f2f2ee', 'flat', '#1d3f7a', [15, 13]], 장내과: ['장내과', 18, 9, 4, 4, 48, '#e4e8e2', 'flat', '#2c8a72', [20, 13]],
  세탁소: ['백조세탁', 1, 14, 2, 3, 26, '#cfd9e8', 'flat', '#3767b0', [2, 17]], 닭집: ['시장 닭집', 4, 14, 3, 3, 24, '#e2c79b', 'flat', '#c4452e', [5, 17]], 시장: ['중앙시장', 8, 14, 3, 3, 26, '#d8c08c', 'flat', '#cf7a22', [9, 17]],
  전화국: ['전화국', 14, 14, 4, 3, 58, '#c8c2b4', 'flat', '#33557f', [16, 17]], 목욕탕: ['옥수탕', 19, 14, 4, 3, 38, '#dcb7a4', 'flat', '#b23b52', [21, 17]],
  학교: ['청연고등학교', 14, 19, 9, 3, 46, '#efe2bf', 'flat', '#5b6b3a', [18, 22]], 빌라1: ['', 1, 20, 3, 3, 44, '#b96f4e', 'flat', '', 0], 빌라2: ['', 5, 20, 3, 3, 36, '#c58a62', 'red', '', 0], 빌라3: ['', 9, 20, 2, 3, 44, '#a9634a', 'flat', '', 0],
  운전학원: ['강변자동차학원', 40, 3, 5, 4, 32, '#f1ead2', 'flat', '#d08a17', [42, 7]], 주유소: ['', 34, 10, 2, 2, 20, '#f4f4f4', 'flat', '#d2322d', [36, 11]], 나이트: ['나이트 황금마차', 34, 14, 4, 3, 40, '#5a3f73', 'flat', '#e2a11c', [36, 17]],
  아파트1: ['101', 41, 10, 4, 3, 110, '#efe7d6', 'apt', '#4b7fb4', [42, 13]], 아파트2: ['102', 41, 15, 4, 2, 124, '#efe7d6', 'apt', '#4b7fb4', 0], 아파트3: ['103', 41, 20, 4, 3, 110, '#efe7d6', 'apt', '#4b7fb4', 0],
};
const SPOT = { 정류장: [10, 9], 공중전화: [15, 9], 강변정류장: [40, 9], 평상: [4, 13], 학교앞: [13, 22], 시장길: [7, 17], 종점: [37, 21] };
// 땅: 0풀 1찻길 2보도 3강 4흙 5다리 6건널목 7아스팔트 마당
const G = [];
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  let g = 2; const rx = [12, 13, 24, 25, 38, 39].includes(x), ry = [7, 8, 17, 18].includes(y), river = x >= 28 && x <= 32;
  if (rx || ry) g = 1; if (river) g = y === 7 || y === 8 ? 5 : 3; else if (x === 27 || x === 33 || x === 26) g = y === 7 || y === 8 || (x !== 27 && (y === 17 || y === 18)) ? 1 : 0;
  if (y < 3 && !rx) g = river ? 3 : 0; if (y >= 23 && x < 12) g = 0; if (y >= 22 && x >= 14 && x <= 23) g = 4;
  if (x >= 34 && x <= 37 && y >= 1 && y <= 5) g = 7; if (x >= 34 && x <= 37 && y >= 9 && y <= 12) g = 7; if (x >= 34 && x <= 37 && y >= 19 && y <= 23) g = 7;
  if (g === 1 && ((rx && (y === 9 || y === 16)) || (ry && (x === 11 || x === 37)))) g = 6;
  G.push(g);
}
const at = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH ? 3 : G[y * MW + x], block = new Uint8Array(MW * MH);
for (const b of Object.values(B)) for (let y = b[2]; y < b[2] + b[4]; y++) for (let x = b[1]; x < b[1] + b[3]; x++) block[y * MW + x] = 1;
const PROPS = []; // [종류, x, y]
const prop = (k, x, y, solid = 1) => { PROPS.push([k, x, y]); if (solid) block[y * MW + x] = 1; };
for (const [x, y] of [[0, 9], [3, 9], [7, 9], [18, 7.4], [0, 1], [3, 1], [6, 1], [9, 2], [15, 1], [18, 2], [21, 1], [27, 3], [27, 11], [27, 14], [27, 22], [33, 12], [33, 15], [33, 21], [33, 3], [3, 24], [7, 24], [10, 24], [22, 9], [23, 12], [36, 25], [40, 24], [45, 8], [34, 24], [26, 20], [26, 12], [45, 13], [40, 2], [43, 1]]) prop('나무', x | 0, y | 0);
for (const [x, y] of [[4, 9], [11, 13], [17, 9], [23, 9], [0, 16], [18, 13], [33, 9], [40, 13], [3, 19], [26, 9]]) prop('전봇대', x, y, block[y * MW + x] ? 1 : 1);
prop('정류장', 10, 9, 0); prop('정류장', 40, 9, 0); prop('전화', 15, 9); prop('평상', 4, 12); prop('버스', 35, 21); block[21 * MW + 36] = 1; prop('버스', 35, 3); block[3 * MW + 36] = 1; prop('주유기', 36, 10); prop('주유기', 36, 12); prop('천막', 7, 16, 0); prop('천막', 11, 16, 0); prop('골대', 15, 24); prop('골대', 22, 24); prop('콘', 34, 5); prop('콘', 37, 2); prop('화분', 14, 13); prop('화분', 8, 13, 0); prop('장독', 8, 12);
const free = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && at(x, y) !== 3 && !block[y * MW + x];

// 길 찾기. 한 칸에 1분, 비스듬히 가면 1.4분이다
function way(x0, y0, x1, y1) {
  const D = new Float32Array(MW * MH).fill(1e9), P = new Int32Array(MW * MH).fill(-1), q = [[0, y0 * MW + x0]]; D[y0 * MW + x0] = 0; let best = y0 * MW + x0, bd = 1e9;
  while (q.length) {
    let k = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[k][0]) k = i; const [d, i] = q.splice(k, 1)[0]; if (d > D[i]) continue; const x = i % MW, y = i / MW | 0, h = Math.hypot(x - x1, y - y1); if (h < bd) { bd = h; best = i; } if (h === 0) break;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + a, Y = y + b; if (!free(X, Y) || (a && b && !(free(x + a, y) && free(x, y + b)))) continue; const n = d + (a && b ? 1.4 : 1), j = Y * MW + X; if (n < D[j]) { D[j] = n; P[j] = i; q.push([n, j]); } }
  }
  const out = []; for (let i = best; i >= 0 && P[i] >= 0; i = P[i]) out.unshift([i % MW, i / MW | 0]); return out;
}

// ── 그리기
function poly(c, pts, col) { // 가장자리가 번지지 않게 점으로 채운다. col은 색이거나 (x,y)→색
  const ys = pts.map(p => p[1]), y0 = Math.ceil(Math.min(...ys) - .5), y1 = Math.floor(Math.max(...ys) - .5);
  for (let y = y0; y <= y1; y++) {
    const xs = []; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], v = y + .5; if ((ay <= v) !== (by <= v)) xs.push(ax + (v - ay) / (by - ay) * (bx - ax)); } xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (typeof col === 'string') { c.fillStyle = col; c.fillRect(a, y, b - a, 1); } else for (let x = a; x < b; x++) { c.fillStyle = col(x, y); c.fillRect(x, y, 1, 1); } }
  }
}
const OX = MH * TW + 8, OY = 140;
function drawGround() {
  const c = canvas((MW + MH) * TW + 16, (MW + MH) * TH + OY + 20), g = c.getContext('2d'), base = { 0: ['#7fae55', '#6f9d4a'], 1: ['#8b8c94', '#82838c'], 2: ['#d3c3a0', '#c8b692'], 3: ['#4f8fc0', '#468450'], 4: ['#d9b98a', '#cfae7e'], 5: ['#b9b4a8', '#afa99c'], 6: ['#8b8c94', '#82838c'], 7: ['#9d9ea3', '#94959b'] };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const t = at(x, y), [px, py] = iso(x, y), X = px + OX, Y = py + OY, [a, b] = base[t];
    poly(g, [[X, Y], [X + TW, Y + TH], [X, Y + 2 * TH], [X - TW, Y + TH]], (i, j) => {
      const r = rnd(i, j), u = (i - X) / TW, v = (j - Y) / TH, ex = (u + v) / 2, ey = (v - u) / 2; // 칸 안에서의 자리
      if (t === 3) return r > .985 ? '#bfe3f2' : (j + (i >> 3)) % 7 === 0 && r > .45 ? '#6fabd4' : r > .5 ? '#4f8fc0' : '#4a88ba';
      if (t === 6 && (x === 12 || x === 13 || x === 24 || x === 25 || x === 38 || x === 39 ? (ex * 4 | 0) % 2 : (ey * 4 | 0) % 2)) return '#eeeae0';
      if (t === 1) { const v2 = [7, 17].includes(y) && ![12, 13, 24, 25, 38, 39].includes(x), h2 = [12, 24, 38].includes(x) && ![7, 8, 17, 18].includes(y); if (v2 && ey > .93 && ex > .2 && ex < .7) return '#f0d264'; if (h2 && ex > .93 && ey > .2 && ey < .7) return '#f0d264'; }
      if (t === 2) { if (ex < .05 || ey < .05) return '#b9a783'; if (Math.abs(ex - .5) < .03 || Math.abs(ey - .5) < .03) return '#c3b18d'; }
      if (t === 5 && (ey < .12 && y === 7 || ey > .88 && y === 8)) return '#efe9da'; if (t === 7 && (ex < .05) && y % 2) return '#e8e4d8';
      if (t === 0 && r > .93) return r > .985 ? '#f4e38a' : '#94c266'; return r > .5 ? a : b;
    });
  }
  // 다리 난간과 강둑
  for (let x = 28; x <= 32; x++) for (const y of [7, 9]) { const [a, b] = iso(x, y), [d, e] = iso(x + 1, y); poly(g, [[a + OX, b + OY - 9], [d + OX, e + OY - 9], [d + OX, e + OY], [a + OX, b + OY]], (i, j) => (i % 6 < 2 || j < b + OY - 6 + (i - a - OX) / 2) ? '#d9d2c2' : '#a69f8f'); }
  return c;
}
function drawBuilding(k, night) {
  const [name, x, y, w, d, h, wall, roof, sign, door] = B[k], tint = night ? [.5, .55, .85] : [1, 1, 1], ww = (w + d) * TW + 24, hh = (w + d) * TH + h + 60, c = canvas(ww, hh), g = c.getContext('2d'), ox = d * TW + 12, oy = h + 44, q = (X, Y, z) => { const [a, b] = iso(X, Y, z); return [a + ox, b + oy]; };
  const col = (c0, s = 1) => mul(c0, s, tint), dark = col('#2b2433'), shop = !!sign && roof !== 'apt', fl = roof === 'apt' ? 14 : 22, floors = Math.max(1, Math.round(h / fl));
  const face = (len, right) => (px, py) => { // 벽의 무늬. u는 벽을 따라간 거리, v는 바닥에서의 높이
    const A = right ? q(w, 0, 0) : q(0, d, 0), u = right ? A[0] - px + 0 : px - A[0], v = (right ? A[1] + (A[0] - px) / 2 : A[1] + (px - A[0]) / 2) - py, L = len * TW, s = right ? .74 : 1, r = rnd(px, py);
    if (u < 1 || u > L - 2) return col(wall, s * .7); if (v < 2) return col('#6b6258', s); const f = v / (h / floors) | 0, vf = v % (h / floors), H = h / floors;
    const dx = door && !right ? (door[0] - x + .5) * TW : -99, ry = door && right ? 1 : 0;
    if (Math.abs(u - dx) < 5 && v < 16) return Math.abs(u - dx) > 3.6 || v > 14.5 ? dark : night && shop ? '#ffd98a' : col(shop ? '#7fb0c8' : '#6d4a34', v % 7 < 1 ? .8 : 1);
    if (shop && f === 0) { if (v > H - 5 - 8 && v < H - 1 && !right) return ''; if (u % 24 > 3 && u % 24 < 21 && v > 4 && v < 13) return night ? (r > .5 ? '#ffe6a6' : '#ffdb8c') : col((u + v) % 13 < 3 ? '#cfe6ee' : '#86b4c8', s); }
    if (roof === 'apt') { const m = u % 16; if (vf > 4 && vf < 11 && m > 2 && m < 14) return night && rnd(u / 16 | 0, f * 7 + (right ? 3 : 0)) > .45 ? '#ffe2a0' : col(m === 8 ? '#e8e2d2' : '#7ea3b8', s); if (vf < 1.2) return col(wall, s * .82); if (Math.abs(u - L / 2) < 3) return col('#7fa7cf', s); return col(wall, s * (r > .9 ? .97 : 1)); }
    if (f > 0 || !shop) { const m = u % 20; if (vf > 7 && vf < 17 && m > 5 && m < 16 && !(Math.abs(u - dx) < 9 && f === 0)) return m < 6.5 || m > 14.5 || vf < 8 || vf > 16 ? col('#efe7d8', s * .95) : night && rnd(u / 20 | 0, f + k.length + (right ? 5 : 0)) > .35 ? '#ffe2a0' : col(Math.abs(m - 10.5) < .8 ? '#efe7d8' : (u + v) % 11 < 2 ? '#c4dde6' : '#6f95a8', s); }
    if (/6f4e|8a62|634a|5b3c|443a/.test(wall)) { if (v % 4 < 1 || (u + (v / 4 | 0) % 2 * 4) % 8 < 1) return col(wall, s * .88); } return col(wall, s * (r > .92 ? .95 : 1));
  };
  const paint = (pts, f) => poly(g, pts, (a, b) => f(a, b) || col(sign || wall, .95));
  poly(g, [q(0, d, 0), q(w, d, 0), q(w, 0, 0), [q(w, 0, 0)[0] + 9, q(w, 0, 0)[1] + 5], [q(w, d, 0)[0] + 9, q(w, d, 0)[1] + 5]], (a, b) => (a + b) % 2 ? 'rgba(30,25,45,.45)' : 'rgba(30,25,45,.25)');
  paint([q(0, d, h), q(w, d, h), q(w, d, 0), q(0, d, 0)], face(w, false)); paint([q(w, d, h), q(w, 0, h), q(w, 0, 0), q(w, d, 0)], face(d, true));
  if (roof === 'flat' || roof === 'apt') {
    const top = roof === 'apt' ? '#b9b2a4' : /집|빌라/.test(k) || rnd(x, y) > .35 ? '#5f9a76' : '#a9a396';
    poly(g, [q(0, 0, h + 4), q(w, 0, h + 4), q(w, d, h + 4), q(0, d, h + 4)], col('#e6dfd0', .95)); poly(g, [q(0, d, h + 4), q(w, d, h + 4), q(w, d, h), q(0, d, h)], col(wall, .86)); poly(g, [q(w, d, h + 4), q(w, 0, h + 4), q(w, 0, h), q(w, d, h)], col(wall, .64));
    poly(g, [q(.2, .2, h + 3), q(w - .2, .2, h + 3), q(w - .2, d - .2, h + 3), q(.2, d - .2, h + 3)], (a, b) => col(top, rnd(a, b) > .8 ? .94 : 1));
    if (w * d > 6) { const [a, b] = q(w * .35, d * .4, h + 3); g.fillStyle = col('#2f6fb0'); g.fillRect(a - 6, b - 11, 12, 11); g.fillStyle = col('#4c8fd0'); g.fillRect(a - 6, b - 12, 12, 3); g.fillStyle = col('#1f4f85'); g.fillRect(a + 3, b - 9, 3, 9); }
  } else {
    const R = { tile: ['#a4573d', 14], red: ['#b5523c', 15], blue: ['#4c79a6', 15], giwa: ['#4b5563', 17] }[roof], e = .22, z = h + R[1], st = (s, n) => (a, b) => col(R[0], s * ((a + b * 2) % 6 < 1.5 ? .82 : b % n < 1 ? .9 : 1));
    poly(g, [q(-e, d / 2, z), q(w + e, d / 2, z), q(w + e, -e, h), q(-e, -e, h)], st(.7, 5)); poly(g, [q(w, d, h), q(w, d / 2, z), q(w, 0, h)], col(wall, .7)); poly(g, [q(-e, d + e, h - 1), q(w + e, d + e, h - 1), q(w + e, d / 2, z), q(-e, d / 2, z)], st(1, 4));
    poly(g, [q(-e, d / 2, z + 2), q(w + e, d / 2, z + 2), q(w + e, d / 2, z - 1), q(-e, d / 2, z - 1)], col(R[0], .6)); poly(g, [q(-e, d + e, h - 1), q(w + e, d + e, h - 1), q(w + e, d + e, h - 3), q(-e, d + e, h - 3)], col(R[0], .55));
  }
  // 간판 글씨는 벽을 따라 비스듬히 쓴다
  if (name && sign) { const [a, b] = q(0, d, 0); g.save(); if (roof === 'apt') { g.setTransform(1, .5, 0, 1, a, b - h + 24); g.fillStyle = col('#4b6f94'); } else { const H = h / floors; g.setTransform(1, .5, 0, 1, a, b - H + 9); g.fillStyle = night ? '#fff3c4' : '#fffbe8'; } g.font = '10px G'; g.textAlign = 'center'; g.fillText(name, w * TW / 2, 0, w * TW - 4); g.restore(); }
  if (k === '나이트') for (let i = 0; i < 8; i++) { const [a, b] = q(i * w / 7, d, h + 6); g.fillStyle = ['#ff5d8f', '#ffd54a', '#5de0ff'][i % 3]; g.fillRect(a - 1, b, 3, 3); }
  if (k === '목욕탕') { const [a, b] = q(w - .7, .6, h + 4); g.fillStyle = col('#b0644a'); g.fillRect(a - 4, b - 30, 9, 30); g.fillStyle = col('#8d4c38'); g.fillRect(a + 2, b - 30, 3, 30); }
  return { c, ox, oy };
}
const drawn = {};
function sprite(k, night) { return drawn[k + night] ??= drawBuilding(k, night); }
const PC = {};
function propSprite(k, night) {
  return PC[k + night] ??= (() => {
    const c = canvas(110, 90), g = c.getContext('2d'), t = night ? [.5, .55, .85] : [1, 1, 1], f = (col, x, y, w, h) => { g.fillStyle = mul(col, 1, t); g.fillRect(x + 55, y + 74, w, h); }, sh = (a, b) => { for (let y = -b; y < b; y++) { const w = Math.sqrt(1 - (y / b) ** 2) * a; for (let x = -w | 0; x < w; x++) if ((x + y) & 1) { g.fillStyle = 'rgba(30,25,45,.45)'; g.fillRect(x + 55, y + 74, 1, 1); } } };
    const box = (x, y, w, d, h, a) => { const p = (X, Y, Z) => { const [m, n] = iso(X, Y, Z); return [m + 55, n + 74]; }; poly(g, [p(x, y + d, h), p(x + w, y + d, h), p(x + w, y + d, 0), p(x, y + d, 0)], mul(a[0], 1, t)); poly(g, [p(x + w, y + d, h), p(x + w, y, h), p(x + w, y, 0), p(x + w, y + d, 0)], mul(a[1], 1, t)); poly(g, [p(x, y, h), p(x + w, y, h), p(x + w, y + d, h), p(x, y + d, h)], mul(a[2], 1, t)); };
    if (k === '나무') { sh(12, 5); f('#7a5637', -2, -16, 5, 16); f('#5d4029', 1, -16, 2, 16); for (let y = -44; y < -10; y++) for (let x = -17; x < 18; x++) { const r = Math.hypot(x / 16, (y + 27) / 16) + (rnd(x >> 1, y >> 1) - .5) * .28; if (r < .98) f(r > .86 ? '#33612f' : x + y * .8 < -30 + rnd(x, y) * 12 ? '#8fc25a' : x > 6 || y > -18 ? '#427a38' : '#63a045', x, y, 1, 1); } }
    if (k === '전봇대') { sh(5, 3); f('#8d8a86', -1, -62, 3, 62); f('#6d6a66', 1, -62, 1, 62); f('#7a6a58', -9, -57, 19, 2); f('#7a6a58', -7, -51, 15, 2); f('#5d6470', 3, -46, 6, 9); }
    if (k === '정류장') { sh(6, 3); f('#9aa3ad', -1, -36, 2, 36); for (let y = -7; y < 8; y++) for (let x = -7; x < 8; x++) if (x * x + y * y < 52) f(x * x + y * y > 34 ? '#ffffff' : '#2f7dc0', x, y - 38, 1, 1); f('#ffffff', -4, -41, 8, 2); f('#ffffff', -4, -37, 8, 3); }
    if (k === '전화') { box(-.35, -.35, .7, .7, 30, ['#9fc6d6', '#7ba6ba', '#d9483b']); f('#d9483b', -11, -33, 22, 3); f('#3d3a44', -3, -17, 5, 7); }
    if (k === '평상') { box(-.5, -.45, 1, .9, 6, ['#a9793f', '#8a5f2f', '#d3a45c']); f('#5a9e4e', -4, -9, 8, 4); f('#d94f45', -3, -8, 6, 2); }
    if (k === '버스') { box(-.4, -.45, 2.3, .95, 25, ['#efe7c8', '#cfc6a6', '#f6f1dc']); const w = (u, v, a, b, col) => { for (let i = 0; i < a; i++) { const [m, n] = iso(-.4 + (u + i) / 16, .5, 0); f(col, m | 0, (n - v - b) | 0, 1, b); } }; w(0, 6, 37, 5, '#3f8f58'); w(3, 13, 8, 8, '#7fa9bd'); w(13, 13, 8, 8, '#7fa9bd'); w(23, 13, 8, 8, '#7fa9bd'); w(5, 0, 6, 6, '#2c2a33'); w(26, 0, 6, 6, '#2c2a33'); }
    if (k === '주유기') { box(-.3, -.25, .6, .5, 20, ['#f3f3f3', '#cfcfd2', '#d2322d']); f('#d2322d', -8, -20, 9, 4); f('#33414f', -7, -14, 6, 4); }
    if (k === '천막') { sh(14, 6); f('#8d6a45', -13, -20, 2, 20); f('#8d6a45', 12, -20, 2, 20); for (let x = -17; x < 18; x++) f((x + 17 >> 2) % 2 ? '#e8e0cc' : '#d2543c', x, -28 + Math.abs(x) / 5, 1, 9); f('#c98f4d', -12, -9, 24, 6); f('#6fb04c', -10, -13, 7, 5); f('#d94f45', -2, -13, 6, 5); f('#f0c04a', 5, -13, 6, 5); }
    if (k === '골대') { f('#ffffff', -12, -24, 2, 22); f('#ffffff', 12, -24, 2, 22); f('#ffffff', -12, -24, 26, 2); for (let x = -10; x < 12; x += 4) f('#d8d8d8', x, -22, 1, 18); }
    if (k === '콘') { sh(5, 3); f('#e8662c', -1, -11, 3, 4); f('#ffffff', -2, -7, 5, 2); f('#e8662c', -3, -5, 7, 5); }
    if (k === '화분') { sh(6, 3); f('#b3643f', -5, -7, 11, 7); f('#4f9444', -6, -14, 13, 8); f('#e4574f', -4, -15, 3, 3); f('#f2c94c', 2, -13, 3, 3); }
    if (k === '장독') { sh(9, 4); f('#6d3f2b', -8, -11, 8, 11); f('#86523a', -7, -10, 3, 8); f('#5c3323', 1, -9, 8, 9); f('#8d5a40', 2, -8, 2, 6); f('#3f241a', -8, -13, 8, 2); f('#3f241a', 1, -11, 8, 2); }
    return c;
  })();
}
// 작은 사람. 머리, 옷, 모자 색과 머리 모양을 받는다
const FOLK = {
  gt: { hair: '#2b2430', top: '#f2c33c', bot: '#4a6fa5', cut: 'short' }, yj: { hair: '#b98852', top: '#cdb8e8', bot: '#cdb8e8', cut: 'long', skirt: 1 }, ja: { hair: '#23202a', top: '#f4f4f4', bot: '#c93a34', cut: 'short', hat: '#d8322c' }, sr: { hair: '#4a3328', top: '#6f9a4e', bot: '#4a5568', cut: 'braid', glass: 1 },
  es: { hair: '#6b4530', top: '#8fc3e6', bot: '#f0ead8', cut: 'mid', skirt: 1 }, ym: { hair: '#b0522f', top: '#e9e9e9', bot: '#2f2c36', cut: 'mid', check: 1 }, kh: { hair: '#1f1c26', top: '#f6edd6', bot: '#2c3a63', cut: 'tail', skirt: 1, glass: 1 }, sj: { hair: '#6d6257', top: '#ffffff', bot: '#ffffff', cut: 'bun', skirt: 1 },
  hr: { hair: '#17151d', top: '#2f9c8c', bot: '#3b3a46', cut: 'mid' }, eh: { hair: '#7a2444', top: '#d8c6b0', bot: '#6b6f7a', cut: 'long' }, ms: { hair: '#a56a36', top: '#f0a7bd', bot: '#6b7280', cut: 'bun', skirt: 1 }, mr: { hair: '#4b3126', top: '#b9a878', bot: '#5b5a44', cut: 'tail' }, ns: { hair: '#1c1a22', top: '#9cc4e4', bot: '#26345c', cut: 'bun', hat: '#26345c' },
  wm: { hair: '#2c2026', top: '#d23a34', bot: '#f4f4f4', cut: 'braid', hat: '#f4f4f4', bike: 1 }, bk: { hair: '#1b1820', top: '#f0c63e', bot: '#a8283a', cut: 'bun', skirt: 1 }, bc: { hair: '#5a4130', top: '#4d8f6a', bot: '#3d3a46', cut: 'short' }, man: { hair: '#55504c', top: '#e8e2d2', bot: '#5a5348', cut: 'short' }, mom: { hair: '#3a2f33', top: '#c77a8e', bot: '#6f5a7a', cut: 'perm' }, gran: { hair: '#c9c4bd', top: '#8d7fb0', bot: '#5b5170', cut: 'perm' }, kid: { hair: '#2b2430', top: '#7ec8e0', bot: '#c98f4d', cut: 'short', small: 1 },
};
const FC = {};
function folk(id, step, left, night) {
  return FC[[id, step, left, night]] ??= (() => {
    const F = FOLK[id], c = canvas(40, 44), g = c.getContext('2d'), t = night ? [.62, .66, .92] : [1, 1, 1]; if (left) { g.translate(40, 0); g.scale(-1, 1); } const f = (col, x, y, w, h, s = 1) => { g.fillStyle = mul(col, s, t); g.fillRect(x, y, w, h); }, up = step % 2, o = '#2b2433', sk = '#f3c9a2', by = F.small ? 4 : 0;
    for (let x = 12; x < 29; x++) for (let y = 38; y < 42; y++) if ((x + y) & 1 && Math.hypot((x - 20) / 8, (y - 40) / 2.4) < 1) { g.fillStyle = 'rgba(30,25,45,.5)'; g.fillRect(x, y, 1, 1); }
    if (F.bike) { f(o, 6, 32, 28, 6); f('#d8322c', 7, 28, 26, 6); f('#a8231f', 7, 32, 26, 2); f(o, 6, 34, 8, 7); f(o, 27, 34, 8, 7); f('#8f939a', 8, 36, 4, 3); f('#8f939a', 29, 36, 4, 3); f('#c9ced6', 3, 18, 10, 11); f('#9aa0aa', 3, 26, 10, 3); f('#d8322c', 30, 22, 4, 8); }
    const L = step === 1 ? 2 : step === 3 ? -2 : 0;
    if (!F.bike) { if (F.skirt) { f(o, 14, 27 + by, 13, 8); f(F.bot, 15, 27 + by, 11, 7); f(sk, 16 + L / 2, 34 + by, 3, 4 - by); f(sk, 22 - L / 2, 34 + by, 3, 4 - by); } else { f(o, 14, 27 + by, 13, 3); f(F.bot, 15 + (L > 0 ? 1 : 0), 27 + by, 5, 11 - by); f(F.bot, 21 - (L < 0 ? 1 : 0), 27 + by, 5, 11 - by, .85); } f(o, 15 + L, 38, 5, 2); f(o, 21 - L, 38, 5, 2); }
    f(o, 13, 18 + by, 15, 11); f(F.top, 14, 19 + by, 13, 9); f(F.top, 23, 19 + by, 4, 9, .84); if (F.check) for (let i = 0; i < 9; i++) f('#3a3742', 14 + i * 3 % 13, 19 + i, 2, 1); f(F.top, 11, 20 + by + up, 3, 5, .9); f(sk, 11, 25 + by + up, 3, 3); f(F.top, 27, 20 + by - up + 1, 3, 5, .75); f(sk, 27, 25 + by - up + 1, 3, 3);
    const y = 3 + by; f(o, 12, y, 17, 17); f(sk, 13, y + 4, 15, 12); f('#e6b48c', 13, y + 14, 15, 2); f(F.hair, 13, y + 1, 15, 6); f(F.hair, 13, y + 5, 3, 7); f(F.hair, 25, y + 5, 3, 5, .85); f(F.hair, 15, y + 2, 6, 2, 1.35);
    f(o, 19, y + 8, 2, 4); f(o, 24, y + 8, 2, 4); f('#ffffff', 19, y + 8, 1, 1); f('#ffffff', 24, y + 8, 1, 1); f('#ee9f93', 16, y + 12, 2, 1); f('#ee9f93', 26, y + 12, 1, 1); if (F.glass) { f('#5b4a4a', 18, y + 7, 4, 1); f('#5b4a4a', 23, y + 7, 4, 1); f('#5b4a4a', 18, y + 12, 9, 1); }
    if (F.cut === 'long') { f(F.hair, 11, y + 4, 4, 18); f(F.hair, 26, y + 4, 3, 16, .85); } if (F.cut === 'mid') { f(F.hair, 11, y + 4, 4, 11); f(F.hair, 26, y + 4, 3, 10, .85); } if (F.cut === 'braid') { f(F.hair, 10, y + 10, 4, 13); f(o, 10, y + 21, 4, 1); } if (F.cut === 'tail') { f(F.hair, 8, y + 6, 5, 12); f(o, 9, y + 5, 4, 2); } if (F.cut === 'bun') { f(F.hair, 9, y + 3, 5, 6); } if (F.cut === 'perm') { f(F.hair, 11, y, 19, 6); f(F.hair, 10, y + 3, 5, 9); f(F.hair, 26, y + 3, 4, 8); }
    if (F.hat) { f(o, 12, y - 2, 17, 7); f(F.hat, 13, y - 1, 15, 5); f(F.hat, 24, y + 3, 8, 2, .85); f(F.hat, 15, y, 5, 1, 1.3); } return c;
  })();
}
