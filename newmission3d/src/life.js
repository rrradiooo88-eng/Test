// 드론, 나무(싹→나무→꽃→열매), 사람, 작은 소품
import * as THREE from 'three';
import { rng, canvasTex, mesh, grp, V3, rbox, fbm, clamp, lerp, crumpleHeight, normalFromHeight } from './util.js';
import { tube } from './sat.js';
import { GRILLE, label } from './room.js';

// 굵기가 변하는 가지
function limb(pts, radii, radial = 7) {
  const n = pts.length, pos = [], nor = [], uv = [], idx = [];
  let up = V3(0, 0, 1); const t = V3(), b = V3(), nn = V3();
  for (let i = 0; i < n; i++) {
    t.copy(pts[Math.min(i + 1, n - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    b.crossVectors(t, up); if (b.lengthSq() < 1e-6) b.set(1, 0, 0); b.normalize(); up.crossVectors(b, t).normalize();
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2; nn.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      pos.push(pts[i].x + nn.x * radii[i], pts[i].y + nn.y * radii[i], pts[i].z + nn.z * radii[i]); nor.push(nn.x, nn.y, nn.z); uv.push(j / radial, i * 0.35);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, c = a + radial + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  return { pos, nor, uv, idx };
}
function mergeLimbs(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g of list) { for (const v of g.pos) pos.push(v); for (const v of g.nor) nor.push(v); for (const v of g.uv) uv.push(v); for (const v of g.idx) idx.push(v + off); off += g.pos.length / 3; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  return geo;
}
function leafGeo(len = 0.1, wid = 0.028) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i) + 0.5; // v: 0 자루 ~ 1 끝
    const w = Math.sin(Math.PI * Math.pow(v, 0.8)) * (1 - v * 0.25);
    const fold = Math.abs(u) * 0.35 * wid; const curl = -v * v * len * 0.22;
    p.setXYZ(i, u * wid * w, v * len, fold + curl);
  }
  g.computeVertexNormals(); return g;
}
function blossomGeo() {
  const parts = []; const col = [];
  const petal = new THREE.CircleGeometry(1, 10); const pp = petal.attributes.position;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2; const m = new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(0, 0.011, 0)).multiply(new THREE.Matrix4().makeRotationX(-0.45)).multiply(new THREE.Matrix4().makeScale(0.0085, 0.011, 0.01));
    const g = petal.clone().applyMatrix4(m); parts.push(g); for (let i = 0; i < pp.count; i++) { const r = Math.hypot(pp.getX(i), pp.getY(i)); col.push(1.0, 0.62 + 0.2 * r, 0.72 + 0.14 * r); }
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, rr = 0.002 + (k % 3) * 0.0012; const g = new THREE.CylinderGeometry(0.0004, 0.0004, 0.009, 4); g.rotateX(Math.PI / 2 - 0.35); g.rotateZ(a); g.translate(Math.cos(a + 1.57) * rr, Math.sin(a + 1.57) * rr, 0.0045);
    parts.push(g); for (let i = 0; i < g.attributes.position.count; i++) col.push(1.0, 0.85, 0.2);
    const tip = new THREE.SphereGeometry(0.0009, 5, 4); tip.translate(Math.cos(a + 1.57) * rr * 2.3, Math.sin(a + 1.57) * rr * 2.3, 0.0088); parts.push(tip); for (let i = 0; i < tip.attributes.position.count; i++) col.push(1.0, 0.8, 0.1);
  }
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g of parts) { const gi = g.index ? g : g; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off); off += p.count; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

