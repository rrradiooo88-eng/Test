// 공용 수학·질감 도구
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const sseg = (t, a, b) => sm(seg(t, a, b));
export const eo = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const ei = (t) => Math.pow(clamp(t), 3);
export const mixA = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const pulse = (t, t0, w) => Math.exp(-Math.pow((t - t0) / w, 2));
// 지나간 타격의 여운: t0에서 1, 그 뒤 감쇠
export const hit = (t, t0, decay = 0.25) => (t < t0 ? 0 : Math.exp(-(t - t0) / decay));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, o = 4, s = 0) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) { v += a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2; }
  return v;
}
// 1차원 부드러운 흔들림 (카메라 손떨림 등)
export function wob(t, s = 0) { return vnoise(t, s * 7.31, s) * 2 - 1; }

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h, c);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}

// 높이값 배열(반복 타일)에서 노멀맵을 만든다
export function normalFromHeight(H, w, h, strength = 2, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); const img = g.createImageData(w, h); const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[y * w + ((x - 1 + w) % w)], r = H[y * w + ((x + 1) % w)];
    const u = H[((y - 1 + h) % h) * w + x], dn = H[((y + 1) % h) * w + x];
    let nx = (l - r) * strength, ny = (dn - u) * strength, nz = 1;
    const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
export function grayFromHeight(H, w, h, lo = 0, hi = 1, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); const img = g.createImageData(w, h); const d = img.data;
  for (let i = 0; i < w * h; i++) { const v = clamp(lerp(lo, hi, H[i])) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

// 구겨진 금박(단열 포일) 높이장: 조각난 평면들이 맞물린 모양
export function crumpleHeight(n, cells, seed) {
  const H = new Float32Array(n * n);
  const layer = (cn, amp, sd) => {
    const px = [], py = [], gx = [], gy = [], off = [];
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
      px.push((i + hash2(i, j, sd)) / cn); py.push((j + hash2(i, j, sd + 1)) / cn);
      gx.push(hash2(i, j, sd + 2) * 2 - 1); gy.push(hash2(i, j, sd + 3) * 2 - 1); off.push(hash2(i, j, sd + 4));
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n, ci = Math.floor(u * cn), cj = Math.floor(v * cn);
      let best = 9, bi = 0, bdx = 0, bdy = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = (ci + di + cn) % cn, jj = (cj + dj + cn) % cn, k = jj * cn + ii;
        let dx = u - px[k], dy = v - py[k];
        dx -= Math.round(dx); dy -= Math.round(dy);
        const dd = dx * dx + dy * dy;
        if (dd < best) { best = dd; bi = k; bdx = dx; bdy = dy; }
      }
      H[y * n + x] += amp * ((bdx * gx[bi] + bdy * gy[bi]) * cn);
    }
  };
  layer(cells, 0.55, seed); layer(cells * 2, 0.22, seed + 50);
  // 이어 붙여도 끊기지 않는 잔주름
  const tn = (x, y, per, sd) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (i, j) => hash2(((i % per) + per) % per, ((j % per) + per) % per, sd);
    return lerp(lerp(w(xi, yi), w(xi + 1, yi), u), lerp(w(xi, yi + 1), w(xi + 1, yi + 1), u), v);
  };
  let f = cells, amp = 0.5;
  for (let o = 0; o < 4; o++) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = tn((x / n) * f, (y / n) * f, f, seed + 200 + o * 13), rdg = 1 - Math.abs(2 * v - 1);
      H[y * n + x] += amp * rdg * rdg;
    }
    f *= 2; amp *= 0.5;
  }
  // 조각 경계의 계단 자국을 없애는 가벼운 흐림
  const T = new Float32Array(n * n);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a2 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a2 += H[((y + dy + n) % n) * n + ((x + dx + n) % n)]; T[y * n + x] = a2 / 9; }
    H.set(T);
  }
  return H;
}

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function mesh(geo, mat, pos, rot, parent) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (parent) parent.add(m);
  return m;
}
export function grp(parent, pos, rot) {
  const g = new THREE.Group();
  if (pos) g.position.set(pos[0], pos[1], pos[2]);
  if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
  if (parent) parent.add(g);
  return g;
}
export function shadow(o, cast = true, recv = true) {
  o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } });
  return o;
}
// 둥근 모서리 상자
export function rbox(w, h, d, r = 0.02, s = 3) {
  const sh = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r);
  sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r);
  sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: s, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return g;
}
