// 꿀벌1호 외부, 귀환선, 꺼진 위성들
// 위성 좌표: 창은 -Z 끝(지구 쪽), 귀환선은 +Z 끝, 날개는 ±X(왼쪽 -X), 등(접시 안테나)은 +Y, 렌즈 팔은 -Y
import * as THREE from 'three';
import { rng, canvasTex, crumpleHeight, normalFromHeight, grayFromHeight, mesh, grp, V3, rbox, fbm, clamp } from './util.js';

export const HULL_R = 1.75, FLAT = 1.75 * Math.cos(Math.PI / 8);
export const ARM_BASE = [0.55, -1.66, -2.25];

export function buildMaterials() {
  const cr = crumpleHeight(512, 7, 11);
  const foilN = normalFromHeight(cr, 512, 512, 2.6);
  const cr2 = crumpleHeight(512, 12, 77);
  const foilN2 = normalFromHeight(cr2, 512, 512, 4);
  const foilR = grayFromHeight(cr2, 512, 512, 0.55, 1.0);
  const M = {};
  const foil = (color, rep, rough = 0.3, ns = 1.6, off = [0, 0]) => {
    const n = foilN.clone(); n.repeat.set(rep[0], rep[1]); n.offset.set(off[0], off[1]); n.needsUpdate = true;
    const rr = foilR.clone(); rr.repeat.set(rep[0] * 1.7, rep[1] * 1.7); rr.offset.set(off[1], off[0]); rr.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: rough + 0.08, normalMap: n, normalScale: new THREE.Vector2(ns, ns), roughnessMap: rr, envMapIntensity: 1.0 });
  };
  M.gold = foil(0xffb24a, [1.1, 1.1], 0.34);
  M.blankets = [foil(0xffb24a, [0.9, 0.9], 0.36, 1.7, [0.1, 0.3]), foil(0xf9a63c, [1.2, 1.0], 0.42, 1.4, [0.6, 0.2]), foil(0xffbb58, [0.8, 1.1], 0.32, 1.9, [0.35, 0.7]), foil(0xe99a34, [1.3, 1.3], 0.5, 1.3, [0.8, 0.55])];
  M.goldSmall = foil(0xffb24a, [1.2, 1.2], 0.4, 1.5);
  M.goldPanel = foil(0xffb548, [1.0, 1.6], 0.3, 0.9);
  M.silver = foil(0xdfe3e8, [1.5, 1.5], 0.4, 1.2);
  M.dullFoil = foil(0x8d8672, [3, 2], 0.6, 1.2);
  M.dullGold = foil(0x9a7a3e, [3, 2], 0.55, 1.2);
  M.metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.38 });
  M.darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.9, roughness: 0.45 });
  M.black = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0.3, roughness: 0.6 });
  M.white = new THREE.MeshStandardMaterial({ color: 0xbdbdb8, metalness: 0.05, roughness: 0.6 });
  const paintTex = (seed, lines) => canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = '#c9c9c4'; g.fillRect(0, 0, w, w); const r = rng(seed);
    for (let i = 0; i < 2600; i++) { const a = r() * 0.05; g.fillStyle = r() < 0.5 ? `rgba(60,55,45,${a})` : `rgba(255,255,255,${a})`; const x = r() * w, y = r() * w; g.fillRect(x, y, 4 + r() * 60, 1 + r() * 3); }
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * w; const gr = g.createLinearGradient(x, y, x, y + 80 + r() * 200); gr.addColorStop(0, `rgba(70,62,50,${0.05 + r() * 0.07})`); gr.addColorStop(1, 'rgba(70,62,50,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + r() * 14, 280); }
    g.strokeStyle = 'rgba(40,40,40,0.55)'; g.lineWidth = 1.5;
    for (let i = 1; i < lines; i++) { g.beginPath(); g.moveTo((i * w) / lines, 0); g.lineTo((i * w) / lines, w); g.stroke(); g.beginPath(); g.moveTo(0, (i * w) / lines); g.lineTo(w, (i * w) / lines); g.stroke(); }
    g.fillStyle = 'rgba(50,50,50,0.6)'; for (let i = 0; i <= lines; i++) for (let j = 0; j <= lines; j++) for (const [dx, dy] of [[8, 8], [-8, 8], [8, -8], [-8, -8]]) { g.beginPath(); g.arc((i * w) / lines + dx, (j * w) / lines + dy, 1.6, 0, 6.3); g.fill(); }
  });
  M.whitePanel = new THREE.MeshStandardMaterial({ map: paintTex(5, 6), metalness: 0.05, roughness: 0.55 });
  const radT = canvasTex(512, 1024, (g, w, h) => { g.fillStyle = '#b9bab6'; g.fillRect(0, 0, w, h); for (let x = 8; x < w; x += 22) { const gr = g.createLinearGradient(x, 0, x + 14, 0); gr.addColorStop(0, '#8f908c'); gr.addColorStop(0.5, '#d6d7d2'); gr.addColorStop(1, '#8f908c'); g.fillStyle = gr; g.fillRect(x, 10, 14, h - 20); } g.strokeStyle = '#55565a'; g.lineWidth = 3; for (let y = 0; y <= h; y += h / 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.lineWidth = 8; g.strokeRect(0, 0, w, h); });
  M.radiator = new THREE.MeshStandardMaterial({ map: radT, metalness: 0.3, roughness: 0.45 });
  const tileT = canvasTex(512, 512, (g, w) => { g.fillStyle = '#1c1714'; g.fillRect(0, 0, w, w); const r = rng(12); const s = 32; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) { const x = i * s + (j % 2) * s / 2 - s, y = j * s * 0.87; const v = 28 + r() * 26; g.fillStyle = `rgb(${v + 8},${v},${v - 4})`; g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g.lineTo(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55); } g.closePath(); g.fill(); } }, { repeat: [6, 3] });
  M.tile = new THREE.MeshStandardMaterial({ map: tileT, roughness: 0.85 });
  M.tape = new THREE.MeshStandardMaterial({ color: 0xa86f22, metalness: 0.8, roughness: 0.45 });
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, reflectivity: 1, envMapIntensity: 1.6 });
  M.winGlass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.07, envMapIntensity: 1.0, depthWrite: false });
  // 태양전지 앞면
  const cellTex = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = '#06080d'; g.fillRect(0, 0, w, h);
    const nx = 10, ny = 20, cw = w / nx, ch = h / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = 6 + Math.floor(Math.random() * 12);
      g.fillStyle = `rgb(${v},${v + 5},${v + 26})`; g.fillRect(i * cw + 2, j * ch + 2, cw - 4, ch - 4);
      g.strokeStyle = 'rgba(150,160,180,0.35)'; g.lineWidth = 1;
      for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(i * cw + 2, j * ch + (k * ch) / 3); g.lineTo(i * cw + cw - 2, j * ch + (k * ch) / 3); g.stroke(); }
      g.fillStyle = 'rgba(190,195,205,0.7)'; g.fillRect(i * cw + cw / 2 - 1, j * ch + 2, 2, ch - 4);
    }
    g.strokeStyle = '#4a4e57'; g.lineWidth = 2;
    for (let i = 0; i <= nx; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, h); g.stroke(); }
    for (let j = 0; j <= ny; j++) { g.beginPath(); g.moveTo(0, j * ch); g.lineTo(w, j * ch); g.stroke(); }
  });
  M.cell = new THREE.MeshPhysicalMaterial({ map: cellTex, metalness: 0.4, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1 });
  M.cellDead = new THREE.MeshStandardMaterial({ map: cellTex, color: 0x777777, metalness: 0.3, roughness: 0.5 });
  return M;
}