export function buildPlant(roomApi) {
  const im = roomApi.im; const root = grp(roomApi.group, GRILLE);
  const barkN = normalFromHeight(crumpleHeight(256, 9, 5), 256, 256, 2.5, [2, 6]);
  const bark = im(new THREE.MeshStandardMaterial({ color: 0x7a5a44, roughness: 0.92, normalMap: barkN }));
  const greenStem = im(new THREE.MeshStandardMaterial({ color: 0x6f9a3a, roughness: 0.7 }));
  const leafTex = canvasTex(128, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#3f7a26'); gr.addColorStop(0.5, '#5c9c34'); gr.addColorStop(1, '#3f7a26'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,220,130,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.lineWidth = 1; g.strokeStyle = 'rgba(180,215,120,0.45)'; for (let y = 20; y < h; y += 26) { g.beginPath(); g.moveTo(w / 2, y + 22); g.lineTo(4, y - 14); g.stroke(); g.beginPath(); g.moveTo(w / 2, y + 22); g.lineTo(w - 4, y - 14); g.stroke(); } });
  const leafM = im(new THREE.MeshPhysicalMaterial({ map: leafTex, side: THREE.DoubleSide, roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0.6, 0.8, 0.3), emissive: new THREE.Color(0.08, 0.16, 0.02), emissiveIntensity: 0.25 }));
  const whiteRoot = im(new THREE.MeshStandardMaterial({ color: 0xe9e3d2, roughness: 0.6 }));

  // ── 새싹(떡잎 두 장)
  const sprout = grp(root, [0.03, -0.03, 0.05]);
  { const pts = [V3(0, 0, 0), V3(0.002, 0.012, 0.001), V3(0.0, 0.026, -0.002), V3(-0.001, 0.036, -0.004)]; const g = mergeLimbs([limb(pts, [0.0022, 0.002, 0.0018, 0.0016], 6)]); mesh(g, greenStem, null, null, sprout);
    const rg = []; const r = rng(3); for (let i = 0; i < 7; i++) { const a = r() * 6.28; const p = [V3(0, 0, 0)]; let x = 0, z = 0; for (let j = 1; j <= 6; j++) { x += Math.cos(a + (r() - 0.5)) * 0.014; z += Math.sin(a + (r() - 0.5)) * 0.014; p.push(V3(x, -0.004 - 0.002 * j + (j % 2) * 0.004, z)); } rg.push(limb(p, p.map((_, j) => 0.0014 * (1 - j / 8)), 5)); } mesh(mergeLimbs(rg), whiteRoot, null, null, sprout); }
  const cotG = new THREE.SphereGeometry(1, 28, 20); { const p = cotG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const taper = 1 - 0.28 * y; p.setXYZ(i, x * 0.0078 * taper, y * 0.0125, z * 0.0016 + (x * x) * 0.0022 - Math.exp(-x * x * 60) * 0.0006 * (z > 0 ? 1 : 0)); } cotG.computeVertexNormals(); } cotG.translate(0, 0.0125, 0);
  const cotM = im(new THREE.MeshPhysicalMaterial({ color: 0x77b838, roughness: 0.45, sheen: 0.5, sheenColor: new THREE.Color(0.7, 0.9, 0.4), emissive: new THREE.Color(0.1, 0.22, 0.03), emissiveIntensity: 0.3 }));
  const cots = [grp(sprout, [-0.001, 0.036, -0.004]), grp(sprout, [-0.001, 0.036, -0.004])];
  mesh(cotG, cotM, null, null, cots[0]); mesh(cotG, cotM, null, null, cots[1]);

  // ── 어린 나무
  const sap = grp(root, [0.03, -0.03, 0.05]);
  { const pts = []; for (let i = 0; i <= 10; i++) pts.push(V3(Math.sin(i * 0.5) * 0.012, i * 0.045, -i * i * 0.0018)); mesh(mergeLimbs([limb(pts, pts.map((_, i) => 0.008 * (1 - i / 14)), 7)]), bark, null, null, sap);
    const lg = leafGeo(0.085, 0.024); const im2 = new THREE.InstancedMesh(lg, leafM, 14); const d = new THREE.Object3D(); const r = rng(9);
    for (let i = 0; i < 14; i++) { const k = 3 + (i * 7) / 14; const p = pts[Math.floor(k)]; d.position.copy(p); d.rotation.set(-1.0 - r() * 0.5, i * 2.4, 0, 'YXZ'); d.scale.setScalar(0.7 + r() * 0.5); d.updateMatrix(); im2.setMatrixAt(i, d.matrix); }
    im2.castShadow = true; sap.add(im2); }

  // ── 큰 나무
  const tree = grp(root, [0.03, -0.03, 0.05]);
  const limbs = [], leafSpots = [], tips = [];
  const R = rng(1234);
  const B = { x0: -0.95 - GRILLE[0], x1: 0.9 - GRILLE[0], y1: 1.92, z0: -1.25, z1: 2.3 };
  function grow(start, dir, len, rad, depth) {
    const segs = 6, pts = [start.clone()], radii = [rad]; const d = dir.clone(); const p = start.clone();
    const bend = V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.5);
    for (let i = 1; i <= segs; i++) {
      d.addScaledVector(bend, 0.12).add(V3((R() - 0.5) * 0.18, (R() - 0.5) * 0.18, (R() - 0.5) * 0.18));
      // 방 안에 머물도록
      if (p.x < B.x0 + 0.15) d.x += 0.35; if (p.x > B.x1 - 0.15) d.x -= 0.35; if (p.y > B.y1 - 0.2) d.y -= 0.4; if (p.y < 0.25 && depth > 0) d.y += 0.3; if (p.z < B.z0 + 0.15) d.z += 0.35; if (p.z > B.z1 - 0.2) d.z -= 0.35;
      d.normalize(); p.addScaledVector(d, len / segs); pts.push(p.clone()); radii.push(rad * (1 - (i / segs) * 0.42));
      if (depth >= 1 && i >= 2) leafSpots.push({ p: p.clone(), d: d.clone(), depth });
    }
    limbs.push(limb(pts, radii, depth === 0 ? 10 : 7));
    if (depth >= 4 || rad < 0.0035) { tips.push({ p: p.clone(), d: d.clone() }); return; }
    const n = depth === 0 ? 4 : 2 + (R() < 0.7 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const nd = d.clone().add(V3(R() - 0.5, (R() - 0.5) * 0.8 + 0.12, R() - 0.5).multiplyScalar(depth === 0 ? 1.5 : 1.25)).normalize();
      grow(p.clone(), nd, len * (0.62 + R() * 0.2), radii[segs] * (0.6 + R() * 0.12), depth + 1);
    }
    if (depth <= 2 && R() < 0.7) { const mid = pts[3]; const nd = d.clone().add(V3(R() - 0.5, R() - 0.3, R() - 0.5).multiplyScalar(1.6)).normalize(); grow(mid.clone(), nd, len * 0.55, radii[3] * 0.5, depth + 2); }
  }
  grow(V3(0, 0, 0), V3(-0.06, 1, -0.1).normalize(), 0.72, 0.048, 0);
  const treeMesh = mesh(mergeLimbs(limbs), bark, null, null, tree); treeMesh.castShadow = true; treeMesh.receiveShadow = true;
  // 뿌리: 바닥을 기어 창살과 벽 패널 틈으로
  { const rl = []; const r = rng(77);
    const targets = [[0.2, 0, 0.2], [-0.25, 0, 0.15], [0.1, 0, -0.3], [-0.2, 0, -0.2], [0.95 - GRILLE[0] + 0.1, 0.32, 0.5], [0.95 - GRILLE[0] + 0.12, 0.25, 0.78], [0.97 - GRILLE[0] + 0.1, 0.4, 0.62], [-0.5, 0, 0.6], [0.5, 0, -0.5]];
    for (const tg of targets) { const pts = [V3(0, 0.03, 0)]; for (let j = 1; j <= 8; j++) { const t = j / 8; pts.push(V3(tg[0] * t + Math.sin(j * 1.7 + tg[0] * 9) * 0.03, 0.03 * (1 - t) + tg[1] * t * t + (j % 2) * 0.008 + 0.01, tg[2] * t + Math.cos(j * 1.3 + tg[2] * 7) * 0.03)); } rl.push(limb(pts, pts.map((_, j) => 0.026 * (1 - j / 10) + 0.004), 7)); }
    const rm = mesh(mergeLimbs(rl), bark, null, null, tree); rm.castShadow = true; }
  // 잎
  const LN = 5200; const leaves = new THREE.InstancedMesh(leafGeo(0.125, 0.036), leafM, LN); leaves.castShadow = true; leaves.receiveShadow = true;
  { const d = new THREE.Object3D(); const c = new THREE.Color(); const order = []; for (let i = 0; i < LN; i++) order.push(leafSpots[Math.floor(R() * leafSpots.length)]);
    for (let i = 0; i < LN; i++) { const s = order[i]; d.position.copy(s.p).add(V3((R() - 0.5) * 0.1, (R() - 0.5) * 0.1, (R() - 0.5) * 0.1)); const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), s.d.clone().add(V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.7)).normalize()); d.quaternion.copy(q); d.rotateY(R() * 6.28); d.scale.setScalar(0.75 + R() * 0.6); d.updateMatrix(); leaves.setMatrixAt(i, d.matrix); c.setHSL(0.27 + R() * 0.05, 0.55 + R() * 0.2, 0.42 + R() * 0.16); leaves.setColorAt(i, c); } }
  tree.add(leaves);
  // 꽃: 남는 순서(0번이 마지막까지 남는 꽃 — 칫솔이 꽂히는 갈래 옆)
  tips.sort((a, b) => (a.p.z + a.p.y * 0.3) - (b.p.z + b.p.y * 0.3)); // 창 쪽 가지부터
  const hero = tips.filter((t) => t.p.y > 0.75 && t.p.y < 1.35 && Math.abs(t.p.x) < 0.5).slice(0, 12);
  const flowerSpots = (hero.length >= 7 ? hero : tips).slice(0, 7);
  const blossoms = new THREE.InstancedMesh(blossomGeo(), im(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: new THREE.Color(0.25, 0.1, 0.14), emissiveIntensity: 0.35 })), 7);
  { const d = new THREE.Object3D(); flowerSpots.forEach((s, i) => { d.position.copy(s.p); d.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(s.d.x * 0.4, 0.2, -1).normalize()); d.scale.setScalar(3.0); d.updateMatrix(); blossoms.setMatrixAt(i, d.matrix); }); }
  blossoms.castShadow = true; tree.add(blossoms);
  const fs0 = flowerSpots[0], fs1 = flowerSpots[1];
  const bud = mesh(new THREE.SphereGeometry(0.006, 10, 8), cotM, [fs0.p.x, fs0.p.y, fs0.p.z], null, tree); bud.scale.set(0.8, 1.5, 0.8);
  const fruitM = im(new THREE.MeshPhysicalMaterial({ color: 0xc9281c, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
  const fruitTex = canvasTex(256, 256, (g, w) => { const gr = g.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#b3161a'); gr.addColorStop(0.5, '#d43a1c'); gr.addColorStop(0.85, '#e8a22a'); g.fillStyle = gr; g.fillRect(0, 0, w, w); const r = rng(4); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,${180 + r() * 60},90,${r() * 0.12})`; g.beginPath(); g.arc(r() * w, r() * w, 1 + r() * 2.5, 0, 6.3); g.fill(); } });
  fruitM.map = fruitTex; fruitM.color.set(0xffffff);
  const mkFruit = () => { const g = new THREE.SphereGeometry(0.032, 28, 20); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const cleft = 1 - 0.07 * Math.exp(-Math.pow(Math.atan2(z, x) / 0.25, 2)); const dim = 1 - 0.18 * Math.exp(-Math.pow((y - 0.032) / 0.008, 2)); p.setXYZ(i, x * cleft, y * dim * 0.96, z * cleft); } g.computeVertexNormals(); const f = new THREE.Mesh(g, fruitM); f.castShadow = true; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0015, 0.012, 6), bark); st.position.y = 0.032; f.add(st); return f; };
  const fruit = mkFruit(); fruit.position.set(fs0.p.x, fs0.p.y - 0.04, fs0.p.z); tree.add(fruit);
  // 줄기에 두른 침낭
  const wrap = mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.5, 20, 6), roomApi.bagRoll.children[0].material, [-0.03, 0.36, -0.05], [0.1, 0, 0.06], tree);
  { const p = wrap.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + fbm(p.getY(i) * 9, Math.atan2(p.getZ(i), p.getX(i)) * 2, 2, 3) * 0.25; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } wrap.geometry.computeVertexNormals(); }

  const forkLocal = fs0.p.clone().add(V3(0.02, -0.03, 0.03));
  const d0 = new THREE.Object3D();
  const api = {
    root, sprout, sap, tree, leaves, blossoms, bud, fruit, wrap, mkFruit, flowerSpots, LN,
    // 방 좌표로 본 자리들
    flowerPos(i) { return tree.localToWorld(flowerSpots[i].p.clone()); },
    forkLocal, fork() { return tree.localToWorld(forkLocal.clone()); },
    set(o) {
      sprout.visible = o.stage === 'sprout'; sap.visible = o.stage === 'sap'; tree.visible = o.stage === 'tree';
      if (sprout.visible) { const op = o.open ?? 1; cots[0].rotation.set(0, 0, lerp(0.12, 1.25, op)); cots[1].rotation.set(0, 0, -lerp(0.12, 1.25, op)); sprout.scale.setScalar(o.scale ?? 1); sprout.rotation.set(o.lean ? o.lean[0] : 0, 0, o.lean ? o.lean[1] : 0); }
      if (sap.visible) { sap.scale.setScalar(o.scale ?? 1); }
      if (tree.visible) {
        tree.scale.setScalar(o.scale ?? 1); leaves.count = Math.round(LN * clamp(o.leaves ?? 1)); leaves.visible = leaves.count > 0;
        blossoms.count = o.blossoms ?? 0; blossoms.visible = blossoms.count > 0; bud.visible = !!o.bud; fruit.visible = !!o.fruit; wrap.visible = !!o.wrap;
      }
    },
  };
  return api;
}

