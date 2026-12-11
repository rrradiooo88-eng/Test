// 3D diorama renderer: terrain from a tile grid, painted billboard sprites, pooled lights, effects.
'use strict';
var World = (function () {
  var R, scene, camera, W = 1, H = 1, TEX = {}, root = null, grid = null, kind = 'mine';
  var hemi, sun, carry, lightPool = [], sources = [], flickers = [], swayers = [], fx = [], time = 0;
  var cam = { x: 0, z: 0, shake: 0, zoom: 1 }, focus = { x: 0, y: 0 }, lightMul = 1;
  var BLOCK_H = { '#': 1.0, R: 1.45 }, TILT = 0.42;
  var IMAGES = ['spr_ian.webp', 'mon1.webp', 'mon2.webp', 'mon3.webp', 'boss.webp', 'npc.webp', 'obj1.webp', 'obj2.webp', 'icons.webp',
    'tex_grass.jpg', 'tex_dirt.jpg', 'tex_cobble.jpg', 'tex_cave.jpg', 'tex_cliff.jpg'];

  function init(canvas, progress) {
    R = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
    hemi = new THREE.HemisphereLight(0xa9b8e8, 0x4a3438, 0.6); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffb27a, 0.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 70; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target);
    carry = new THREE.PointLight(0xffc070, 1.6, 9, 1.5); scene.add(carry);
    for (var i = 0; i < 7; i++) { var L = new THREE.PointLight(0xffffff, 0, 6, 1.7); scene.add(L); lightPool.push(L); }
    resize(); window.addEventListener('resize', resize);
    var loader = new THREE.TextureLoader(), done = 0;
    return Promise.all(IMAGES.map(function (f) {
      return new Promise(function (res) {
        loader.load('a/' + f, function (t) {
          t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy());
          TEX[f.replace(/\.\w+$/, '')] = t; done++; progress(done / IMAGES.length); res();
        }, undefined, function () { done++; progress(done / IMAGES.length); res(); });
      });
    }));
  }
  function resize() { var c = R.domElement; W = c.clientWidth || window.innerWidth; H = c.clientHeight || window.innerHeight; R.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 44 : 32; camera.updateProjectionMatrix(); }

  /* ---------- terrain ---------- */
  function hash(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function Batch() { this.p = []; this.n = []; this.u = []; this.c = []; }
  Batch.prototype.quad = function (a, b, c, d, n, uv, col) {
    var P = [a, b, c, d], idx = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) { var k = idx[i]; this.p.push(P[k][0], P[k][1], P[k][2]); this.n.push(n[0], n[1], n[2]); this.u.push(uv[k][0], uv[k][1]); var cc = col[k]; this.c.push(cc[0], cc[1], cc[2]); }
  };
  Batch.prototype.mesh = function (mat) {
    if (!this.p.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    var m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); return m;
  };
  function texMat(name, tint) {
    var t = TEX[name].clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshLambertMaterial({ map: t, vertexColors: true, color: tint || 0xffffff, side: THREE.DoubleSide });
  }
  function isFloor(x, y) { var t = grid[y] && grid[y][x]; return !!t && t !== 'R' && t !== '#' && t !== ' '; }
  // walls on the near (camera) side of a room are cut low so they never hide the fight
  function tileH(x, y) {
    if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return -3;
    var t = grid[y][x];
    if (t === 'R' && kind === 'mine' && (isFloor(x, y - 1) || isFloor(x - 1, y - 1) || isFloor(x + 1, y - 1)) && !isFloor(x, y + 1)) return 0.32;
    return BLOCK_H[t] || 0;
  }
  function buildTerrain() {
    var mine = kind === 'mine';
    var B = { grass: new Batch(), dirt: new Batch(), cobble: new Batch(), cave: new Batch(), cliff: new Batch(), top: new Batch() };
    var TOP = { '.': 'grass', ':': 'dirt', '=': 'cobble', ',': 'cave', '#': 'grass', R: 'top' };
    var Hh = grid.length, Ww = grid[0].length, s = 3;
    for (var y = 0; y < Hh; y++) for (var x = 0; x < Ww; x++) {
      var t = grid[y][x]; if (t === ' ') continue;
      var h = tileH(x, y), x0 = x - .5, x1 = x + .5, z0 = y - .5, z1 = y + .5;
      var br = 0.88 + 0.14 * hash(x, y), col = [br, br, br];
      if (t === 'R') { // only draw wall tops that touch floor, the rest stays as dark void
        var near = false;
        for (var dy = -1; dy <= 1 && !near; dy++) for (var dx = -1; dx <= 1; dx++) { var q = (grid[y + dy] || '')[x + dx]; if (q && q !== 'R' && q !== ' ') { near = true; break; } }
        if (!near) continue;
      }
      B[TOP[t] || 'cave'].quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], [0, 1, 0], [[x0 / s, z0 / s], [x0 / s, z1 / s], [x1 / s, z1 / s], [x1 / s, z0 / s]], [col, col, col, col]);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = x + d[0], ny = y + d[1], edge = nx < 0 || ny < 0 || nx >= Ww || ny >= Hh;
        var nh = edge ? (mine ? -0.4 : -2.6) : tileH(nx, ny);
        if (!edge && grid[ny][nx] === ' ') return;
        if (nh >= h - 0.001) return;
        var cb = [.5, .46, .46], ct = [1, .97, .95], b = B.cliff, ss = 2.2;
        if (d[0] === 1) b.quad([x1, nh, z1], [x1, nh, z0], [x1, h, z0], [x1, h, z1], [1, 0, 0], [[z1 / ss, nh / ss], [z0 / ss, nh / ss], [z0 / ss, h / ss], [z1 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[0] === -1) b.quad([x0, nh, z0], [x0, nh, z1], [x0, h, z1], [x0, h, z0], [-1, 0, 0], [[z0 / ss, nh / ss], [z1 / ss, nh / ss], [z1 / ss, h / ss], [z0 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[1] === 1) b.quad([x0, nh, z1], [x1, nh, z1], [x1, h, z1], [x0, h, z1], [0, 0, 1], [[x0 / ss, nh / ss], [x1 / ss, nh / ss], [x1 / ss, h / ss], [x0 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[1] === -1) b.quad([x1, nh, z0], [x0, nh, z0], [x0, h, z0], [x1, h, z0], [0, 0, -1], [[x1 / ss, nh / ss], [x0 / ss, nh / ss], [x0 / ss, h / ss], [x1 / ss, h / ss]], [cb, cb, ct, ct]);
      });
    }
    B.grass.mesh(texMat('tex_grass')); B.dirt.mesh(texMat('tex_dirt')); B.cobble.mesh(texMat('tex_cobble'));
    B.cave.mesh(texMat('tex_cave', 0xb8c2d8)); B.cliff.mesh(texMat('tex_cliff', mine ? 0x737c94 : 0xffffff));
    B.top.mesh(texMat('tex_cave', 0x2e3446));
  }

  /* ---------- sprites ---------- */
  // a painted billboard; h = world height of the tallest frame in `frames`
  function Sprite(atlas, frames, h, opts) {
    opts = opts || {};
    var tex = TEX[atlas], g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    var mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opts.glow || 0.3 });
    var m = new THREE.Mesh(g, mat); m.castShadow = !opts.noShadow;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
    m.rotation.x = -TILT * (opts.tilt === undefined ? 1 : opts.tilt);
    var maxH = 0; (frames || ATLAS[atlas].map(function (_, i) { return i; })).forEach(function (f) { maxH = Math.max(maxH, ATLAS[atlas][f][3]); });
    this.mesh = m; this.atlas = atlas; this.k = h / maxH; this.flip = false; this.frame = -1; this.sx = 1; this.sy = 1; this.baseGlow = opts.glow || 0.3;
    root.add(m);
    if (opts.xray) {
      var xm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: 0xffc46a, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, alphaTest: 0.3, side: THREE.DoubleSide }));
      xm.renderOrder = 20; m.add(xm); this.xray = xm;
    }
  }
  Sprite.prototype.set = function (frame, flip) {
    var f = ATLAS[this.atlas][frame], img = TEX[this.atlas].image;
    if (frame !== this.frame) {
      var u0 = f[0] / img.width, u1 = (f[0] + f[2]) / img.width, v1 = 1 - f[1] / img.height, v0 = 1 - (f[1] + f[3]) / img.height;
      var uv = this.mesh.geometry.attributes.uv; uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true;
      this.frame = frame; this.fw = f[2] * this.k; this.fh = f[3] * this.k;
    }
    this.flip = !!flip;
    this.mesh.scale.set(this.fw * (this.flip ? -1 : 1) * this.sx, this.fh * this.sy, 1);
  };
  Sprite.prototype.at = function (x, y, z) { this.mesh.position.set(x, y, z); };
  Sprite.prototype.tint = function (hex, k) { this.mesh.material.emissive.set(hex); this.mesh.material.emissiveIntensity = k; };
  Sprite.prototype.untint = function () { this.mesh.material.emissive.set(0xffffff); this.mesh.material.emissiveIntensity = this.baseGlow; };
  Sprite.prototype.color = function (hex) { this.mesh.material.color.set(hex); };
  Sprite.prototype.remove = function () { root.remove(this.mesh); };
  Sprite.prototype.visible = function (v) { this.mesh.visible = v; };

  var texCache = {};
  function canvasTex(key, draw, size) {
    if (texCache[key]) return texCache[key];
    var c = document.createElement('canvas'); c.width = c.height = size || 64; draw(c.getContext('2d'), c.width);
    var t = new THREE.CanvasTexture(c); texCache[key] = t; return t;
  }
  function radial(stops) { return function (x, s) { var g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); stops.forEach(function (st) { g.addColorStop(st[0], st[1]); }); x.fillStyle = g; x.fillRect(0, 0, s, s); }; }
  function glowTex() { return canvasTex('glow', radial([[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']])); }
  function shadowBlob(size) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.62), new THREE.MeshBasicMaterial({ map: canvasTex('shadow', radial([[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']])), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; root.add(m); return m;
  }
  function groundGlow(color, size, op) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: canvasTex('gring', radial([[0, 'rgba(255,255,255,.18)'], [.55, 'rgba(255,255,255,.12)'], [.78, 'rgba(255,255,255,.95)'], [.86, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]), 128), color: color, transparent: true, opacity: op || .7, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; root.add(m); return m;
  }
  function glow(color, size, op, normal) {
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: color, transparent: true, opacity: op === undefined ? .6 : op, blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(size, size, 1); root.add(s); return s;
  }

  /* ---------- lights ---------- */
  function addLight(color, intensity, dist, x, y, h, opt) { var s = { color: new THREE.Color(color), i: intensity, d: dist, x: x, y: y, h: h || 1, k: 1, calm: opt && opt.calm, ph: Math.random() * 9 }; sources.push(s); return s; }
  function removeLight(s) { var i = sources.indexOf(s); if (i >= 0) sources.splice(i, 1); }
  function updateLights() {
    var fx_ = focus.x, fy = focus.y;
    sources.forEach(function (s) { s.dd = (s.x - fx_) * (s.x - fx_) + (s.y - fy) * (s.y - fy) - s.i * 4; });
    var list = sources.slice().sort(function (a, b) { return a.dd - b.dd; });
    lightPool.forEach(function (L, i) {
      var s = list[i];
      if (!s) { L.intensity = 0; return; }
      var k = s.calm ? 1 + Math.sin(time * 1.6 + s.ph) * 0.1 : 1 + Math.sin(time * 9 + s.ph) * 0.07 + Math.sin(time * 23 + s.ph * 2) * 0.05;
      L.color.copy(s.color); L.intensity = s.i * k * s.k; L.distance = s.d; L.position.set(s.x, s.h, s.y + 0.3);
    });
  }

  /* ---------- objects (props) ---------- */
  var OBJ = {
    cottage: { a: 'obj1', f: 0, h: 3.0 }, shop: { a: 'obj1', f: 1, h: 3.4 }, well: { a: 'obj1', f: 3, h: 1.9 }, oak: { a: 'obj1', f: 4, h: 3.2, sway: .04 },
    pine: { a: 'obj1', f: 5, h: 3.4, sway: .03 }, bush: { a: 'obj1', f: 6, h: 1.0 }, rock: { a: 'obj1', f: 7, h: 0.9 }, fence: { a: 'obj1', f: 8, h: 0.8 },
    lamp: { a: 'obj1', f: 9, h: 2.0, light: [0xffb35a, 2.2, 7, 1.5] }, crates: { a: 'obj1', f: 10, h: 1.2 }, sign: { a: 'obj1', f: 11, h: 1.3 },
    arch: { a: 'obj2', f: 0, h: 3.0, tilt: .8 }, crystal: { a: 'obj2', f: 1, h: 1.3, light: [0x7cc8ff, 2.0, 6, 0.8], calm: 1 }, stalag: { a: 'obj2', f: 2, h: 1.6 },
    cart: { a: 'obj2', f: 3, h: 1.1 }, chest: { a: 'obj2', f: 4, h: 0.9 }, chestOpen: { a: 'obj2', f: 5, h: 1.05 }, fire: { a: 'obj2', f: 6, h: 0.9, light: [0xff9440, 2.6, 8, 0.7] },
    stall: { a: 'obj2', f: 7, h: 1.9 }, grass: { a: 'obj2', f: 8, h: 0.75, sway: .04 }, shroom: { a: 'obj2', f: 9, h: 0.8, light: [0x6fb4ff, 1.2, 4, 0.5], calm: 1 },
    beam: { a: 'obj2', f: 10, h: 1.7 }, save: { a: 'obj2', f: 11, h: 1.5, light: [0x9fe6ff, 2.0, 6, 1.1], calm: 1 }
  };
  function prop(type, x, y, opts) {
    var d = OBJ[type]; opts = opts || {};
    var s = new Sprite(d.a, [d.f], d.h * (opts.scale || 1), { tilt: d.tilt || (d.h > 2.5 ? 0.75 : 1), noShadow: opts.noShadow });
    s.set(d.f, !!opts.flip); s.at(x, Math.max(0, tileH(Math.round(x), Math.round(y))), y + 0.3);
    var o = { type: type, x: x, y: y, spr: s };
    if (d.sway) swayers.push({ s: s, a: d.sway, ph: hash(x, y) * 6 });
    if (d.light) { o.light = addLight(d.light[0], d.light[1], d.light[2], x, y, d.light[3], { calm: d.calm }); o.glow = glow(d.light[0], 1.1, .5); o.glow.position.set(x, d.light[3], y + 0.45); }
    return o;
  }
  function removeProp(o) { o.spr.remove(); if (o.light) removeLight(o.light); if (o.glow) root.remove(o.glow); }

  /* ---------- effects ---------- */
  var slashTex = function () {
    return canvasTex('slash', function (x, s) {
      x.translate(s / 2, s / 2);
      for (var i = 0; i < 26; i++) {
        var a0 = -1.25 + i * 0.1, r = s * 0.46;
        x.strokeStyle = 'rgba(255,' + (200 + i * 2) + ',' + (120 + i * 4) + ',' + (0.05 + i * 0.035) + ')';
        x.lineWidth = 2 + i * 0.5; x.beginPath(); x.arc(0, 0, r - i * 0.6, a0, a0 + 0.12); x.stroke();
      }
      x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, s * 0.44, -1.25, 1.35); x.stroke();
    }, 256);
  };
  function groundMesh(tex, size, color, additive) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, color: color || 0xffffff, transparent: true, depthWrite: false, blending: additive === false ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; root.add(m); return m;
  }
  function slash(x, y, ang, r, color) {
    var m = groundMesh(slashTex(), r * 2.2, color || 0xffe2a8); m.position.set(x, 0.55, y); m.rotation.z = -ang + 0.05;
    fx.push({ m: m, t: 0, d: 0.2, up: function (k) { m.material.opacity = 1 - k; m.scale.setScalar(0.85 + k * 0.3); m.rotation.z -= 0.06; } });
  }
  function whirl(x, y, r) {
    var m = groundMesh(slashTex(), r * 2.2, 0xfff0c8); m.position.set(x, 0.5, y);
    var m2 = groundMesh(slashTex(), r * 2.2, 0xffb070); m2.position.set(x, 0.45, y); m2.rotation.z = Math.PI;
    fx.push({ m: m, t: 0, d: 0.32, up: function (k) { m.rotation.z += 0.5; m2.rotation.z += 0.5; m.material.opacity = m2.material.opacity = 1 - k; } , extra: m2 });
  }
  function ring(x, y, r, color, dur, y0) {
    var tex = canvasTex('ring', radial([[0, 'rgba(255,255,255,0)'], [.72, 'rgba(255,255,255,0)'], [.86, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]), 128);
    var m = groundMesh(tex, 1, color); m.position.set(x, y0 || 0.08, y);
    fx.push({ m: m, t: 0, d: dur || 0.4, up: function (k) { m.scale.setScalar(0.2 + r * 2 * k); m.material.opacity = 1 - k * k; } });
  }
  // a fading ground decal that warns of an incoming attack
  function telegraph(x, y, r, dur, cone) {
    var key = cone ? 'cone' : 'circle';
    var tex = canvasTex(key, function (c, s) {
      c.translate(s / 2, s / 2);
      if (cone) { c.fillStyle = 'rgba(255,60,40,.38)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, s / 2 - 2, -0.55, 0.55); c.closePath(); c.fill(); c.strokeStyle = 'rgba(255,120,90,.9)'; c.lineWidth = 3; c.stroke(); }
      else { c.fillStyle = 'rgba(255,60,40,.3)'; c.beginPath(); c.arc(0, 0, s / 2 - 3, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,120,90,.9)'; c.lineWidth = 4; c.stroke(); }
    }, 128);
    var m = groundMesh(tex, r * 2, 0xffffff, false); m.position.set(x, 0.04, y);
    var o = { m: m, t: 0, d: dur, up: function (k) { m.material.opacity = 0.5 + 0.5 * Math.sin(k * 20); } };
    fx.push(o); return m;
  }
  function decal(x, y, r, color, dur) { // poison clouds, fire patches
    var m = groundMesh(glowTex(), r * 2.4, color); m.position.set(x, 0.06, y);
    fx.push({ m: m, t: 0, d: dur, up: function (k) { m.material.opacity = (k < 0.1 ? k * 10 : k > 0.8 ? (1 - k) * 5 : 1) * 0.8; m.rotation.z += 0.01; } });
  }
  function orb(color, size, normal) { return glow(color, size, 1, normal); }
  function drop(o) { root.remove(o); }
  function beam(x, y, color) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex('beam', function (c, s) { var g = c.createLinearGradient(0, 0, s, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); var g2 = c.createLinearGradient(0, 0, 0, s); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, s, s); }), color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, 1.2, y); m.rotation.x = -0.4; root.add(m); return m;
  }
  function iconSprite(icon, x, y, size) {
    var s = new Sprite('icons', [icon], size || 0.55, { noShadow: true, glow: 0.6 }); s.set(icon, false); s.at(x, 0.05, y); return s;
  }

  // particles: one additive point cloud, recycled
  var P = null, PN = 900, pd = [], pi = 0;
  function makeParticles() {
    var g = new THREE.BufferGeometry(), pos = new Float32Array(PN * 3), col = new Float32Array(PN * 3);
    for (var i = 0; i < PN; i++) { pos[i * 3 + 1] = -99; pd.push({ l: 0 }); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    P = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    P.frustumCulled = false;
  }
  function sparks(x, y, h, color, n, speed, life, grav) {
    var c = new THREE.Color(color);
    for (var i = 0; i < n; i++) {
      var p = pd[pi]; pi = (pi + 1) % PN;
      var a = Math.random() * 6.283, e = Math.random() * 1.2 - 0.2, sp = speed * (0.4 + Math.random() * 0.8);
      p.x = x; p.y = h; p.z = y; p.vx = Math.cos(a) * Math.cos(e) * sp; p.vz = Math.sin(a) * Math.cos(e) * sp; p.vy = Math.sin(e) * sp + speed * 0.3;
      p.l = p.L = life * (0.6 + Math.random() * 0.6); p.r = c.r; p.g = c.g; p.b = c.b; p.grav = grav === undefined ? 6 : grav;
    }
  }
  function updateParticles(dt) {
    var pos = P.geometry.attributes.position, col = P.geometry.attributes.color;
    for (var i = 0; i < PN; i++) {
      var p = pd[i];
      if (p.l <= 0) { if (pos.array[i * 3 + 1] !== -99) { pos.array[i * 3 + 1] = -99; } continue; }
      p.l -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      var k = Math.max(0, p.l / p.L);
      pos.array[i * 3] = p.x; pos.array[i * 3 + 1] = p.y; pos.array[i * 3 + 2] = p.z;
      col.array[i * 3] = p.r * k; col.array[i * 3 + 1] = p.g * k; col.array[i * 3 + 2] = p.b * k;
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
  // drifting dust motes in the lantern light
  var motes = null, moteData = [];
  function makeMotes(n, color) {
    var g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); moteData = [];
    for (var i = 0; i < n; i++) moteData.push({ x: (Math.random() - .5) * 26, z: (Math.random() - .5) * 20, y: 0.3 + Math.random() * 2, ph: Math.random() * 9, sp: .2 + Math.random() * .4 });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    motes = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: glowTex(), color: color, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending }));
    motes.frustumCulled = false; root.add(motes);
  }

  /* ---------- building a level ---------- */
  function build(g, k, opt) {
    if (root) { scene.remove(root); root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); }
    root = new THREE.Group(); scene.add(root);
    sources = []; swayers = []; fx = []; grid = g; kind = k;
    if (!P) makeParticles(); root.add(P); pd.forEach(function (p) { p.l = 0; });
    var mine = k === 'mine';
    var sky = mine ? [0x020308, 0x080b14] : [0x1d2846, 0x6a4a66];
    var cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; var x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#' + new THREE.Color(sky[0]).getHexString()); gr.addColorStop(1, '#' + new THREE.Color(sky[1]).getHexString()); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    var st = new THREE.CanvasTexture(cv); st.encoding = THREE.sRGBEncoding; scene.background = st;
    scene.fog = mine ? new THREE.Fog(0x04060c, 11, 26) : new THREE.Fog(0x232c48, 16, 40);
    if (mine) { hemi.color.set(0x55688f); hemi.groundColor.set(0x16141c); hemi.intensity = 0.34 * (opt && opt.dim || 1); sun.intensity = 0.08; sun.castShadow = false; carry.intensity = 2.1; carry.distance = 9.5; }
    else { hemi.color.set(0x98a6d8); hemi.groundColor.set(0x3a2a34); hemi.intensity = 0.5; sun.intensity = 0.65; sun.color.set(0x9fb0ff); sun.castShadow = true; carry.intensity = 1.0; carry.distance = 6; }
    buildTerrain();
    makeMotes(mine ? 50 : 30, mine ? 0x9fd8ff : 0xfff0a0);
  }

  /* ---------- per frame ---------- */
  function update(dt, target, lightRadius) {
    if (!target || !root) return;
    time += dt;
    focus.x = target.x; focus.y = target.y;
    updateLights(); updateParticles(dt);
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.t += dt; var k = Math.min(1, f.t / f.d); f.up(k);
      if (k >= 1) { root.remove(f.m); if (f.extra) root.remove(f.extra); fx.splice(i, 1); }
    }
    swayers.forEach(function (s) { s.s.mesh.rotation.z = Math.sin(time * 1.3 + s.ph) * s.a; });
    if (motes) {
      var p = motes.geometry.attributes.position;
      for (var j = 0; j < moteData.length; j++) { var q = moteData[j]; p.setXYZ(j, target.x + q.x + Math.sin(time * q.sp + q.ph) * 1.2, q.y + Math.sin(time * q.sp * 1.7 + q.ph) * .3, target.y + q.z + Math.cos(time * q.sp * .8 + q.ph) * 1.2); }
      p.needsUpdate = true;
    }
    var kk = 1 - Math.exp(-dt * 7);
    cam.x += (target.x - cam.x) * kk; cam.z += (target.y - cam.z) * kk;
    var sx = 0, sy = 0; if (cam.shake > 0.01) { sx = (Math.random() - .5) * cam.shake; sy = (Math.random() - .5) * cam.shake; cam.shake *= Math.exp(-dt * 9); }
    var dist = (W < H ? 15 : 13.5) * cam.zoom;
    camera.position.set(cam.x + sx, 0.4 + dist * 0.74 + sy, cam.z + dist * 0.67); camera.lookAt(cam.x + sx, 0.4 + sy, cam.z - 0.3);
    sun.position.set(cam.x - 12, 16, cam.z + 6); sun.target.position.set(cam.x, 0, cam.z);
    carry.distance = 9.5 * (lightRadius || 1); carry.position.set(target.x + 0.25, 1.4, target.y + 0.5);
  }
  function render() { if (root) R.render(scene, camera); }
  var v3 = null;
  function project(x, h, y) { if (!v3) v3 = new THREE.Vector3(); v3.set(x, h, y).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, on: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }; }
  var ray = null, plane = null;
  function toGround(sx, sy) {
    if (!ray) { ray = new THREE.Raycaster(); plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); }
    ray.setFromCamera({ x: sx / W * 2 - 1, y: -(sy / H) * 2 + 1 }, camera);
    var p = new THREE.Vector3(); if (!ray.ray.intersectPlane(plane, p)) return null; return { x: p.x, y: p.z };
  }
  function shake(v) { cam.shake = Math.max(cam.shake, v); }
  function snap(x, y) { cam.x = x; cam.z = y; }

  return {
    init: init, build: build, toGround: toGround, update: update, render: render, project: project, shake: shake, snap: snap, tileH: tileH,
    Sprite: Sprite, prop: prop, removeProp: removeProp, shadowBlob: shadowBlob, glow: glow, groundGlow: groundGlow, orb: orb, drop: drop, beam: beam, iconSprite: iconSprite,
    addLight: addLight, removeLight: removeLight, slash: slash, whirl: whirl, ring: ring, telegraph: telegraph, decal: decal, sparks: sparks,
    get time() { return time; }, get root() { return root; }, cam: cam, OBJ: OBJ
  };
})();
