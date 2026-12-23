// 그림을 16색 도트로 바꾸는 부분. 부드럽게 그린 캔버스를 받아 색을 추리고 격자 디더링을 건다.
const W = 640, H = 400;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// 색을 n개로 추린다(중앙값 자르기 뒤에 평균 다듬기 몇 번). 4096색 하드웨어처럼 채널당 16단계로 맞춘다.
function pickPalette(data, n) {
  const px = [];
  for (let i = 0; i < data.length; i += 4 * 23) if (data[i + 3] > 200) px.push([data[i], data[i + 1], data[i + 2]]);
  if (!px.length) return [[0, 0, 0]];
  let boxes = [px];
  while (boxes.length < n) {
    let bi = -1, best = 0, ch = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        const s = (hi - lo) * Math.pow(b.length, 0.35);
        if (s > best) { best = s; bi = i; ch = c; }
      }
    });
    if (bi < 0) break;
    const b = boxes[bi].sort((p, q) => p[ch] - q[ch]), m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  const mean = b => [0, 1, 2].map(c => b.reduce((s, p) => s + p[c], 0) / b.length);
  let pal = boxes.map(mean);
  for (let k = 0; k < 4; k++) {
    const g = pal.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let bi = 0, bd = 1e9;
      for (let j = 0; j < pal.length; j++) {
        const q = pal[j], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        if (d < bd) { bd = d; bi = j; }
      }
      const t = g[bi]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++;
    }
    pal = pal.map((q, j) => g[j][3] ? [g[j][0] / g[j][3], g[j][1] / g[j][3], g[j][2] / g[j][3]] : q);
  }
  return pal.map(p => p.map(v => Math.round(v / 17) * 17));
}

function quantize(src, n = 16, strength = 34, pal = null) {
  const ctx = src.getContext('2d'), w = src.width, h = src.height;
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  pal = pal || pickPalette(d, n);
  const L = pal.length, cache = new Map();
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
    const o = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * strength;
    const r = d[i] + o, g = d[i + 1] + o, b = d[i + 2] + o;
    const key = ((r + 64) >> 2) * 65536 + ((g + 64) >> 2) * 256 + ((b + 64) >> 2);
    let bi = cache.get(key);
    if (bi === undefined) {
      let bd = 1e9; bi = 0;
      for (let j = 0; j < L; j++) {
        const q = pal[j], e = 2 * (r - q[0]) ** 2 + 4 * (g - q[1]) ** 2 + 3 * (b - q[2]) ** 2;
        if (e < bd) { bd = e; bi = j; }
      }
      cache.set(key, bi);
    }
    const q = pal[bi]; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return src;
}

function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, (s ^ (s >>> 13)) >>> 0) / 4294967296); }