// ── 드론(보조 유닛)
export function buildDrone(roomApi) {
  const im = roomApi.im; const d = new THREE.Group(); roomApi.group.add(d);
  const body = im(new THREE.MeshStandardMaterial({ color: 0x8c9096, metalness: 0.35, roughness: 0.5 }));
  const dk = im(new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.5, roughness: 0.45 }));
  mesh(rbox(0.11, 0.05, 0.13, 0.018), body, null, null, d);
  const lb = label('보조 유닛', 0.075, 0.02, { bg: '#8c9096', fg: '#15161a', border: false, size: 0.8, px: 256 }); lb.position.set(0.0556, 0, 0); lb.rotation.y = Math.PI / 2; d.add(lb); im(lb.material);
  const lb2 = lb.clone(); lb2.position.x = -0.0556; lb2.rotation.y = -Math.PI / 2; d.add(lb2);
  // 등 태양광 패널
  const cell = canvasTex(128, 128, (g, w) => { g.fillStyle = '#070a12'; g.fillRect(0, 0, w, w); g.strokeStyle = '#59606e'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo((i * w) / 4, 0); g.lineTo((i * w) / 4, w); g.stroke(); g.beginPath(); g.moveTo(0, (i * w) / 4); g.lineTo(w, (i * w) / 4); g.stroke(); } });
  mesh(new THREE.BoxGeometry(0.085, 0.004, 0.095), im(new THREE.MeshPhysicalMaterial({ map: cell, roughness: 0.15, clearcoat: 1, metalness: 0.3 })), [0, 0.028, 0.008], null, d);
  // 덕트 팬 넷
  for (const [x, z] of [[-0.075, -0.05], [0.075, -0.05], [-0.075, 0.055], [0.075, 0.055]]) { const f = grp(d, [x, 0, z]); mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 22), dk, null, [Math.PI / 2, 0, 0], f); mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.002, 16), im(new THREE.MeshStandardMaterial({ color: 0x333, transparent: true, opacity: 0.35 })), null, null, f); mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.014, 8), dk, null, null, f); tube([0, 0, 0], [-x * 0.55, 0, -z * 0.3], 0.004, dk, f); }
  // 앞 카메라와 불빛
  mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.022, 20), dk, [0, 0, -0.072], [Math.PI / 2, 0, 0], d);
  mesh(new THREE.SphereGeometry(0.018, 16, 12, 0, 6.3, 0, 1.0), new THREE.MeshPhysicalMaterial({ color: 0x06080c, roughness: 0.03, clearcoat: 1, envMap: roomApi.roomEnv }), [0, 0, -0.07], [-Math.PI / 2, 0, 0], d);
  const ledM = new THREE.MeshStandardMaterial({ color: 0x112211, emissive: new THREE.Color(0.75, 1, 0.8), emissiveIntensity: 2 });
  mesh(new THREE.SphereGeometry(0.004, 8, 6), ledM, [0.03, 0.012, -0.066], null, d);
  const lamp = new THREE.SpotLight(0xf4f8ff, 0, 3, 0.4, 0.5, 1.5); lamp.position.set(0, 0, -0.07); d.add(lamp); lamp.target.position.set(0, 0, -1); d.add(lamp.target);
  const lampM = new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xffffff, emissiveIntensity: 0 }); mesh(new THREE.CircleGeometry(0.006, 10), lampM, [-0.03, 0.012, -0.0655], [0, Math.PI, 0], d);
  // 아래 집게(물건을 무는 곳)
  const jaw = grp(d, [0, -0.03, -0.055]);
  mesh(rbox(0.008, 0.02, 0.03, 0.003), dk, [-0.012, -0.008, -0.01], [0, 0, 0.2], jaw); mesh(rbox(0.008, 0.02, 0.03, 0.003), dk, [0.012, -0.008, -0.01], [0, 0, -0.2], jaw);
  d.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  const M4 = new THREE.Matrix4(), tgt = V3(), up = V3(0, 1, 0);
  return { g: d, jaw, lamp, lampM, ledM,
    set(p, look, o = {}) { d.position.set(p[0], p[1], p[2]); tgt.set(look[0], look[1], look[2]); M4.lookAt(d.position, tgt, up); d.quaternion.setFromRotationMatrix(M4); if (o.roll) d.rotateZ(o.roll); lamp.intensity = (o.lamp || 0) * 8; lampM.emissiveIntensity = (o.lamp || 0) * 8; ledM.emissiveIntensity = o.led ?? 2; d.visible = o.vis !== false; },
  };
}

