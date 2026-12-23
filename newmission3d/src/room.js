// 꿀벌1호 실내: 누빔 천 벽의 좁은 방과 소품
// 방 좌표(위성 좌표와 같음): x ±1.05, y ±1.05, z -2.3(창) ~ +2.3(해치)
import * as THREE from 'three';
import { rng, canvasTex, normalFromHeight, mesh, grp, V3, rbox, hash2, clamp, lerp, fbm } from './util.js';
import { tube } from './sat.js';

export const WIN = [0, 0.05, -2.3];
export const GRILLE = [0.1, -1.05, -0.9];

function quiltMaps() {
  const n = 512, H = new Float32Array(n * n), cells = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * cells, v = (y / n) * cells;
    const a = (u + v), b = (u - v);
    const fa = Math.abs(Math.sin(Math.PI * a)), fb = Math.abs(Math.sin(Math.PI * b));
    let h = Math.pow(fa * fb, 0.5);
    // 박음질 골
    const st = Math.min(fa, fb); h *= 0.55 + 0.45 * Math.min(1, st * 5);
    h += (hash2(x, y, 5) - 0.5) * 0.035 + Math.sin(x * 1.9) * 0.008 + Math.sin(y * 1.9) * 0.008;
    H[y * n + x] = h;
  }
  const nm = normalFromHeight(H, n, n, 3.2);
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 214 + H[i] * 8 + fbm((i % n) / 90, ((i / n) | 0) / 90, 3, 2) * 14 + (hash2(i % n, (i / n) | 0, 9) - 0.5) * 6; img.data[i * 4] = v; img.data[i * 4 + 1] = v - 1; img.data[i * 4 + 2] = v - 5; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const col = new THREE.CanvasTexture(c); col.colorSpace = THREE.SRGBColorSpace; col.wrapS = col.wrapT = THREE.RepeatWrapping; col.anisotropy = 8;
  return { nm, col };
}