function tube(a, b, r, mat, parent, seg = 10) {
  const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, seg), mat);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  if (parent) parent.add(m); return m;
}
export { tube };

function nameplate(text, w, h) {
  return canvasTex(1024, Math.round((1024 * h) / w), (g, cw, ch) => {
    g.fillStyle = '#ecebe5'; g.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.05})`; g.fillRect(Math.random() * cw, Math.random() * ch, 2 + Math.random() * 30, 1); }
    g.fillStyle = '#15171a'; g.font = `bold ${Math.round(ch * 0.62)}px Pretendard, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, cw / 2, ch * 0.52);
    g.strokeStyle = '#15171a'; g.lineWidth = 6; g.strokeRect(14, 14, cw - 28, ch - 28);
  });
}

export function buildSat(M) {
  const root = new THREE.Group(); root.name = 'sat';
  const ext = grp(root); // 바깥 껍데기(실내 숏에서도 창밖으로 보인다)

  // ── 몸통: 팔각 뼈대 위에 부풀고 구겨진 단열 담요 조각들
  const hullG = new THREE.CylinderGeometry(HULL_R - 0.03, HULL_R - 0.03, 5.4, 8, 1, true).toNonIndexed();
  hullG.rotateY(Math.PI / 8); hullG.rotateX(Math.PI / 2); hullG.computeVertexNormals();
  const hull = mesh(hullG, M.darkMetal, null, null, ext);
  const blanket = (w, h, seed) => {
    const g = new THREE.PlaneGeometry(w, h, 22, 22), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5;
      const edge = (1 - Math.pow(2 * u - 1, 6)) * (1 - Math.pow(2 * v - 1, 6));
      const n1 = fbm(u * 3.1 + seed, v * 3.1 * (h / w) + seed * 0.7, 3, seed), n2 = Math.abs(fbm(u * 9 + seed * 2, v * 9 * (h / w), 2, seed + 9) - 0.5);
      p.setZ(i, edge * (0.022 + n1 * 0.05 - n2 * 0.035));
    }
    g.computeVertexNormals(); return g;
  };
  const FW = 2 * HULL_R * Math.sin(Math.PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, nx = Math.cos(a), ny = Math.sin(a);
    const cuts = k % 2 ? [-2.7, -0.9, 0.9, 2.7] : [-2.7, -1.5, 1.5, 2.7];
    for (let j = 0; j < cuts.length - 1; j++) {
      const L = cuts[j + 1] - cuts[j], zc = (cuts[j] + cuts[j + 1]) / 2;
      const b = new THREE.Mesh(blanket(FW - 0.03, L - 0.03, k * 7 + j * 3 + 1), M.blankets[(k * 3 + j) % 4]);
      b.position.set(nx * (FLAT - 0.02), ny * (FLAT - 0.02), zc);
      b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(-ny, nx, 0), V3(0, 0, 1), V3(nx, ny, 0)));
      ext.add(b);
      // 담요 모서리 단추(고정 핀)
      for (const [pu, pv] of [[-0.42, -0.45], [0.42, -0.45], [-0.42, 0.45], [0.42, 0.45], [0, 0]]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 8), M.metal); pin.position.set(nx * (FLAT + 0.012) - ny * pu * FW, ny * (FLAT + 0.012) + nx * pu * FW, zc + pv * L); pin.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(nx, ny, 0)); ext.add(pin); }
    }
    for (const z of cuts.slice(1, -1)) { const t = new THREE.Mesh(new THREE.BoxGeometry(FW, 0.006, 0.05), M.tape); t.position.set(nx * (FLAT + 0.004), ny * (FLAT + 0.004), z); t.rotation.z = a + Math.PI / 2; ext.add(t); }
  }
  const oct = (r) => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return s; };
  // 창 쪽 끝판(-Z): 가운데 구멍
  const capS = oct(HULL_R); const hole = new THREE.Path(); hole.absarc(0, 0.05, 0.52, 0, Math.PI * 2, true); capS.holes.push(hole);
  const wedge = (r0, r1, a0, a1, seed) => {
    const g = new THREE.PlaneGeometry(1, 1, 16, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5; const a = a1 - (a1 - a0) * u;
      const rr = (r0 + (r1 / Math.cos(a - (a0 + a1) / 2) - r0) * v);
      const edge = (1 - Math.pow(2 * u - 1, 6)) * (1 - Math.pow(2 * v - 1, 6));
      const n1 = fbm(u * 3 + seed, v * 3 + seed, 3, seed), n2 = Math.abs(fbm(u * 8 + seed, v * 8, 2, seed + 4) - 0.5);
      p.setXYZ(i, Math.cos(a) * rr, Math.sin(a) * rr, edge * (0.02 + n1 * 0.045 - n2 * 0.03));
    }
    g.computeVertexNormals(); return g;
  };
  mesh(new THREE.ShapeGeometry(capS, 48), M.darkMetal, [0, 0, -2.69], [0, Math.PI, 0], ext);
  mesh(new THREE.ShapeGeometry(oct(HULL_R)), M.darkMetal, [0, 0, 2.69], null, ext);
  for (let k = 0; k < 8; k++) {
    const a0 = Math.PI / 8 + (k * Math.PI) / 4 + 0.012, a1 = a0 + Math.PI / 4 - 0.024;
    const wf = mesh(wedge(0.66, FLAT - 0.02, a0, a1, k + 40), M.blankets[k % 4], [0, 0.0, -2.7], [0, Math.PI, 0], ext);
    const wb = mesh(wedge(0.72, FLAT - 0.02, a0, a1, k + 60), M.blankets[(k + 2) % 4], [0, 0, 2.7], null, ext);
    const sp = (z, ry) => { const t = mesh(new THREE.BoxGeometry(0.035, FLAT - 0.7, 0.012), M.tape, [Math.cos(a0 - 0.012) * (FLAT + 0.66) / 2 * (ry ? -1 : 1), Math.sin(a0 - 0.012) * (FLAT + 0.66) / 2, z], [0, 0, (ry ? -1 : 1) * (a0 - 0.012) - Math.PI / 2 * (ry ? -1 : 1)], ext); };
    sp(-2.705, true); sp(2.705, false);
  }
  // 팔각 모서리 테이프와 끝 테
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; mesh(new THREE.BoxGeometry(0.07, 0.03, 5.4), M.metal, [Math.cos(a) * (HULL_R - 0.012), Math.sin(a) * (HULL_R - 0.012), 0], [0, 0, a + Math.PI / 2], ext); }
  for (const z of [-2.7, -0.9, 0.9, 2.7]) { const ring = mesh(new THREE.TorusGeometry(HULL_R * 0.985, 0.035, 6, 8), M.metal, [0, 0, z], [0, 0, Math.PI / 8], ext); }
  // 창틀(바깥)과 창 통로
  mesh(new THREE.TorusGeometry(0.56, 0.06, 12, 48), M.metal, [0, 0.05, -2.71], null, ext);
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8), M.darkMetal, [Math.cos(a) * 0.56, 0.05 + Math.sin(a) * 0.56, -2.775], [Math.PI / 2, 0, 0], ext); }
  const tun = mesh(new THREE.CylinderGeometry(0.52, 0.47, 0.4, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x8b8f94, metalness: 0.9, roughness: 0.35, side: THREE.BackSide }), [0, 0.05, -2.5], [Math.PI / 2, 0, 0], ext);
  const glass = mesh(new THREE.CircleGeometry(0.5, 48), M.winGlass, [0, 0.05, -2.52], [0, Math.PI, 0], root);
  glass.material.side = THREE.DoubleSide; glass.renderOrder = 5;
  // 밖에서 볼 때 창에 켜진 불빛
  const glow = mesh(new THREE.CircleGeometry(0.47, 40), new THREE.MeshBasicMaterial({ color: 0xfff1d8 }), [0, 0.05, -2.45], [0, Math.PI, 0], root);

  // 이름판
  const np = mesh(new THREE.PlaneGeometry(1.9, 0.62), new THREE.MeshStandardMaterial({ map: nameplate('꿀벌1호', 1.9, 0.62), color: 0xbbbbbb, roughness: 0.6, metalness: 0.1 }), [FLAT + 0.1, 0.1, 0.0], [0, Math.PI / 2, 0], ext);
  mesh(new THREE.BoxGeometry(0.08, 0.7, 2.0), M.metal, [FLAT + 0.055, 0.1, 0], null, ext); mesh(new THREE.BoxGeometry(0.08, 0.7, 2.0), M.metal, [-FLAT - 0.055, 0.1, 0], null, ext);
  const np2 = mesh(new THREE.PlaneGeometry(1.9, 0.62), np.material, [-FLAT - 0.1, 0.1, 0.0], [0, -Math.PI / 2, 0], ext);
  // 잔 부품들
  const R = rng(3);
  const facet = (k) => Math.PI / 8 + Math.PI / 8 + (k * Math.PI) / 4; // 면의 가운데 각
  const onFacet = (k, u, z, o, lift = 0) => { const a = (k * Math.PI) / 4; const nx = Math.cos(a), ny = Math.sin(a); o.position.set(nx * (FLAT + lift) - ny * u, ny * (FLAT + lift) + nx * u, z); o.rotation.set(0, 0, a - Math.PI / 2); ext.add(o); return o; };
  // 방열판(흰 판) — 대각 면
  for (const k of [1, 3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 2.6), [M.metal, M.metal, M.radiator, M.metal, M.metal, M.metal]); onFacet(k, 0, 0.0, p, 0.12); for (const z of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), M.metal); onFacet(k, 0.3, z, st, 0.05); const st2 = st.clone(); onFacet(k, -0.3, z, st2, 0.05); } }
  // 은박 상자, 손잡이
  for (let i = 0; i < 16; i++) {
    const k = [0, 4, 5, 7, 6][Math.floor(R() * 5)]; const z = -2.2 + R() * 4.4; const u = (R() - 0.5) * 0.9;
    if ((k === 0 || k === 4) && Math.abs(z - 0.2) < 1.2) continue;
    const b = new THREE.Mesh(rbox(0.16 + R() * 0.3, 0.06 + R() * 0.12, 0.2 + R() * 0.45, 0.015), R() < 0.5 ? M.silver : M.white); onFacet(k, u, z, b, 0.04);
  }
  for (const k of [0, 2, 4, 5, 6, 7]) for (const z of [-1.9, 1.7]) {
    const h = new THREE.Group(); tube([-0.28, 0.07, 0], [0.28, 0.07, 0], 0.013, M.metal, h); tube([-0.28, 0, 0], [-0.28, 0.07, 0], 0.013, M.metal, h); tube([0.28, 0, 0], [0.28, 0.07, 0], 0.013, M.metal, h);
    onFacet(k, k % 2 ? 0 : 0.42, z, h, 0);
  }
  // 자세 제어 분사구 묶음(옆구리 ±X, 그리고 대각)
  const nozzle = (parent, pos, dir) => { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.022, 0.1, 14, 1, true), M.darkMetal); n.material.side = THREE.DoubleSide; n.position.set(...pos); n.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(...dir).normalize()); parent.add(n); return n; };
  for (const sx of [-1, 1]) for (const z of [1.6, -1.2]) {
    const pod = mesh(rbox(0.22, 0.3, 0.3, 0.03), M.silver, [sx * (FLAT + 0.1), -0.55, z], null, ext);
    nozzle(ext, [sx * (FLAT + 0.26), -0.55, z], [sx, 0, 0]); nozzle(ext, [sx * (FLAT + 0.12), -0.55, z + 0.19], [0, 0, 1]); nozzle(ext, [sx * (FLAT + 0.12), -0.55, z - 0.19], [0, 0, -1]); nozzle(ext, [sx * (FLAT + 0.12), -0.74, z], [0, -1, 0]);
  }
  // 가스 주입구(오른쪽 옆면)
  const port = grp(ext, [FLAT + 0.02, -0.75, 0.3], [0, 0, -Math.PI / 2]);
  mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 24), M.metal, [0, 0.04, 0], null, port);
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 20, 1, true), M.darkMetal, [0, 0.1, 0], null, port).material.side = THREE.DoubleSide;
  mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 24), new THREE.MeshStandardMaterial({ color: 0xb02a1c, roughness: 0.5 }), [0, 0.085, 0], [Math.PI / 2, 0, 0], port);
  // 별 추적기, 채찍 안테나
  for (const p of [[0.7, FLAT, -1.6], [-0.7, FLAT, -1.6]]) { const c = mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.22, 16), M.black, [p[0], p[1] + 0.1, p[2]], [0.3, 0, p[0] > 0 ? -0.4 : 0.4], ext); }
  tube([0.9, FLAT, 2.2], [1.2, FLAT + 1.3, 2.5], 0.008, M.metal, ext); tube([-0.9, -FLAT, 2.2], [-1.25, -FLAT - 1.1, 2.6], 0.008, M.metal, ext);
  // 배선 다발
  for (let i = 0; i < 5; i++) {
    const k = [5, 6, 7, 2][i % 4], a = (k * Math.PI) / 4, nx = Math.cos(a), ny = Math.sin(a), u0 = (R() - 0.5) * 0.8;
    const pts = []; for (let j = 0; j <= 8; j++) { const z = -2.5 + (j * 5) / 8, u = u0 + Math.sin(j * 1.3 + i) * 0.08; pts.push(V3(nx * (FLAT + 0.02) - ny * u, ny * (FLAT + 0.02) + nx * u, z)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.014, 6), M.black, null, null, ext);
  }

  // ── 접시 안테나(등)
  const dishBase = grp(ext, [0, FLAT, 0.9]);
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 20), M.metal, [0, 0.07, 0], null, dishBase);
  const mast1 = tube([0, 0.1, 0], [0, 0.6, 0], 0.045, M.metal, dishBase);
  const dishKink = grp(dishBase, [0, 0.6, 0]);
  mesh(new THREE.SphereGeometry(0.075, 16, 12), M.darkMetal, null, null, dishKink);
  tube([0, 0, 0], [0, 0.45, 0], 0.04, M.metal, dishKink);
  const dishHead = grp(dishKink, [0, 0.45, 0]);
  const prof = []; for (let i = 0; i <= 18; i++) { const x = (i / 18) * 0.95; prof.push(new THREE.Vector2(x, x * x * 0.32)); }
  const dishM = new THREE.MeshStandardMaterial({ color: 0xe6e6e0, metalness: 0.2, roughness: 0.5, side: THREE.DoubleSide });
  const dish = mesh(new THREE.LatheGeometry(prof, 56), dishM, null, null, dishHead);
  mesh(new THREE.TorusGeometry(0.95, 0.018, 8, 56), M.metal, [0, 0.289, 0], [Math.PI / 2, 0, 0], dishHead);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; tube([Math.cos(a) * 0.9, 0.27, Math.sin(a) * 0.9], [0, 0.78, 0], 0.012, M.metal, dishHead); }
  mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.16, 16), M.darkMetal, [0, 0.76, 0], null, dishHead);

  // ── 도킹구와 귀환선(+Z)
  mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 32), M.metal, [0, 0, 2.95], [Math.PI / 2, 0, 0], ext);
  mesh(new THREE.TorusGeometry(0.66, 0.05, 10, 40), M.darkMetal, [0, 0, 3.2], null, ext);
  const capsule = grp(root, [0, 0, 3.22]);
  {
    const wp = M.whitePanel.clone(); wp.map = M.whitePanel.map.clone(); wp.map.wrapS = wp.map.wrapT = THREE.RepeatWrapping; wp.map.repeat.set(4, 1.5); wp.map.needsUpdate = true;
    const pr = [[0.0, 0], [0.5, 0], [0.56, 0.06], [0.6, 0.3], [1.28, 1.75], [1.32, 1.9], [1.32, 2.7], [1.25, 2.82], [1.0, 2.98], [0.5, 3.1], [0, 3.13]].map((p) => new THREE.Vector2(p[0], p[1]));
    const body = mesh(new THREE.LatheGeometry(pr, 64), wp, null, [Math.PI / 2, 0, 0], capsule);
    mesh(new THREE.TorusGeometry(0.58, 0.05, 10, 40), M.metal, [0, 0, 0.03], null, capsule);
    mesh(new THREE.CylinderGeometry(1.325, 1.325, 0.07, 64, 1, true), M.black, [0, 0, 1.93], [Math.PI / 2, 0, 0], capsule);
    mesh(new THREE.CylinderGeometry(1.325, 1.325, 0.05, 64, 1, true), M.black, [0, 0, 2.66], [Math.PI / 2, 0, 0], capsule);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; const w = mesh(new THREE.CircleGeometry(0.11, 24), M.glass, [Math.cos(a) * 0.93, Math.sin(a) * 0.93, 1.0], null, capsule); w.lookAt(capsule.localToWorld(V3(Math.cos(a) * 3, Math.sin(a) * 3, 0.2))); mesh(new THREE.TorusGeometry(0.115, 0.016, 8, 24), M.metal, null, null, w); }
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; const pod = mesh(rbox(0.3, 0.14, 0.5, 0.04), wp, [Math.cos(a) * 1.36, Math.sin(a) * 1.36, 2.3], [0, 0, a + Math.PI / 2], capsule); nozzle(capsule, [Math.cos(a) * 1.44, Math.sin(a) * 1.44, 2.0], [0, 0, -1]); }
    const hs = mesh(new THREE.SphereGeometry(2.4, 48, 12, 0, Math.PI * 2, 0, 0.56), M.tile, [0, 0, 0.98], [Math.PI / 2, 0, 0], capsule);
    capsule.userData.light = new THREE.PointLight(0xffffff, 0, 30, 2); capsule.userData.light.position.set(0, 1.4, 1.2); capsule.add(capsule.userData.light);
    const strobe = mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 1.36, 2.3], null, capsule); capsule.userData.strobe = strobe;
  }

  // ── 태양광 날개
  const wings = {};
  for (const s of [-1, 1]) {
    const hz = s < 0 ? -2.98 : -3.14;
    // 몸통에서 경첩까지 버팀대
    tube([s * 1.45, 0.25, -2.7], [s * 1.9, 0, hz], 0.03, M.metal, ext); tube([s * 1.45, -0.25, -2.7], [s * 1.9, 0, hz], 0.03, M.metal, ext); tube([s * FLAT, 0, -2.2], [s * 1.9, 0, hz], 0.035, M.metal, ext);
    const hinge = grp(root, [s * 1.9, 0, hz]);
    mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 20), M.darkMetal, null, null, hinge);
    const roll = grp(hinge);
    tube([0, 0, 0], [s * 0.95, 0, 0], 0.045, M.metal, roll);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 16), M.darkMetal, [s * 0.5, 0, 0], [0, 0, Math.PI / 2], roll);
    const panels = [];
    for (let i = 0; i < 5; i++) {
      const pg = grp(roll, [s * (0.95 + 0.76 + i * 1.56), 0, 0]);
      const mats = [M.metal, M.metal, M.cell, M.goldPanel, M.metal, M.metal];
      const pm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.028, 2.4), mats); pg.add(pm);
      // 뼈대와 경첩
      for (const z of [-1.2, 0, 1.2]) mesh(new THREE.BoxGeometry(1.5, 0.036, 0.03), M.metal, [0, 0, z], null, pg);
      for (const x of [-0.75, 0.75]) mesh(new THREE.BoxGeometry(0.03, 0.036, 2.4), M.metal, [x, 0, 0], null, pg);
      tube([-s * 0.81, 0, 0], [-s * 0.75, 0, 0], 0.03, M.darkMetal, pg);
      panels.push(pg);
    }
    // 번쩍임(거울 반사 순간)
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex(), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    gl.scale.setScalar(5); gl.position.set(s * 7.6, 0, 0); roll.add(gl);
    wings[s < 0 ? 'L' : 'R'] = { hinge, roll, panels, glint: gl, s };
  }

  // ── 렌즈 팔
  const arm = grp(root);
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 24), M.metal, [ARM_BASE[0], ARM_BASE[1] + 0.04, ARM_BASE[2]], null, arm);
  const j0 = mesh(new THREE.SphereGeometry(0.11, 20, 14), M.darkMetal, ARM_BASE, null, arm);
  const mkSeg = () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 16), M.white); g.add(c); const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.16, 16), M.goldSmall); c2.position.y = 0.2; g.add(c2); const c3 = c2.clone(); c3.position.y = -0.25; g.add(c3); const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.96, 6), M.black); cab.position.x = 0.064; g.add(cab); arm.add(g); return g; };
  const seg1 = mkSeg(), seg2 = mkSeg();
  const j1 = mesh(new THREE.SphereGeometry(0.095, 20, 14), M.darkMetal, null, null, arm);
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 16), M.metal, null, [0, 0, Math.PI / 2], j1);
  const head = grp(arm);
  {
    mesh(new THREE.SphereGeometry(0.085, 18, 12), M.darkMetal, null, null, head);
    const hb = grp(head, [0, 0, -0.1]);
    mesh(rbox(0.26, 0.22, 0.3, 0.04), M.white, [0, 0, -0.12], null, hb);
    mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.14, 32), M.darkMetal, [0, 0, -0.33], [Math.PI / 2, 0, 0], hb);
    mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.05, 32, 1, true), M.black, [0, 0, -0.41], [Math.PI / 2, 0, 0], hb);
    const lens = mesh(new THREE.SphereGeometry(0.16, 32, 20, 0, Math.PI * 2, 0, 0.66), M.glass, [0, 0, -0.275], [-Math.PI / 2, 0, 0], hb);
    // 렌즈 속 조리개
    mesh(new THREE.RingGeometry(0.03, 0.095, 32), new THREE.MeshStandardMaterial({ color: 0x050506, metalness: 0.6, roughness: 0.3 }), [0, 0, -0.395], [0, Math.PI, 0], hb);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x241c08, emissive: new THREE.Color(1.0, 0.72, 0.1), emissiveIntensity: 3, roughness: 0.4 });
    const ring = mesh(new THREE.TorusGeometry(0.15, 0.017, 12, 64), ringMat, [0, 0, -0.4], null, hb);
    mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 64), M.darkMetal, [0, 0, -0.385], null, hb);
    const rl = new THREE.PointLight(new THREE.Color(1, 0.8, 0.3), 0, 1.2, 2); rl.position.set(0, 0, -0.55); hb.add(rl);
    mesh(rbox(0.06, 0.05, 0.12, 0.012), M.black, [0.1, 0.14, -0.1], null, hb);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), M.glass, [-0.09, 0.12, -0.28], [Math.PI / 2, 0, 0], hb);
    head.userData = { ringMat, rl };
  }
  const tmpA = V3(), tmpB = V3(), tmpC = V3(), Y = V3(0, 1, 0), Zn = V3(0, 0, -1);
  function placeSeg(g, a, b) { tmpC.copy(b).sub(a); const L = tmpC.length(); g.position.copy(a).addScaledVector(tmpC, 0.5); g.scale.set(1, L, 1); g.quaternion.setFromUnitVectors(Y, tmpC.normalize()); }
  const B = V3(...ARM_BASE), L1 = 1.75, L2 = 1.75, E = V3(), W = V3(), pole = V3(), dir = V3();
  function setArm(h, look, ringI, poleV = [0.6, -1, -0.4]) {
    W.set(h[0], h[1], h[2]); dir.copy(W).sub(B); let d = dir.length(); if (d > L1 + L2 - 0.02) { d = L1 + L2 - 0.02; W.copy(B).addScaledVector(dir.normalize(), d); } else dir.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
    pole.set(poleV[0], poleV[1], poleV[2]); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    E.copy(B).addScaledVector(dir, a).addScaledVector(pole, hh);
    placeSeg(seg1, B, E); placeSeg(seg2, E, W); j1.position.copy(E);
    head.position.copy(W); tmpA.set(look[0] - W.x, look[1] - W.y, look[2] - W.z).normalize();
    // 머리의 위쪽을 일정하게: 세계 Y에 가깝게
    const m = new THREE.Matrix4().lookAt(W, tmpB.copy(W).add(tmpA), Y); head.quaternion.setFromRotationMatrix(m);
    head.userData.ringMat.emissiveIntensity = 0.25 + ringI * 5.5; head.userData.rl.intensity = ringI * 0.12;
  }

  // 분사구 위치(효과용)
  const thrusters = { L: [-(FLAT + 0.32), -0.55, 1.6], R: [FLAT + 0.32, -0.55, 1.6], Lf: [-(FLAT + 0.32), -0.55, -1.2], Rf: [FLAT + 0.32, -0.55, -1.2], Rdown: [FLAT + 0.12, -0.8, 1.6], Ldown: [-(FLAT + 0.12), -0.8, 1.6] };

  root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  glass.castShadow = false; glow.castShadow = false; glow.receiveShadow = false;
  

  return {
    root, ext, hull, capsule, wings, arm, head, setArm, dishKink, dishHead, glow, glass, thrusters, port,
    setWing(w, o) {
      const W_ = wings[w];
      W_.hinge.visible = !o.gone;
      W_.hinge.rotation.y = W_.s * (o.fold || 0) * Math.PI;
      W_.roll.rotation.x = o.roll || 0;
      for (let i = 0; i < 5; i++) W_.panels[i].rotation.x = o.p ? o.p[i] || 0 : 0;
      W_.glint.material.opacity = clamp(o.glint || 0); W_.glint.scale.setScalar(3 + 6 * (o.glint || 0));
      if (o.glintAt != null) W_.glint.position.x = W_.s * o.glintAt;
    },
    setDish(bent) { dishKink.rotation.set(bent * 0.55, 0, bent * 1.25); dishHead.rotation.set(bent * 0.5, 0, bent * 0.35); },
  };
}