// ── 작은 소품: 칫솔, 씨, 천도복숭아, 옷가방
export function buildProps(roomApi, plant) {
  const im = roomApi.im, G = roomApi.group;
  const brush = grp(G);
  const hm = im(new THREE.MeshPhysicalMaterial({ color: 0x2f9d8f, roughness: 0.3, clearcoat: 0.6 }));
  mesh(rbox(0.011, 0.15, 0.006, 0.0028), hm, [0, 0, 0], null, brush); mesh(rbox(0.012, 0.03, 0.006, 0.0028), hm, [0, 0.088, 0], null, brush);
  const brM = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.8 }); im(brM);
  { const r = rng(6); const pos = [], idx = []; let o = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) { const x = (i - 1.5) * 0.0026, y = 0.077 + j * 0.0028; const dx = (i - 1.5) * 0.0019 + (r() - 0.5) * 0.002, dy = (j - 4) * 0.0009 + (r() - 0.5) * 0.002; const g = new THREE.CylinderGeometry(0.0007, 0.0009, 0.011, 4); g.translate(0, 0.0055, 0); g.rotateX(Math.PI / 2); g.applyMatrix4(new THREE.Matrix4().makeRotationY(dx * 110).multiply(new THREE.Matrix4().makeRotationX(-dy * 110))); g.translate(x, y, 0.003); const p = g.attributes.position; for (let k = 0; k < p.count; k++) pos.push(p.getX(k), p.getY(k), p.getZ(k)); for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + o); o += p.count; } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals(); mesh(bg, brM, null, null, brush); }
  brush.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  const seed = mesh(new THREE.SphereGeometry(0.011, 14, 10), im(new THREE.MeshStandardMaterial({ color: 0x6e4526, roughness: 0.85, normalMap: normalFromHeight(crumpleHeight(128, 8, 3), 128, 128, 4) })), null, null, G); seed.scale.set(0.75, 1.15, 0.55); seed.castShadow = true;
  const peach = plant.mkFruit(); G.add(peach);
  const duffel = grp(G);
  { const m = im(new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.9, normalMap: roomApi.bagRoll.children[0].material.normalMap, normalScale: new THREE.Vector2(0.4, 0.4) })); const c = mesh(new THREE.CapsuleGeometry(0.15, 0.36, 8, 20), m, null, [0, 0, Math.PI / 2], duffel); c.scale.set(1, 1, 0.85); mesh(new THREE.TorusGeometry(0.09, 0.008, 6, 20, Math.PI), roomApi.strap.children[0].material, [0, 0.14, 0], null, duffel); mesh(new THREE.BoxGeometry(0.4, 0.004, 0.012), im(new THREE.MeshStandardMaterial({ color: 0x111, roughness: 0.6 })), [0, 0.128, 0.02], null, duffel);
    const cloth = mesh(new THREE.SphereGeometry(0.07, 12, 10), im(new THREE.MeshStandardMaterial({ color: 0x8a9bb0, roughness: 1 })), [0.05, 0.13, 0], null, duffel); cloth.scale.set(1.3, 0.5, 0.9); duffel.userData.cloth = cloth; }
  duffel.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  const place = (o, s) => { o.visible = !!s; if (!s) return; o.position.set(s.p[0], s.p[1], s.p[2]); if (s.r) o.rotation.set(s.r[0], s.r[1], s.r[2]); if (s.s) o.scale.setScalar(s.s); };
  return { brush, brM, seed, peach, duffel,
    set(st) { place(brush, st.brush); if (st.brush) brM.color.set(st.brush.pollen ? 0xf0c93a : 0xf2f0e8); if (st.seed) { seed.visible = true; seed.position.set(...st.seed.p); seed.rotation.set(st.seed.spin || 0, (st.seed.spin || 0) * 0.7, 0); } else seed.visible = false; place(peach, st.peach); place(duffel, st.duffel); },
  };
}