export function label(text, w, h, o = {}) {
  const px = o.px || 512; const cw = px, ch = Math.max(16, Math.round((px * h) / w));
  const t = canvasTex(cw, ch, (g) => {
    g.fillStyle = o.bg || '#e9e7df'; g.fillRect(0, 0, cw, ch);
    if (o.border !== false) { g.strokeStyle = o.fg || '#222'; g.lineWidth = Math.max(2, ch * 0.04); g.strokeRect(ch * 0.06, ch * 0.06, cw - ch * 0.12, ch - ch * 0.12); }
    g.fillStyle = o.fg || '#1b1b1b'; const lines = text.split('\n'); const fs = (ch * (o.size || 0.55)) / Math.max(1, lines.length * 0.85);
    g.font = `${o.bold === false ? '' : 'bold '}${fs}px Pretendard, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((ln, i) => g.fillText(ln, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * fs * 1.12));
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
}

export function buildRoom(M, renderer) {
  const room = new THREE.Group(); room.name = 'room';
  const IM = []; // 실내 재질(실내 조명 밝기에 따라 주변광을 같이 조절)
  const im = (m) => { IM.push(m); return m; };
  const q = quiltMaps();
  const quilt = (rx, ry) => { const nm = q.nm.clone(); nm.repeat.set(rx, ry); nm.needsUpdate = true; const c = q.col.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return im(new THREE.MeshPhysicalMaterial({ map: c, normalMap: nm, normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.95, metalness: 0, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.9, 0.9, 0.88) })); };
  const alu = im(new THREE.MeshStandardMaterial({ color: 0xb4b8bc, metalness: 1, roughness: 0.42 }));
  const dark = im(new THREE.MeshStandardMaterial({ color: 0x25272b, metalness: 0.6, roughness: 0.5 }));
  const plastic = im(new THREE.MeshStandardMaterial({ color: 0xdedcd4, metalness: 0, roughness: 0.6 }));
  const grey = im(new THREE.MeshStandardMaterial({ color: 0x8d9094, metalness: 0.1, roughness: 0.7 }));
  const blue = im(new THREE.MeshStandardMaterial({ color: 0x2f5f9e, metalness: 0.7, roughness: 0.4 }));
  const rubber = im(new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.85 }));
  const strapM = im(new THREE.MeshStandardMaterial({ color: 0x3b4a5e, roughness: 0.9 }));

  // ── 벽
  const wallSide = quilt(6.5, 3), wallEnd = quilt(3, 3);
  const mkWall = (w, h, mat, pos, rot) => { const m = mesh(new THREE.PlaneGeometry(w, h), mat, pos, rot, room); m.receiveShadow = true; return m; };
  mkWall(4.6, 2.1, wallSide, [1.05, 0, 0], [0, -Math.PI / 2, 0]);
  mkWall(4.6, 2.1, wallSide, [-1.05, 0, 0], [0, Math.PI / 2, 0]);
  mkWall(2.1, 4.6, quilt(3, 6.5), [0, 1.05, 0], [Math.PI / 2, 0, 0]);
  mkWall(2.1, 4.6, quilt(3, 6.5), [0, -1.05, 0], [-Math.PI / 2, 0, 0]);
  const ws = new THREE.Shape(); ws.moveTo(-1.05, -1.05); ws.lineTo(1.05, -1.05); ws.lineTo(1.05, 1.05); ws.lineTo(-1.05, 1.05); ws.closePath();
  const wh = new THREE.Path(); wh.absarc(0, 0.05, 0.47, 0, Math.PI * 2, true); ws.holes.push(wh);
  const wsg = new THREE.ShapeGeometry(ws, 48);
  { const uv = wsg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 1.05) / 2.1, (uv.getY(i) + 1.05) / 2.1); }
  const winWall = mesh(wsg, wallEnd, [0, 0, -2.3], null, room); winWall.receiveShadow = true;
  mkWall(2.1, 2.1, wallEnd, [0, 0, 2.3], [0, Math.PI, 0]);
  // 모서리 레일, 솔기
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const r = mesh(new THREE.BoxGeometry(0.05, 0.05, 4.6), alu, [sx * 1.03, sy * 1.03, 0], null, room); }
  for (const z of [-2.28, 2.28]) for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(2.1, 0.04, 0.04), alu, [0, s * 1.03, z], null, room); mesh(new THREE.BoxGeometry(0.04, 2.1, 0.04), alu, [s * 1.03, 0, z], null, room); }
  const seamM = im(new THREE.MeshStandardMaterial({ color: 0xa9a79e, roughness: 0.8 }));
  for (const z of [-1.15, 0, 1.15]) { for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.008, 2.0, 0.022), seamM, [sx * 1.046, 0, z], null, room); for (const sy of [-1, 1]) mesh(new THREE.BoxGeometry(2.0, 0.008, 0.022), seamM, [0, sy * 1.046, z], null, room); }
  // 벨크로 조각
  const R = rng(21); const velM = im(new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: 1 })); const velB = im(new THREE.MeshStandardMaterial({ color: 0x1f4e8c, roughness: 1 }));
  for (let i = 0; i < 46; i++) {
    const w = Math.floor(R() * 4), u = (R() - 0.5) * 1.8, z = (R() - 0.5) * 4.2; const g = new THREE.BoxGeometry(0.045, 0.045, 0.004); const mt = R() < 0.75 ? velM : velB;
    if (w === 0) mesh(g, mt, [1.047, u, z], [0, Math.PI / 2, 0], room); else if (w === 1) mesh(g, mt, [-1.047, u, z], [0, Math.PI / 2, 0], room); else if (w === 2) mesh(g, mt, [u, 1.047, z], [Math.PI / 2, 0, 0], room); else mesh(g, mt, [u, -1.047, z], [Math.PI / 2, 0, 0], room);
  }

  // ── 창틀(안쪽)
  mesh(new THREE.TorusGeometry(0.5, 0.045, 14, 56), alu, [0, 0.05, -2.29], null, room);
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8), dark, [Math.cos(a) * 0.5, 0.05 + Math.sin(a) * 0.5, -2.245], [Math.PI / 2, 0, 0], room); }
  const frostTex = canvasTex(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w); const r = rng(5);
    for (let i = 0; i < 2600; i++) { const a = r() * 6.283, rr = (0.45 + 0.55 * Math.pow(r(), 0.45)) * w * 0.5; const x = w / 2 + Math.cos(a) * rr, y = w / 2 + Math.sin(a) * rr; g.strokeStyle = `rgba(235,243,250,${0.12 + r() * 0.3})`; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(x, y); let px = x, py = y; for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 22; py += (r() - 0.5) * 22; g.lineTo(px, py); } g.stroke(); }
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.12, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(230,240,250,0)'); gr.addColorStop(1, 'rgba(230,240,250,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  const frost = mesh(new THREE.CircleGeometry(0.48, 48), new THREE.MeshBasicMaterial({ map: frostTex, transparent: true, opacity: 0, depthWrite: false, color: 0xcfd8e2 }), [0, 0.05, -2.5], null, room); frost.renderOrder = 6;
  // 소화 분말이 묻은 창
  const powderWin = mesh(new THREE.CircleGeometry(0.48, 48), new THREE.MeshBasicMaterial({ color: 0xdedede, transparent: true, opacity: 0, depthWrite: false }), [0, 0.05, -2.49], null, room); powderWin.renderOrder = 6;

  // ── 화면(창 오른쪽)
  const scrC = document.createElement('canvas'); scrC.width = 768; scrC.height = 1024;
  const scrTex = new THREE.CanvasTexture(scrC); scrTex.colorSpace = THREE.SRGBColorSpace; scrTex.anisotropy = 8;
  const screen = grp(room, [0.74, 0.08, -2.27]);
  mesh(rbox(0.5, 0.64, 0.05, 0.02), dark, [0, 0, 0], null, screen);
  const scrMat = new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false });
  const scrMesh = mesh(new THREE.PlaneGeometry(0.42, 0.56), scrMat, [0, 0, 0.027], null, screen);
  const scrVid = mesh(new THREE.PlaneGeometry(0.42, 0.315), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [0, 0.07, 0.028], null, screen); scrVid.visible = false;
  const scrLight = new THREE.PointLight(0xcfe0ff, 0, 2.5, 2); scrLight.position.set(0, 0, 0.35); screen.add(scrLight);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10), new THREE.MeshBasicMaterial({ color: 0x35d06a }), [0.2, -0.3, 0.027], [Math.PI / 2, 0, 0], screen);
  let scrKey = null;
  const g2 = scrC.getContext('2d');

  // ── 전원 단추(창 왼쪽)
  const pw = grp(room, [-0.74, 0.02, -2.27]);
  mesh(rbox(0.22, 0.34, 0.03, 0.012), alu, null, null, pw);
  mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.03, 32), dark, [0, 0.06, 0.03], [Math.PI / 2, 0, 0], pw);
  const pwBtnM = new THREE.MeshStandardMaterial({ color: 0x300707, emissive: new THREE.Color(1, 0.06, 0.03), emissiveIntensity: 3, roughness: 0.35 });
  const pwBtn = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 32), pwBtnM, [0, 0.06, 0.045], [Math.PI / 2, 0, 0], pw);
  const pwL = new THREE.PointLight(0xff2010, 0, 1.6, 2); pwL.position.set(0, 0.06, 0.12); pw.add(pwL);
  const pwLab = label('인공지능', 0.17, 0.06, { bg: '#1c1d20', fg: '#e8e6df', border: false, size: 0.62 }); pwLab.position.set(0, -0.085, 0.017); pw.add(pwLab); IM.push(pwLab.material);
  for (const [x, y] of [[-0.09, 0.15], [0.09, 0.15], [-0.09, -0.15], [0.09, -0.15]]) mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), dark, [x, y, 0.017], [Math.PI / 2, 0, 0], pw);

  // ── 드론 거치대(창 아래 왼쪽)
  const dock = grp(room, [-0.5, -0.62, -2.22]);
  mesh(rbox(0.2, 0.03, 0.14, 0.01), alu, [0, -0.06, 0.07], null, dock); mesh(rbox(0.2, 0.14, 0.02, 0.008), alu, [0, 0, 0.0], null, dock);
  for (const sx of [-1, 1]) mesh(rbox(0.02, 0.07, 0.12, 0.006), rubber, [sx * 0.09, -0.02, 0.08], null, dock);

  // ── 라디오 수신기(오른쪽 벽)
  const radio = grp(room, [0.99, 0.22, -1.35], [0, -Math.PI / 2, 0]);
  mesh(rbox(0.36, 0.2, 0.1, 0.02), plastic, null, null, radio);
  const grTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#2a2b2d'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c0c0d'; for (let y = 6; y < h; y += 10) for (let x = 6 + ((y / 10) % 2) * 5; x < w; x += 10) { g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill(); } });
  mesh(new THREE.PlaneGeometry(0.2, 0.14), im(new THREE.MeshStandardMaterial({ map: grTex, roughness: 0.6, metalness: 0.5 })), [-0.06, 0, 0.051], null, radio);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 24), alu, [0.11, 0.035, 0.06], [Math.PI / 2, 0, 0], radio);
  mesh(new THREE.BoxGeometry(0.004, 0.022, 0.004), dark, [0.11, 0.048, 0.074], null, radio);
  const radLedM = new THREE.MeshStandardMaterial({ color: 0x2a1203, emissive: new THREE.Color(1, 0.42, 0.04), emissiveIntensity: 4 });
  mesh(new THREE.SphereGeometry(0.011, 12, 10), radLedM, [0.11, -0.045, 0.052], null, radio);
  const radL = new THREE.PointLight(0xff7a14, 0, 1.2, 2); radL.position.set(0.11, -0.045, 0.1); radio.add(radL);
  tube([0.15, 0.1, 0], [0.19, 0.42, 0.03], 0.004, alu, radio);
  mesh(new THREE.SphereGeometry(0.007, 8, 6), alu, [0.19, 0.42, 0.03], null, radio);

  // ── 난방 스위치와 난방기(오른쪽 벽)
  const heat = grp(room, [1.035, -0.22, -0.55], [0, -Math.PI / 2, 0]);
  mesh(rbox(0.14, 0.2, 0.025, 0.01), alu, null, null, heat);
  const hl = label('난방', 0.09, 0.04, { size: 0.7, border: false }); hl.position.set(0, 0.065, 0.014); heat.add(hl); IM.push(hl.material);
  const heatTog = mesh(rbox(0.03, 0.07, 0.03, 0.008), dark, [0, -0.02, 0.025], [-0.5, 0, 0], heat);
  const heater = grp(room, [1.03, -0.62, 0.55], [0, -Math.PI / 2, 0]);
  mesh(rbox(0.7, 0.3, 0.06, 0.015), plastic, null, null, heater);
  for (let i = 0; i < 9; i++) mesh(new THREE.BoxGeometry(0.62, 0.008, 0.02), dark, [0, -0.11 + i * 0.027, 0.03], [0.5, 0, 0], heater);

  // ── 소독액 통, 가습 노즐
  const bottle = grp(room, [0.97, 0.52, -0.2]);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 24), plastic, null, null, bottle);
  mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.05, 16), dark, [0, 0.135, 0], null, bottle);
  const bl = label('소독액\n정제수 96%', 0.14, 0.1, { size: 0.62, px: 512, bg: '#f4f3ee' }); bl.position.set(-0.057, 0, 0); bl.rotation.y = -Math.PI / 2; bottle.add(bl); IM.push(bl.material);
  { const cg = new THREE.CylinderGeometry(0.0562, 0.0562, 0.1, 32, 1, true, Math.PI * 1.5 - 1.1, 2.2); bl.geometry.dispose(); bl.geometry = cg; bl.position.set(0, 0, 0); bl.rotation.set(0, 0, 0); }
  mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), alu, [0, 0.05, 0], [Math.PI / 2, 0, 0], bottle); mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), alu, [0, -0.07, 0], [Math.PI / 2, 0, 0], bottle);
  mesh(new THREE.BoxGeometry(0.06, 0.2, 0.05), alu, [0.06, 0, 0], null, bottle);
  const humid = grp(room, [1.0, -0.72, -1.0]);
  mesh(new THREE.SphereGeometry(0.04, 16, 12), alu, null, null, humid);
  const humidN = grp(humid);
  mesh(new THREE.CylinderGeometry(0.012, 0.024, 0.11, 14), alu, [0, 0, -0.07], [Math.PI / 2, 0, 0], humidN);
  mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.02, 14), dark, [0, 0, -0.13], [Math.PI / 2, 0, 0], humidN);

  // ── 바닥 흡입구(창살 + 필터)
  const grille = grp(room, GRILLE);
  const frameM = alu;
  mesh(new THREE.BoxGeometry(0.6, 0.02, 0.04), frameM, [0, 0.012, -0.28], null, grille); mesh(new THREE.BoxGeometry(0.6, 0.02, 0.04), frameM, [0, 0.012, 0.28], null, grille);
  mesh(new THREE.BoxGeometry(0.04, 0.02, 0.6), frameM, [-0.28, 0.012, 0], null, grille); mesh(new THREE.BoxGeometry(0.04, 0.02, 0.6), frameM, [0.28, 0.012, 0], null, grille);
  for (let i = 0; i < 9; i++) mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.54, 8), frameM, [-0.224 + i * 0.056, 0.012, 0], [Math.PI / 2, 0, 0], grille);
  const filtTex = canvasTex(256, 256, (g, w) => { g.fillStyle = '#77787a'; g.fillRect(0, 0, w, w); const r = rng(8); for (let i = 0; i < 5000; i++) { g.strokeStyle = `rgba(${150 + r() * 70},${150 + r() * 70},${150 + r() * 70},${0.25 + r() * 0.4})`; g.lineWidth = 0.5 + r(); g.beginPath(); const x = r() * w, y = r() * w; g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30, x + (r() - 0.5) * 40, y + (r() - 0.5) * 40); g.stroke(); } });
  const filter = mesh(new THREE.PlaneGeometry(0.54, 0.54), im(new THREE.MeshStandardMaterial({ map: filtTex, roughness: 1 })), [0, -0.035, 0], [-Math.PI / 2, 0, 0], grille);
  mesh(new THREE.BoxGeometry(0.56, 0.1, 0.56), rubber, [0, -0.09, 0], null, grille);
  // 보풀(필터 위 먼지 솜)
  const lint = grp(grille, [0, -0.03, 0]);
  { const r = rng(31); const lm = im(new THREE.MeshStandardMaterial({ color: 0x9b9b98, roughness: 1 })); for (let i = 0; i < 26; i++) { const s = mesh(new THREE.SphereGeometry(0.018 + r() * 0.03, 7, 5), lm, [(r() - 0.5) * 0.4, r() * 0.012, (r() - 0.5) * 0.4], null, lint); s.scale.y = 0.35; } }

  // ── 고정 띠(왼쪽 벽)와 칫솔
  const strap = grp(room, [-1.04, 0.28, -0.8], [0, Math.PI / 2, 0]);
  mesh(new THREE.BoxGeometry(0.62, 0.04, 0.006), strapM, [0, 0, 0.012], null, strap);
  for (const x of [-0.31, -0.1, 0.1, 0.31]) mesh(new THREE.BoxGeometry(0.02, 0.05, 0.012), alu, [x, 0, 0.008], null, strap);
  // 띠에 꽂힌 다른 물건들
  mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8), im(new THREE.MeshStandardMaterial({ color: 0x1d3f7a, roughness: 0.4 })), [0.2, 0.01, 0.02], [0, 0, 0.1], strap);
  mesh(rbox(0.05, 0.12, 0.012, 0.005), im(new THREE.MeshStandardMaterial({ color: 0xc9c2a8, roughness: 0.8 })), [-0.21, 0.0, 0.021], [0, 0, -0.06], strap);

  // ── 그물주머니(왼쪽 벽)
  const net = grp(room, [-0.98, -0.28, -1.35]);
  const netTex = canvasTex(128, 128, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = 'rgba(240,240,235,0.95)'; g.lineWidth = 2.2; for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + w, w); g.stroke(); g.beginPath(); g.moveTo(i + w, 0); g.lineTo(i, w); g.stroke(); } }, { repeat: [5, 4] });
  const netM = im(new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }));
  const netBag = mesh(new THREE.SphereGeometry(0.11, 20, 14), netM, null, null, net); netBag.scale.set(0.6, 1.25, 1);
  mesh(new THREE.TorusGeometry(0.05, 0.006, 6, 20), strapM, [0, 0.135, 0], [Math.PI / 2, 0, 0], net);
  mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6), alu, [-0.05, 0.14, 0], [0, 0, Math.PI / 2], net);

  // ── 침대 칸(왼쪽 벽, 해치 쪽)
  const bunk = grp(room, [-1.05, 0, 1.25]);
  const bunkM = im(new THREE.MeshStandardMaterial({ color: 0xd3d1c8, roughness: 0.75 }));
  mesh(rbox(0.42, 0.03, 1.9, 0.01), bunkM, [0.21, 0.78, 0], null, bunk); mesh(rbox(0.42, 0.03, 1.9, 0.01), bunkM, [0.21, -0.78, 0], null, bunk);
  mesh(rbox(0.42, 1.56, 0.03, 0.01), bunkM, [0.21, 0, 0.95], null, bunk); mesh(rbox(0.42, 1.56, 0.03, 0.01), bunkM, [0.21, 0, -0.95], null, bunk);
  mesh(new THREE.PlaneGeometry(1.86, 1.52), im(new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.95 })), [0.012, 0, 0], [0, Math.PI / 2, 0], bunk);
  tube([0.42, -0.6, -0.9], [0.42, -0.6, 0.9], 0.012, blue, bunk);
  const bunkLamp = mesh(rbox(0.05, 0.03, 0.2, 0.01), im(new THREE.MeshStandardMaterial({ color: 0x333, emissive: 0xfff0d8, emissiveIntensity: 0 })), [0.08, 0.74, -0.5], null, bunk);
  // 침낭: 말아 묶은 것 / 펴서 건 것
  const bagM = im(new THREE.MeshStandardMaterial({ color: 0x44608c, roughness: 0.95, normalMap: q.nm, normalScale: new THREE.Vector2(0.9, 0.9) }));
  const bagRoll = grp(bunk, [0.2, -0.45, 0.4]);
  mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.55, 28), bagM, null, [Math.PI / 2, 0, 0], bagRoll);
  for (const z of [-0.14, 0.14]) mesh(new THREE.TorusGeometry(0.153, 0.01, 6, 28), rubber, [0, 0, z], null, bagRoll);
  const bagFlat = grp(bunk, [0.1, 0, 0]);
  { const sg = new THREE.SphereGeometry(0.5, 28, 18); const m = mesh(sg, bagM, null, null, bagFlat); m.scale.set(0.16, 1.38, 1.7); const hood = mesh(new THREE.SphereGeometry(0.2, 20, 14), bagM, [0.02, 0.5, 0.1], null, bagFlat); hood.scale.set(0.5, 0.9, 1.1); mesh(new THREE.BoxGeometry(0.012, 1.2, 0.012), alu, [0.083, -0.05, 0], null, bagFlat); }

  // ── 쓰레기봉투(오른쪽 아래)
  const trash = grp(room, [0.78, -0.82, 0.05]);
  const trashM = im(new THREE.MeshPhysicalMaterial({ color: 0xbfc4c8, roughness: 0.35, transparent: true, opacity: 0.82, clearcoat: 0.6 }));
  { const tg = new THREE.SphereGeometry(0.2, 22, 16); const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + (hash2(Math.round(x * 40), Math.round(z * 40 + y * 31), 4) - 0.5) * 0.16; p.setXYZ(i, x * k, y * k * (y > 0 ? 1.25 : 1), z * k); } tg.computeVertexNormals(); mesh(tg, trashM, null, null, trash); }
  mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20), strapM, [0, 0.24, 0], [Math.PI / 2, 0, 0], trash);
  mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 16, 1, true), trashM, [0, 0.26, 0], null, trash);

  // ── 천장: 조명 막대, 노즐
  const lampM = new THREE.MeshStandardMaterial({ color: 0x555555, emissive: new THREE.Color(1, 0.97, 0.92), emissiveIntensity: 1 });
  const lamps = [];
  for (const z of [-1.1, 1.1]) { mesh(rbox(0.86, 0.035, 0.16, 0.012), alu, [0, 1.03, z], null, room); mesh(new THREE.BoxGeometry(0.8, 0.012, 0.11), lampM, [0, 1.008, z], null, room); const L = new THREE.SpotLight(0xfff5ea, 0, 6, 1.25, 0.9, 1.4); L.position.set(0, 0.99, z); L.target.position.set(0, -1, z); room.add(L); room.add(L.target); L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.camera.near = 0.05; L.shadow.camera.far = 5; L.shadow.bias = -0.0015; L.shadow.radius = 6; lamps.push(L); }
  const nozzles = [[-0.42, 1.04, -0.9], [0.5, 1.04, -0.75], [0, 1.04, 0.35]];
  for (const n of nozzles) { mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), alu, n, null, room); mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.045, 12), dark, [n[0], n[1] - 0.03, n[2]], null, room); }
  const fire = grp(room, [-0.55, 1.0, 0.9]);
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 20), im(new THREE.MeshStandardMaterial({ color: 0xb3221a, roughness: 0.4, metalness: 0.3 })), null, [Math.PI / 2, 0, 0], fire);
  mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.06, 12), alu, [0, -0.03, -0.18], null, fire);

  // ── 손잡이 레일, 배선
  const rail = (a, b) => { tube(a, b, 0.014, blue, room); const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (const t of [0.08, 0.92]) { const p = [a[0] + d.x * t, a[1] + d.y * t, a[2] + d.z * t]; const off = Math.abs(a[1]) > 0.9 ? [0, a[1] > 0 ? 0.05 : -0.05, 0] : [a[0] > 0 ? 0.05 : -0.05, 0, 0]; tube(p, [p[0] + off[0], p[1] + off[1], p[2] + off[2]], 0.01, alu, room); } };
  rail([-0.6, 0.99, -1.9], [-0.6, 0.99, -0.3]); rail([0.6, 0.99, 0.5], [0.6, 0.99, 2.0]); rail([0.99, 0.75, -2.1], [0.99, 0.75, -1.7]); rail([-0.99, -0.6, -2.1], [-0.99, -0.6, -1.6]); rail([0.99, 0.2, 1.4], [0.99, 0.2, 2.1]);
  for (let i = 0; i < 4; i++) { const pts = []; for (let j = 0; j <= 10; j++) { const z = -2.25 + j * 0.45; pts.push(V3(0.96 - i * 0.02 + Math.sin(j * 1.7 + i) * 0.008, 0.97 - (i % 2) * 0.025 + Math.cos(j * 1.1 + i * 2) * 0.008, z)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 50, 0.008 + (i % 2) * 0.003, 6), i === 2 ? blue : rubber, null, null, room); }
  for (const z of [-1.8, -0.6, 0.6, 1.8]) mesh(new THREE.BoxGeometry(0.1, 0.012, 0.02), plastic, [0.94, 0.985, z], null, room);

  // ── 뜯겨 나가는 벽 패널(오른쪽 아래)과 그 속 배선
  const panel = grp(room, [1.045, -0.72, -0.25]);
  const panelM = quilt(0.9, 0.6);
  const panelMesh = mesh(new THREE.BoxGeometry(0.02, 0.5, 0.7), panelM, null, null, panel);
  const cavity = grp(room, [1.06, -0.72, -0.25]);
  mesh(new THREE.BoxGeometry(0.3, 0.5, 0.7), im(new THREE.MeshStandardMaterial({ color: 0x191a1c, roughness: 0.9, side: THREE.BackSide })), [0.14, 0, 0], null, cavity);
  const wires = grp(cavity);
  { const r = rng(44); const cols = [0xb02a1c, 0x1e3f8a, 0xd0b21c, 0x1a1a1a, 0xe8e6df, 0x2a7a3a]; for (let i = 0; i < 9; i++) { const pts = []; const y0 = (r() - 0.5) * 0.3; for (let j = 0; j <= 6; j++) { const z = -0.33 + j * 0.11; pts.push(V3(0.08 + Math.sin(j * 1.05) * 0.0 + (r() - 0.5) * 0.02, y0 + (r() - 0.5) * 0.03, z)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.007, 6), im(new THREE.MeshStandardMaterial({ color: cols[i % 6], roughness: 0.5 })), null, null, wires); } }

  // ── 해치(+Z 벽)
  const hatch = grp(room, [0, 0, 2.29]);
  mesh(new THREE.TorusGeometry(0.52, 0.05, 12, 48), alu, null, null, hatch);
  const door = grp(hatch, [0.52, 0, 0]);
  const doorIn = grp(door, [-0.52, 0, 0]);
  mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 48), plastic, [0, 0, -0.01], [Math.PI / 2, 0, 0], doorIn);
  mesh(new THREE.TorusGeometry(0.16, 0.016, 10, 32), alu, [0, 0, -0.1], null, doorIn);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; tube([0, 0, -0.1], [Math.cos(a) * 0.16, Math.sin(a) * 0.16, -0.1], 0.01, alu, doorIn); }
  tube([0, 0, -0.03], [0, 0, -0.1], 0.02, alu, doorIn);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; mesh(rbox(0.05, 0.09, 0.03, 0.008), dark, [Math.cos(a) * 0.44, Math.sin(a) * 0.44, -0.04], [0, 0, a + Math.PI / 2], doorIn); }
  const hl2 = label('귀환선', 0.22, 0.07, { size: 0.66 }); hl2.position.set(0, 0.3, -0.04); hl2.rotation.y = Math.PI; doorIn.add(hl2); IM.push(hl2.material);
  // 해치 너머(도킹 통로) — 열렸을 때 보이는 어두운 통
  mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 32, 1, true), im(new THREE.MeshStandardMaterial({ color: 0x9a9c9f, roughness: 0.6, side: THREE.BackSide })), [0, 0, 0.46], [Math.PI / 2, 0, 0], hatch);

  // ── 금빛(날개가 되비춘 햇빛)
  const gold = new THREE.SpotLight(new THREE.Color(1, 0.6, 0.16), 0, 12, 0.1, 0.35, 0.6);
  gold.castShadow = true; gold.shadow.mapSize.set(1024, 1024); gold.shadow.camera.near = 0.3; gold.shadow.camera.far = 9; gold.shadow.bias = -0.002;
  room.add(gold); room.add(gold.target);
  const beamM = new THREE.ShaderMaterial({
    uniforms: { uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uOp; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6); float a=uOp*f*(0.35+0.65*vUv.y); gl_FragColor=vec4(vec3(1.,.62,.2)*a,1.); }`,
  });
  const beam = mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), beamM, null, null, room); beam.visible = false; beam.frustumCulled = false;

  // 실내 주변광용 환경맵
  let roomEnv = null;
  if (renderer) {
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 4.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.41, 0.39), side: THREE.BackSide })));
    for (const z of [-1.1, 1.1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13.5, 12.6) })); l.position.set(0, 1.03, z); es.add(l); }
    const pm = new THREE.PMREMGenerator(renderer); roomEnv = pm.fromScene(es, 0.03).texture;
    for (const m of IM) { m.envMap = roomEnv; }
  }

  room.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; } });
  for (const o of [screen, radio, bottle, grille, trash, bunk, strap, net, hatch, dock, humid, panel, wires, pw]) o.traverse((m) => { if (m.isMesh && !m.material.transparent) m.castShadow = true; });
  filter.castShadow = false;

  const tA = V3(), tB = V3();
  const api = {
    group: room, IM, screen, scrC, g2, scrTex, scrMesh, scrVid, lamps, lampM, gold, beam, hatch, door, doorIn, panel, wires, cavity, lint, humid, humidN, bagRoll, bagFlat, net, netBag, trash, strap, dock, frost, powderWin, pwBtnM, pwL, radLedM, radL, heatTog, scrLight, roomEnv, bunkLamp, quilt, im,
    nozzles,
    setScreen(key, draw) { if (key === scrKey) return; scrKey = key; g2.save(); draw(g2, 768, 1024); g2.restore(); scrTex.needsUpdate = true; },
    forceScreen() { scrKey = null; },
    setLights(L, env = 1) {
      for (const l of lamps) l.intensity = L * 7; lampM.emissiveIntensity = L * L * 7;
      for (const m of IM) m.envMapIntensity = (0.05 + L * 0.95) * env;
    },
    // 금빛: at=닿는 자리, size=닿는 자리의 반지름(m), I=세기
    setGold(I, at, size, beamOp = 0) {
      gold.intensity = I; gold.visible = I > 0.001; if (!gold.visible) { beam.visible = false; return; }
      tA.set(at[0], at[1], at[2]); tB.set(WIN[0], WIN[1], -2.62).sub(tA); const d0 = tB.length(); tB.normalize();
      gold.position.copy(tA).addScaledVector(tB, d0 + 0.55); gold.target.position.copy(tA);
      const d = d0 + 0.55; gold.angle = Math.min(0.75, Math.atan(size / d)); gold.penumbra = size < 0.05 ? 0.25 : 0.45; gold.distance = d + 6;
      beam.visible = beamOp > 0.002;
      if (beam.visible) { beamM.uniforms.uOp.value = beamOp; const p0 = gold.position, L = d; beam.position.copy(p0).addScaledVector(tB, -L / 2); beam.scale.set(size * 1.0, L, size * 1.0); beam.quaternion.setFromUnitVectors(V3(0, 1, 0), tB); }
    },
  };
  return api;
}
