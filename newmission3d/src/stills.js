// 장면별 대표 화면
import * as THREE from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { buildSpace } from './space.js';
import { buildRenderer } from './render.js';
import { buildMaterials, buildSat, buildDeadSat } from './sat.js';
import { buildRoom, GRILLE } from './room.js';
import { buildPlant, buildDrone, buildProps, buildHuman } from './life.js';
import { V3 } from './util.js';

await document.fonts.load('bold 40px Pretendard', '꿀벌'); await document.fonts.load('40px Pretendard', '꿀벌');
const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.02, 3000);
const RR = buildRenderer(document.getElementById('c')); const space = buildSpace(RR.renderer);
RR.init(space.scene, space.cam, scene, cam);
const bokeh = new BokehPass(scene, cam, { focus: 1, aperture: 0.0, maxblur: 0.012 }); bokeh.enabled = false;
const gtao = new GTAOPass(scene, cam, innerWidth, innerHeight); gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.2, scale: 1.3, samples: 16 }); gtao.blendIntensity = 1;
RR.composer.insertPass(gtao, 2); RR.composer.insertPass(bokeh, 3);
const shine = new THREE.SpotLight(0xe9f0ff, 0, 9, 0.95, 1, 1.2); shine.castShadow = true; shine.shadow.mapSize.set(1024, 1024); shine.shadow.camera.near = 0.2; shine.shadow.camera.far = 8; shine.shadow.bias = -0.002; shine.shadow.radius = 8;
RR.resize(innerWidth, innerHeight, 1);
const M = buildMaterials(); const sat = buildSat(M); scene.add(sat.root);
const room = buildRoom(M, RR.renderer); sat.root.add(room.group);
const plant = buildPlant(room); const drone = buildDrone(room); const props = buildProps(room, plant);
const man = buildHuman(room.roomEnv, false); room.group.add(man.root);
const sunL = new THREE.DirectionalLight(0xfff6ea, 6); scene.add(sunL); scene.add(sunL.target);
sunL.castShadow = true; sunL.shadow.mapSize.set(4096, 4096); const sc = sunL.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 80; sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.02;
const earthFill = new THREE.DirectionalLight(0x9fc4ff, 0.35); scene.add(earthFill);
sat.root.add(shine); sat.root.add(shine.target); shine.position.set(0, 0.05, -3.25); shine.target.position.set(0, -0.1, 2);
const dead = []; for (let i = 0; i < 9; i++) { const d = buildDeadSat(M, 100 + i, i === 0); d.visible = false; scene.add(d); dead.push(d); }