// ── 사람(해준). suit=true면 우주복
export function buildHuman(roomEnv, suit = false) {
  const root = new THREE.Group();
  const mats = [];
  const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); if (roomEnv) m.envMap = roomEnv; mats.push(m); return m; };
  const clothN = normalFromHeight(crumpleHeight(256, 10, 21), 256, 256, 1.6, [3, 3]);
  const cloth = mk(suit ? { color: 0xd8d8d2, roughness: 0.85, normalMap: clothN, normalScale: new THREE.Vector2(0.9, 0.9) } : { color: 0x27324a, roughness: 0.9, normalMap: clothN, normalScale: new THREE.Vector2(0.6, 0.6) });
  const cloth2 = mk(suit ? { color: 0xbfc0ba, roughness: 0.8 } : { color: 0x1c2333, roughness: 0.9 });
  const skin = mk({ color: 0xc0906f, roughness: 0.62 });
  const hair = mk({ color: 0x0f0e0d, roughness: 0.55 });
  const k = suit ? 1.32 : 1;
  const cap = (r, len, mat, parent, pos) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat); m.position.set(...pos); m.castShadow = true; parent.add(m); return m; };
  const J = {};
  J.pelvis = grp(root);
  { const m = cap(0.125 * k, 0.1, cloth, J.pelvis, [0, 0, 0]); m.scale.set(1.25, 1, 0.9); m.rotation.z = Math.PI / 2; }
  J.spine = grp(J.pelvis, [0, 0.08, 0]);
  { const m = cap(0.15 * k, 0.26, cloth, J.spine, [0, 0.23, 0]); m.scale.set(1.18, 1, 0.78); }
  { const m = cap(0.1 * k, 0.2, cloth, J.spine, [0, 0.43, 0]); m.rotation.z = Math.PI / 2; m.scale.set(1, 1, 0.95); }
  J.neck = grp(J.spine, [0, 0.52, 0]);
  cap(0.05, 0.06, suit ? cloth2 : skin, J.neck, [0, 0.03, 0]);
  J.head = grp(J.neck, [0, 0.09, 0]);
  const headG = grp(J.head);
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.098, 28, 22), skin); h.scale.set(0.9, 1.14, 1.0); h.position.set(0, 0.09, 0.005); h.castShadow = true; headG.add(h);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), skin); jaw.scale.set(0.95, 0.8, 0.95); jaw.position.set(0, 0.03, 0.025); headG.add(jaw);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.104, 28, 22, 0, Math.PI * 2, 0, 1.75), hair); hr.scale.set(0.93, 1.13, 1.04); hr.position.set(0, 0.098, -0.008); hr.rotation.x = -0.32; hr.castShadow = true; headG.add(hr);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), skin); nose.scale.set(0.8, 1.3, 1.1); nose.position.set(0, 0.075, 0.098); headG.add(nose);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.09, 4, 8), skin); brow.rotation.z = Math.PI / 2; brow.position.set(0, 0.105, 0.082); headG.add(brow);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skin); e.scale.set(0.4, 1, 0.75); e.position.set(s * 0.09, 0.085, 0.0); headG.add(e);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), mk({ color: 0x0c0a09, roughness: 0.2 })); eye.scale.set(1.5, 0.7, 0.5); eye.position.set(s * 0.034, 0.092, 0.088); headG.add(eye); } }
  let helmet = null, visor = null;
  if (suit) {
    helmet = grp(J.head, [0, 0.09, 0]);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 36, 26), mk({ color: 0xdcdcd6, roughness: 0.5 })); sh.castShadow = true; helmet.add(sh);
    visor = new THREE.Mesh(new THREE.SphereGeometry(0.172, 36, 26, 0, Math.PI * 2, 0, 1.25), new THREE.MeshPhysicalMaterial({ color: 0x1a130a, metalness: 1, roughness: 0.06, envMap: roomEnv, envMapIntensity: 2.2, clearcoat: 1 })); visor.rotation.x = Math.PI / 2 - 0.12; visor.scale.set(0.93, 0.93, 0.98); visor.position.z = 0.006; helmet.add(visor);
    const ringN = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 10, 32), mk({ color: 0x9a9da0, metalness: 0.9, roughness: 0.35 })); ringN.rotation.x = Math.PI / 2; ringN.position.y = -0.12; helmet.add(ringN);
    const pack = new THREE.Mesh(rbox(0.36, 0.5, 0.17, 0.04), cloth2); pack.position.set(0, 0.3, -0.2); pack.castShadow = true; J.spine.add(pack);
    const chest = new THREE.Mesh(rbox(0.2, 0.14, 0.07, 0.02), cloth2); chest.position.set(0, 0.3, 0.17); J.spine.add(chest);
  }
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R';
    const sh = (J['sh' + S] = grp(J.spine, [s * 0.2 * (suit ? 1.12 : 1), 0.43, 0]));
    cap(0.05 * k, 0.24, cloth, sh, [0, -0.15, 0]);
    const el = (J['el' + S] = grp(sh, [0, -0.3, 0]));
    cap(0.042 * k, 0.2, cloth, el, [0, -0.125, 0]);
    const hand = (J['hand' + S] = grp(el, [0, -0.27, 0]));
    const hm = suit ? cloth2 : skin; const hk = suit ? 1.25 : 1;
    const palm = new THREE.Mesh(rbox(0.075 * hk, 0.085 * hk, 0.026 * hk, 0.011), hm); palm.position.y = -0.04; palm.castShadow = true; hand.add(palm);
    const fingers = [];
    for (let f = 0; f < 4; f++) { const fg = grp(hand, [(f - 1.5) * 0.019 * hk * -s, -0.085 * hk, 0]); const a = cap(0.0085 * hk, 0.028, hm, fg, [0, -0.02, 0]); const f2 = grp(fg, [0, -0.042, 0]); cap(0.0078 * hk, 0.024, hm, f2, [0, -0.018, 0]); fingers.push([fg, f2]); }
    const th = grp(hand, [-s * 0.04 * hk, -0.03, 0.008], [0, 0, -s * 0.8]); cap(0.0095 * hk, 0.03, hm, th, [0, -0.02, 0]);
    hand.userData.fingers = fingers;
    const hip = (J['hip' + S] = grp(J.pelvis, [s * 0.095, -0.05, 0]));
    cap(0.072 * k, 0.32, cloth, hip, [0, -0.21, 0]);
    const kn = (J['kn' + S] = grp(hip, [0, -0.44, 0]));
    cap(0.055 * k, 0.32, cloth, kn, [0, -0.2, 0]);
    const ft = new THREE.Mesh(rbox(0.09 * k, 0.07 * k, 0.24 * k, 0.03), suit ? cloth2 : mk({ color: 0xd9d9d4, roughness: 0.8 })); ft.position.set(0, -0.43, 0.06); ft.castShadow = true; kn.add(ft);
  }
  const names = ['spine', 'neck', 'head', 'shL', 'elL', 'handL', 'shR', 'elR', 'handR', 'hipL', 'knL', 'hipR', 'knR'];
  return { root, J, mats, helmet, visor, headG,
    // pose: {p:[x,y,z], r:[x,y,z], 관절이름:[x,y,z], curlL, curlR, idxR(검지만 펴기)}
    set(pose) {
      if (!pose) { root.visible = false; return; } root.visible = true;
      root.position.set(...pose.p); root.rotation.set(...(pose.r || [0, 0, 0]), 'YXZ');
      for (const n of names) { const a = pose[n] || [0, 0, 0]; J[n].rotation.set(a[0], a[1], a[2]); }
      for (const S of ['L', 'R']) { const c = pose['curl' + S] ?? 0.5; J['hand' + S].userData.fingers.forEach((f, i) => { const cc = S === 'R' && pose.idxR != null && i === 0 ? pose.idxR : c; f[0].rotation.x = cc * 1.3; f[1].rotation.x = cc * 1.5; }); }
      if (helmet) { helmet.visible = pose.helmet !== false; }
    },
  };
}
export function poseMix(a, b, t) {
  const o = {}; const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const x = a[k], y = b[k]; if (Array.isArray(x) || Array.isArray(y)) { const xa = x || [0, 0, 0], ya = y || [0, 0, 0]; o[k] = xa.map((v, i) => lerp(v, ya[i], t)); } else if (typeof x === 'number' || typeof y === 'number') o[k] = lerp(x ?? 0.5, y ?? 0.5, t); else o[k] = t < 0.5 ? x : y; }
  return o;
}