let _gt = null;
export function glintTex() {
  if (_gt) return _gt;
  _gt = canvasTex(256, 256, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,244,214,0.8)'); gr.addColorStop(0.3, 'rgba(255,220,150,0.12)'); gr.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
    for (const a of [0, Math.PI / 2]) { g.save(); g.translate(w / 2, w / 2); g.rotate(a); const lg = g.createLinearGradient(-w / 2, 0, w / 2, 0); lg.addColorStop(0, 'rgba(255,230,180,0)'); lg.addColorStop(0.5, 'rgba(255,245,220,0.9)'); lg.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = lg; g.fillRect(-w / 2, -1.5, w, 3); g.restore(); }
  });
  return _gt;
}

// ── 꺼진 위성들
export function buildDeadSat(M, seed, big = false) {
  const r = rng(seed), g = new THREE.Group();
  const type = big ? 0 : Math.floor(r() * 3);
  if (type === 0) {
    // 원통형(몸 전체가 태양전지)
    const R0 = big ? 1.5 : 0.9 + r() * 0.4, H0 = big ? 4.2 : 2 + r() * 1.5;
    const cellM = M.cellDead.clone(); cellM.map = M.cellDead.map.clone(); cellM.map.wrapS = cellM.map.wrapT = THREE.RepeatWrapping; cellM.map.repeat.set(8, 1.5); cellM.map.needsUpdate = true;
    mesh(new THREE.CylinderGeometry(R0, R0, H0, 40, 1, true), cellM, null, null, g);
    mesh(new THREE.CylinderGeometry(R0 * 0.99, R0 * 0.99, 0.2, 40), M.dullFoil, [0, H0 / 2 - 0.05, 0], null, g);
    mesh(new THREE.CylinderGeometry(R0 * 0.99, R0 * 0.99, 0.2, 40), M.dullFoil, [0, -H0 / 2 + 0.05, 0], null, g);
    mesh(new THREE.CylinderGeometry(R0 * 1.005, R0 * 1.005, 0.25, 40, 1, true), M.dullGold, [0, 0.2, 0], null, g);
    const prof = []; for (let i = 0; i <= 14; i++) { const x = (i / 14) * R0 * 0.9; prof.push(new THREE.Vector2(x, x * x * 0.3)); }
    const d = mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshStandardMaterial({ color: 0xb9b6ac, roughness: 0.6, side: THREE.DoubleSide }), [0, H0 / 2 + 0.7, 0], [0.5, 0, 0.2], g);
    tube([0, H0 / 2, 0], [0, H0 / 2 + 0.7, 0], 0.05, M.metal, g);
    mesh(new THREE.CylinderGeometry(R0 * 0.35, R0 * 0.5, 0.5, 24, 1, true), M.darkMetal, [0, -H0 / 2 - 0.25, 0], null, g).material.side = THREE.DoubleSide;
    g.userData = { R0, H0 };
  } else {
    const bw = 1 + r() * 0.8, bh = 1.2 + r() * 1, bd = 1 + r() * 0.8;
    mesh(new THREE.BoxGeometry(bw, bh, bd), type === 1 ? M.dullGold : M.dullFoil, null, null, g);
    const n = 2 + Math.floor(r() * 3);
    for (const s of [-1, 1]) {
      if (r() < 0.2) continue;
      const tilt = (r() - 0.5) * 1.2; const wg = grp(g, [s * bw / 2, 0, 0], [tilt, 0, (r() - 0.5) * 0.2]);
      tube([0, 0, 0], [s * 0.5, 0, 0], 0.03, M.metal, wg);
      for (let i = 0; i < n; i++) { if (r() < 0.12) break; mesh(new THREE.BoxGeometry(1.1, 0.025, 1.6), [M.metal, M.metal, M.cellDead, M.dullFoil, M.metal, M.metal], [s * (0.5 + 0.57 + i * 1.14), 0, 0], [i === n - 1 && r() < 0.4 ? 0.5 : 0, 0, 0], wg); }
    }
    if (r() < 0.7) { const prof = []; for (let i = 0; i <= 12; i++) { const x = (i / 12) * 0.6; prof.push(new THREE.Vector2(x, x * x * 0.4)); } mesh(new THREE.LatheGeometry(prof, 32), new THREE.MeshStandardMaterial({ color: 0xaaa79d, roughness: 0.6, side: THREE.DoubleSide }), [0, bh / 2 + 0.3, 0], [r() - 0.5, 0, r() - 0.5], g); }
    tube([0, -bh / 2, 0], [0.2, -bh / 2 - 0.9, 0.1], 0.01, M.metal, g);
  }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