const C = { THREE, scene, cam, space, sat, room, plant, drone, props, man, sunL, earthFill, RR, bokeh, dead, GRILLE };
function base(o = {}) {
  const sun = V3(...(o.sun || [0.6, 0.6, 0.3])).normalize(), ed = V3(...(o.earth || [0, 0, -1])).normalize();
  cam.fov = o.fov || 35; cam.position.set(...o.cam); cam.up.set(0, 1, 0); cam.lookAt(...o.look); if (o.roll) cam.rotateZ(o.roll); cam.updateProjectionMatrix();
  space.cam.fov = cam.fov; space.cam.updateProjectionMatrix(); space.cam.quaternion.copy(cam.quaternion);
  space.set(sun, ed, o.dist || 6.6, o.spin ?? 2.0, o.earthGain ?? 1, o.starGain ?? 1);
  sunL.position.copy(sun).multiplyScalar(40); sunL.intensity = o.sunI ?? 6; earthFill.position.copy(ed).multiplyScalar(40); earthFill.intensity = o.fill ?? 0.35;
  scene.environment = space.spaceEnv(JSON.stringify([o.sun, o.earth, o.dist, o.spin]));
  RR.renderer.toneMappingExposure = o.exp ?? 1.2;
  const int = !!o.int; sat.glow.visible = !int; sat.glow.material.color.setScalar(o.glow ?? 0.9);
  room.setLights(o.lights ?? (int ? 1 : 0));
  room.setGold(0, [0, 0, 0], 0.1);
  sat.setWing('L', o.wingL || {}); sat.setWing('R', o.wingR || {});
  sat.setArm(o.armh || [0.55, -3.7, -3.3], o.arml || [0.55, -3.7, -30], o.ring ?? 0.6); sat.setDish(o.dish || 0);
  sat.capsule.visible = o.capsule !== false; sat.root.rotation.set(0, 0, 0); sat.root.position.set(0, 0, 0);
  plant.set({ stage: 'none' }); drone.set([-0.5, -0.6, -2.1], [0, 0, 0], { vis: false }); props.set({}); man.set(null);
  room.pwBtnM.emissiveIntensity = 3; room.pwL.intensity = 0.25; room.radLedM.emissiveIntensity = 4; room.radL.intensity = 0.15; room.scrLight.intensity = 0.3;
  room.bagRoll.visible = true; room.bagFlat.visible = false; room.lint.visible = true; room.frost.material.opacity = 0;
  shine.intensity = o.shine ?? 0; gtao.enabled = !!int;
  bokeh.enabled = !!o.dof; if (o.dof) { bokeh.uniforms.focus.value = o.dof[0]; bokeh.uniforms.aperture.value = o.dof[1]; bokeh.uniforms.maxblur.value = o.dof[2] || 0.012; }
  RR.bloom.strength = o.bloom ?? 0.28;
  for (const d of dead) d.visible = false;
  room.setScreen('chk', (g, w, h) => { g.fillStyle = '#0b1016'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fd0ff'; g.font = 'bold 54px Pretendard'; g.fillText('귀환 체크리스트', 48, 100); g.font = '40px Pretendard'; const it = ['짐 싸기', '침낭 묶기', '라디오 끄기', '난방 끄기', '보조 유닛 거치', '꿀벌1호 끄기']; it.forEach((s, i) => { g.fillStyle = i < 2 ? '#56708a' : '#e6eef6'; g.fillText((i < 2 ? '☑ ' : '☐ ') + s, 60, 220 + i * 110); }); });
}
const tree = (o) => plant.set(Object.assign({ stage: 'tree', scale: 1, leaves: 1 }, o));
const off = () => { room.pwBtnM.emissiveIntensity = 0; room.pwL.intensity = 0; room.radLedM.emissiveIntensity = 0; room.radL.intensity = 0; room.scrLight.intensity = 0; room.setScreen('off', (g, w, h) => { g.fillStyle = '#020203'; g.fillRect(0, 0, w, h); }); };
const STILLS = {
  eclipse() { base({ cam: [3.5, 1.2, 15], look: [1.2, 0.2, -3], fov: 24, sun: [0.165, 0.035, -1], earth: [0.02, 0.01, -1], dist: 5.2, exp: 1.5, sunI: 5, fill: 0.02, glow: 1.2, wingL: { roll: -1.25 }, wingR: { roll: -1.25 }, bloom: 0.5 }); },
  ext_hero() { base({ cam: [6, 2, 12], look: [0, 0, -2], fov: 24, sun: [0.9, 0.3, 0.25], earth: [-0.25, 0.05, -0.97], exp: 1.25, glow: 0.8 }); },
  ext_peek() { base({ cam: [-2.6, 0.5, -6.2], look: [0.2, 0, -2.9], fov: 30, sun: [-0.8, 0.45, -0.4], earth: [0.5, -0.2, 0.84], exp: 1.2, armh: [0.25, -0.1, -3.75], arml: [0, 0.1, 0], ring: 1, glow: 1.4, wingL: { roll: 0.4 }, wingR: { roll: 0.4 } }); },
  int_wide() { base({ int: true, cam: [0.4, 0.05, 2.05], look: [0, -0.05, -2.3], fov: 50, sun: [0.7, 0.6, 0.35], dist: 3.2, armh: [0.25, -0.1, -3.75], arml: [0, 0.1, 0], ring: 0.9, lights: 0.3, shine: 22, exp: 1.2 }); drone.set([-0.5, -0.62, -2.1], [0, 0, 0], {}); props.set({ brush: { p: [-1.02, 0.3, -0.72], r: [0, Math.PI / 2, 0.1] } }); },
  int_window() { base({ int: true, cam: [-0.55, 0.25, -0.9], look: [0.12, 0.05, -2.3], fov: 38, sun: [0.7, 0.6, 0.35], dist: 3.2, armh: [0.2, -0.05, -3.6], arml: [-0.3, 0.2, 0], ring: 1, lights: 0.22, shine: 8, exp: 1.2 }); },
  sprout() { base({ int: true, cam: [0.3, -0.9, -0.6], look: [0.13, -1.035, -0.85], fov: 20, sun: [0.7, 0.6, 0.35], dist: 3.2, lights: 0.1, shine: 2, exp: 1.1, dof: [0.34, 0.00012, 0.015] }); plant.set({ stage: 'sprout', open: 1, scale: 1.6 }); room.setGold(16, [0.16, -1.05, -0.86], 0.1, 0.03); },
  tree_bloom() { base({ int: true, cam: [0.7, 0.1, 1.9], look: [-0.1, 0.25, -1.2], fov: 44, sun: [0.7, 0.6, 0.35], dist: 3.2, armh: [0.3, 0.1, -3.7], arml: [0, 0.2, 0], ring: 1, lights: 0.05, shine: 3, exp: 1.2 }); tree({ leaves: 0.1, blossoms: 7 }); room.setGold(150, [0.05, 0.1, -0.4], 0.9, 0.1); room.bagRoll.visible = false; },
  blossom() { base({ int: true, cam: [0, 0, 0], look: [0, 0, -1], fov: 22, sun: [0.7, 0.6, 0.35], dist: 3.2, lights: 0.05, shine: 4, exp: 1.2 }); tree({ leaves: 0.06, blossoms: 7 }); room.group.updateMatrixWorld(true); const f = plant.flowerPos(0); cam.position.set(f.x + 0.09, f.y + 0.03, f.z - 0.26); cam.lookAt(f.x, f.y, f.z); space.cam.quaternion.copy(cam.quaternion); bokeh.enabled = true; bokeh.uniforms.focus.value = 0.27; bokeh.uniforms.aperture.value = 0.0002; bokeh.uniforms.maxblur.value = 0.015; room.setGold(60, [f.x, f.y, f.z], 0.5, 0.04); room.bagRoll.visible = false; },
  tree_final() { base({ int: true, cam: [0.3, -0.1, 2.05], look: [0, 0.1, -1.5], fov: 46, sun: [0.7, 0.6, 0.35], dist: 3.2, armh: [0.3, 0.0, -3.7], arml: [0, 0.2, 0], ring: 0, lights: 0, shine: 3, exp: 1.25 }); tree({ leaves: 1, scale: 1.08, fruit: true }); room.setGold(260, [0.05, 0.0, -0.2], 1.15, 0.12); room.bagRoll.visible = false; off(); },
  peach() { base({ int: true, cam: [0, 0, 0], look: [0, 0, -1], fov: 24, sun: [0.7, 0.6, 0.35], dist: 3.2, lights: 0, shine: 3, exp: 1.2 }); tree({ leaves: 0.45, scale: 1.0, fruit: true }); room.group.updateMatrixWorld(true); const f = plant.fork(); cam.position.set(f.x + 0.14, f.y + 0.02, f.z - 0.4); cam.lookAt(f.x, f.y - 0.04, f.z); space.cam.quaternion.copy(cam.quaternion); bokeh.enabled = true; bokeh.uniforms.focus.value = 0.42; bokeh.uniforms.aperture.value = 0.00018; bokeh.uniforms.maxblur.value = 0.015; room.setGold(70, [f.x, f.y, f.z], 0.7, 0.04); room.bagRoll.visible = false; off(); },
};
window.STILLS = STILLS; window.C = C; window.base = base;
const run = (name) => { (STILLS[name] || STILLS.int_wide)(); };
run(new URLSearchParams(location.search).get('s'));
window.__goto = (s) => run(s);
window.__frame = () => { RR.composer.render(); }; window.__frame(); window.__ready = true;
