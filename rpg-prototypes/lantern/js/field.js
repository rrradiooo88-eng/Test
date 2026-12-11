// 3D diorama field: terrain from tile grids, painted billboard sprites, lantern lights, grid movement.
'use strict';
var Field = (function () {
  var R, scene, camera, W = 1, H = 1, TEX = {}, IMG = {}, root = null, map = null, mapId = '';
  var hemi, sun, carry, waterMats = [], swayers = [], flickers = [], fireflies = null, ffData = [];
  var player = null, followers = [], npcs = [], objs = [], blocked = {}, onStep = null, onBump = null;
  var cam = { x: 0, z: 0, shake: 0 }, time = 0, towerLit = false;
  var BLOCK_H = { '#': 1.0, R: 1.7 }, WATER_Y = -0.28, TILT = 0.38;

  /* ---------- loading ---------- */
  var IMAGES = ['spr_ian.webp', 'spr_sena.webp', 'spr_rumi.webp', 'npc.webp', 'obj1.webp', 'obj2.webp', 'boss.webp',
    'tex_grass.jpg', 'tex_dirt.jpg', 'tex_cobble.jpg', 'tex_cave.jpg', 'tex_cliff.jpg', 'tex_water.jpg'];
  function init(canvas, progress) {
    R = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
    hemi = new THREE.HemisphereLight(0xa9b8e8, 0x4a3438, 0.6); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffb27a, 0.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 80; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target);
    carry = new THREE.PointLight(0xffc070, 1.2, 6.5, 1.6); scene.add(carry);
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
  function resize() { var c = R.domElement; W = c.clientWidth || window.innerWidth; H = c.clientHeight || window.innerHeight; R.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 40 : 30; camera.updateProjectionMatrix(); }

  /* ---------- terrain ---------- */
  function hash(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function Batch() { this.p = []; this.n = []; this.u = []; this.c = []; }
  Batch.prototype.quad = function (a, b, c, d, n, uv, col) {
    var P = [a, b, c, d], idx = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) { var k = idx[i]; this.p.push(P[k][0], P[k][1], P[k][2]); this.n.push(n[0], n[1], n[2]); this.u.push(uv[k][0], uv[k][1]); var cc = col[k]; this.c.push(cc[0], cc[1], cc[2]); }
  };
  Batch.prototype.mesh = function (mat, recv) {
    if (!this.p.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    var m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !recv; root.add(m); return m;
  };
  function texMat(name, rep, tint) {
    var t = TEX[name].clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshLambertMaterial({ map: t, vertexColors: true, color: tint || 0xffffff, side: THREE.DoubleSide });
  }
  function tileH(x, y) { if (y < 0 || x < 0 || y >= map.g.length || x >= map.g[0].length) return -3; var t = map.g[y][x]; return BLOCK_H[t] || (t === '~' ? WATER_Y : 0); }
  function wx(x) { return x - map.g[0].length / 2 + 0.5; }
  function wz(y) { return y - map.g.length / 2 + 0.5; }
  function buildTerrain() {
    var cave = map.light === 'cave';
    var B = { grass: new Batch(), dirt: new Batch(), cobble: new Batch(), cave: new Batch(), cliff: new Batch(), top: new Batch(), bed: new Batch() }, water = new Batch();
    var TOP = { '.': 'grass', ':': 'dirt', '=': 'cobble', ',': 'cave', '#': 'grass', R: 'top', '~': 'bed' };
    var Hh = map.g.length, Ww = map.g[0].length, s = 3;
    for (var y = 0; y < Hh; y++) for (var x = 0; x < Ww; x++) {
      var t = map.g[y][x], h = tileH(x, y), x0 = wx(x) - .5, x1 = x0 + 1, z0 = wz(y) - .5, z1 = z0 + 1;
      var br = 0.9 + 0.12 * hash(x, y), col = [br, br, br];
      if (t === '#') col = [br * 1.02, br * 1.05, br * .95];
      if (t === '~') { var bh = h - 0.22; B.bed.quad([x0, bh, z0], [x0, bh, z1], [x1, bh, z1], [x1, bh, z0], [0, 1, 0], [[x0 / s, z0 / s], [x0 / s, z1 / s], [x1 / s, z1 / s], [x1 / s, z0 / s]], [[.5, .45, .4], [.5, .45, .4], [.5, .45, .4], [.5, .45, .4]]);
        water.quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], [0, 1, 0], [[x0 / 4, z0 / 4], [x0 / 4, z1 / 4], [x1 / 4, z1 / 4], [x1 / 4, z0 / 4]], [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]]);
      } else {
        var bt = B[TOP[t]];
        bt.quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], [0, 1, 0], [[x0 / s, z0 / s], [x0 / s, z1 / s], [x1 / s, z1 / s], [x1 / s, z0 / s]], [col, col, col, col]);
      }
      // walls toward lower neighbours (and the island skirt at the map edge)
      var top = t === '~' ? h - 0.22 : h;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = x + d[0], ny = y + d[1], edge = nx < 0 || ny < 0 || nx >= Ww || ny >= Hh;
        var nh = edge ? (cave ? -0.6 : -2.6) : (map.g[ny][nx] === '~' ? WATER_Y - 0.22 : tileH(nx, ny));
        if (nh >= top - 0.001) return;
        if (t === '~' && !edge) return;
        var cb = [.55, .5, .5], ct = [1, .97, .95], b = B.cliff, ss = 2.2;
        if (d[0] === 1) b.quad([x1, nh, z1], [x1, nh, z0], [x1, top, z0], [x1, top, z1], [1, 0, 0], [[z1 / ss, nh / ss], [z0 / ss, nh / ss], [z0 / ss, top / ss], [z1 / ss, top / ss]], [cb, cb, ct, ct]);
        if (d[0] === -1) b.quad([x0, nh, z0], [x0, nh, z1], [x0, top, z1], [x0, top, z0], [-1, 0, 0], [[z0 / ss, nh / ss], [z1 / ss, nh / ss], [z1 / ss, top / ss], [z0 / ss, top / ss]], [cb, cb, ct, ct]);
        if (d[1] === 1) b.quad([x0, nh, z1], [x1, nh, z1], [x1, top, z1], [x0, top, z1], [0, 0, 1], [[x0 / ss, nh / ss], [x1 / ss, nh / ss], [x1 / ss, top / ss], [x0 / ss, top / ss]], [cb, cb, ct, ct]);
        if (d[1] === -1) b.quad([x1, nh, z0], [x0, nh, z0], [x0, top, z0], [x1, top, z0], [0, 0, -1], [[x1 / ss, nh / ss], [x0 / ss, nh / ss], [x0 / ss, top / ss], [x1 / ss, top / ss]], [cb, cb, ct, ct]);
      });
    }
    B.grass.mesh(texMat('tex_grass')); B.dirt.mesh(texMat('tex_dirt')); B.cobble.mesh(texMat('tex_cobble'));
    B.cave.mesh(texMat('tex_cave', 1, 0xc8d2e6)); B.cliff.mesh(texMat('tex_cliff', 1, cave ? 0x6f7890 : 0xffffff));
    B.top.mesh(texMat('tex_cave', 1, 0x3c4458)); B.bed.mesh(texMat('tex_dirt', 1, 0x7a8f8a), true);
    var wt = TEX.tex_water.clone(); wt.needsUpdate = true; wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    var wm = new THREE.MeshPhongMaterial({ map: wt, transparent: true, opacity: 0.82, shininess: 60, specular: 0x334455, vertexColors: true });
    var w = water.mesh(wm, true); if (w) { w.renderOrder = -1; waterMats.push(wt); }
  }

  /* ---------- sprites ---------- */
  var ATL_MAXH = {};
  function atlasMaxH(a) { if (!ATL_MAXH[a]) ATL_MAXH[a] = Math.max.apply(null, ATLAS[a].map(function (f) { return f[3]; })); return ATL_MAXH[a]; }
  function Sprite(atlas, worldH, opts) {
    opts = opts || {};
    var tex = TEX[atlas], g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    var mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opts.glow || 0.32 });
    var m = new THREE.Mesh(g, mat); m.castShadow = !opts.noShadow; m.receiveShadow = false;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
    m.rotation.x = -TILT * (opts.tilt === undefined ? 1 : opts.tilt);
    this.mesh = m; this.atlas = atlas; this.k = worldH / atlasMaxH(atlas); this.flip = false; this.frame = -1; this.sx = 1; this.sy = 1;
    root.add(m);
  }
  Sprite.prototype.set = function (frame, flip) {
    var a = ATLAS[this.atlas], f = a[frame], img = TEX[this.atlas].image;
    if (frame !== this.frame) {
      var u0 = f[0] / img.width, u1 = (f[0] + f[2]) / img.width, v1 = 1 - f[1] / img.height, v0 = 1 - (f[1] + f[3]) / img.height;
      var uv = this.mesh.geometry.attributes.uv; uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true;
      this.frame = frame; this.fw = f[2] * this.k; this.fh = f[3] * this.k;
    }
    this.flip = !!flip;
    this.mesh.scale.set(this.fw * (this.flip ? -1 : 1) * this.sx, this.fh * this.sy, 1);
  };
  Sprite.prototype.at = function (x, y, z) { this.mesh.position.set(x, y, z); };

  var shadowTex = null;
  function blobShadow(size) {
    if (!shadowTex) {
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c);
    }
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; root.add(m); return m;
  }
  var glowTex = null;
  function glowSprite(color, size, op) {
    if (!glowTex) {
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c);
    }
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: color, transparent: true, opacity: op || .6, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(size, size, 1); root.add(s); return s;
  }

  /* ---------- actors ---------- */
  function Actor(kind, x, y) {
    this.kind = kind; this.x = x; this.y = y; this.fx = x; this.fy = y; this.from = null; this.to = null; this.t = 0; this.dir = 'down'; this.anim = 0;
    if (SPRITES[kind]) this.spr = new Sprite(SPRITES[kind].atlas, SPRITES[kind].h);
    else if (kind === 'boss') this.spr = new Sprite('boss', 2.4, { tilt: 0.6 });
    else this.spr = new Sprite('npc', 1.25);
    this.shadow = blobShadow(kind === 'boss' ? 2.6 : 0.95);
    this.place();
  }
  Actor.prototype.place = function () {
    var ex = this.fx, ey = this.fy, gx = Math.round(ex), gy = Math.round(ey), hy = Math.max(0, tileH(gx, gy));
    var bob = this.moving ? Math.abs(Math.sin(this.anim * Math.PI)) * 0.05 : 0;
    this.spr.at(wx(ex), hy + bob, wz(ey) + 0.15); this.shadow.position.set(wx(ex), hy + 0.02, wz(ey) + 0.15);
  };
  Actor.prototype.pose = function () {
    var walk = this.moving && (Math.floor(this.anim * 2) % 2 === 1);
    if (SPRITES[this.kind]) {
      var faces = SPRITES[this.kind].face, f;
      if (this.dir === 'down') f = walk ? PF.frontWalk : PF.front;
      else if (this.dir === 'up') f = walk ? PF.backWalk : PF.back;
      else f = walk ? PF.sideWalk : PF.side;
      var want = this.dir === 'left' ? 'L' : this.dir === 'right' ? 'R' : faces[f];
      this.spr.set(f, faces[f] !== want);
    } else if (this.kind === 'boss') {
      this.spr.set(0, true);
    } else {
      this.spr.set(NPCS[this.kind], this.dir === 'left');
      this.spr.sy = 1 + Math.sin(time * 2.2 + this.x) * 0.015;
    }
  };

  /* ---------- building a map ---------- */
  function clear() {
    if (root) { scene.remove(root); root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); }
    root = new THREE.Group(); scene.add(root);
    waterMats = []; swayers = []; flickers = []; npcs = []; objs = []; blocked = {}; followers = []; fireflies = null; ffData = [];
  }
  function load(id, sx, sy, dir) {
    clear(); mapId = id; map = MAPS[id];
    var cave = map.light === 'cave';
    scene.background = skyTex(map.sky); scene.fog = new THREE.Fog(map.fog[0], map.fog[1], map.fog[2]);
    if (cave) { hemi.color.set(0x5d6f9c); hemi.groundColor.set(0x1a1620); hemi.intensity = 0.42; sun.intensity = 0.12; sun.color.set(0x8090c0); carry.intensity = 1.9; carry.distance = 8; }
    else { hemi.color.set(0xa9b8e8); hemi.groundColor.set(0x4a3438); hemi.intensity = 0.62; sun.intensity = 0.95; sun.color.set(0xffb27a); carry.intensity = 0.7; carry.distance = 5; }
    buildTerrain();
    map.objs.forEach(function (o, i) { addObj(o, i); });
    map.npcs.forEach(function (n) { if (n.id === 'boss' && Game.flag('bossDown')) return; var a = new Actor(n.k, n.x, n.y); a.id = n.id; a.home = [n.x, n.y]; a.wander = n.wander || 0; a.wt = 1 + Math.random() * 3; a.dir = n.face === 'front' ? 'down' : n.face; npcs.push(a); });
    player = new Actor('ian', sx, sy); player.dir = dir || 'down';
    followers = [new Actor('sena', sx, sy), new Actor('rumi', sx, sy)]; followers.forEach(function (f) { f.dir = player.dir; });
    trail = [[sx, sy], [sx, sy]]; tuck();
    if (!cave) makeFireflies(40, 0xfff0a0); else makeFireflies(26, 0x8fd8ff);
    cam.x = wx(sx); cam.z = wz(sy);
    var tw = objs.filter(function (o) { return o.type === 'tower'; })[0];
    if (tw && towerLit) lightTower(true);
  }
  function skyTex(c) {
    var cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; var x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#' + new THREE.Color(c[0]).getHexString()); g.addColorStop(1, '#' + new THREE.Color(c[1]).getHexString()); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    var t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  }
  function addObj(o, i) {
    var type = o[0], d = OBJ[type], x = o[1], y = o[2];
    if (type === 'chest' && Game.flag('chest_' + mapId + '_' + i)) { type = 'chestOpen'; d = OBJ.chestOpen; }
    var s = new Sprite(d.a, d.h, { tilt: d.h > 2.5 ? 0.75 : 1 }); s.set(d.f, false);
    var cx = x + (d.fw - 1) / 2, base = Math.max(0, tileH(x, y));
    s.at(wx(cx), base, wz(y) + 0.42);
    var ob = { type: type, x: x, y: y, i: i, spr: s, item: o[3], d: d };
    objs.push(ob);
    if (d.sway) swayers.push({ s: s, a: d.sway, ph: hash(x, y) * 6 });
    if (d.solid) for (var dx = 0; dx < d.fw; dx++) for (var dy = 0; dy < d.fh; dy++) blocked[(x + dx) + ',' + (y - dy)] = ob;
    if (d.light) {
      var L = new THREE.PointLight(d.light[0], d.light[1], d.light[2], 1.7); L.position.set(wx(cx), base + d.light[3], wz(y) + 0.7); root.add(L);
      var gs = glowSprite(d.light[0], type === 'save' ? 1.6 : 1.1, .55); gs.position.set(wx(cx), base + d.light[3], wz(y) + 0.5);
      flickers.push({ L: L, g: gs, base: d.light[1], ph: hash(x, y) * 9, calm: type === 'crystal' || type === 'save' || type === 'shroom' });
    }
    if (d.win) { var L2 = new THREE.PointLight(0xffa850, 0.9, 4.5, 1.8); L2.position.set(wx(cx), base + 0.9, wz(y) + 1.0); root.add(L2); flickers.push({ L: L2, base: 0.9, ph: hash(y, x) * 9 }); }
    if (type === 'tower') ob.glow = null;
  }
  function makeFireflies(n, color) {
    var g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), Ww = map.g[0].length, Hh = map.g.length;
    for (var i = 0; i < n; i++) { ffData.push({ x: (Math.random() - .5) * Ww, z: (Math.random() - .5) * Hh, y: 0.4 + Math.random() * 1.6, ph: Math.random() * 9, sp: .3 + Math.random() * .5 }); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var c = document.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    fireflies = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(c), color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    root.add(fireflies);
  }
  function lightTower(instant) {
    towerLit = true;
    var tw = objs.filter(function (o) { return o.type === 'tower'; })[0]; if (!tw) return;
    if (tw.lit) return; tw.lit = true;
    var cx = wx(tw.x + .5), base = 0, z = wz(tw.y) + 0.4;
    var L = new THREE.PointLight(0xffc060, instant ? 3 : 0.1, 16, 1.4); L.position.set(cx, 4.2, z + 0.6); root.add(L);
    var g = glowSprite(0xffc46a, 4.5, instant ? .9 : 0); g.position.set(cx, 4.05, z + 0.3);
    tw.spr.mesh.material.emissiveIntensity = 0.75; tw.spr.mesh.material.emissive.set(0xffd9a0);
    tw.glow = { L: L, g: g, t: instant ? 1 : 0 };
  }

  /* ---------- movement ---------- */
  var DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, trail = [], SPEED = 4.3, busy = false;
  function npcAt(x, y) { for (var i = 0; i < npcs.length; i++) { var n = npcs[i]; if ((n.x === x && n.y === y) || (n.to && n.to[0] === x && n.to[1] === y)) return n; if (n.kind === 'boss' && Math.abs(x - n.x) <= 1 && y === n.y) return n; } return null; }
  function walkable(x, y, forNpc) {
    if (y < 0 || x < 0 || y >= map.g.length || x >= map.g[0].length) return false;
    var t = map.g[y][x]; if (t === '#' || t === 'R' || t === '~') return false;
    if (blocked[x + ',' + y]) return false;
    if (npcAt(x, y)) return false;
    if (forNpc && player && ((player.x === x && player.y === y) || (player.to && player.to[0] === x && player.to[1] === y))) return false;
    return true;
  }
  function tryMove(dir) {
    if (player.to) return;
    player.dir = dir; var v = DIRV[dir], nx = player.x + v[0], ny = player.y + v[1];
    if (!walkable(nx, ny)) { if (onBump) onBump(nx, ny, dir); return; }
    player.from = [player.x, player.y]; player.to = [nx, ny]; player.t = 0; player.moving = true;
    followers[0].from = [followers[0].x, followers[0].y]; followers[0].to = [player.x, player.y];
    followers[1].from = [followers[1].x, followers[1].y]; followers[1].to = [followers[0].x, followers[0].y];
    followers.forEach(function (f) { f.t = 0; f.moving = !(f.from[0] === f.to[0] && f.from[1] === f.to[1]); var dx = f.to[0] - f.from[0], dy = f.to[1] - f.from[1]; if (dx || dy) f.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'; });
    Sound.play('step');
  }
  function stepActor(a, dt) {
    if (!a.to) return false;
    a.t = Math.min(1, a.t + dt * SPEED); a.anim += dt * SPEED;
    a.fx = a.from[0] + (a.to[0] - a.from[0]) * a.t; a.fy = a.from[1] + (a.to[1] - a.from[1]) * a.t;
    if (a.t >= 1) { a.x = a.to[0]; a.y = a.to[1]; a.fx = a.x; a.fy = a.y; a.to = null; return true; }
    return false;
  }
  function update(dt, input) {
    time += dt;
    if (!map) return;
    if (!busy && input && !player.to) { if (input.dir) tryMove(input.dir); }
    var arrived = stepActor(player, dt);
    followers.forEach(function (f) { stepActor(f, dt); });
    if (arrived) {
      if (!input || !input.dir) player.moving = false;
      followers.forEach(function (f) { if (!f.to) f.moving = false; });
      if (onStep) onStep(player.x, player.y);
    }
    if (!player.to) { player.moving = false; followers.forEach(function (f) { f.moving = false; }); }
    npcs.forEach(function (n) {
      if (n.wander && !n.to && !busy) {
        n.wt -= dt;
        if (n.wt <= 0) {
          n.wt = 1.5 + Math.random() * 3; var ds = ['up', 'down', 'left', 'right'], d = ds[Math.floor(Math.random() * 4)], v = DIRV[d], nx = n.x + v[0], ny = n.y + v[1];
          if (Math.abs(nx - n.home[0]) <= n.wander && Math.abs(ny - n.home[1]) <= n.wander && walkable(nx, ny, true)) { n.from = [n.x, n.y]; n.to = [nx, ny]; n.t = 0; n.moving = true; n.dir = d; }
        }
      }
      if (n.to) { n.t = Math.min(1, n.t + dt * 2.2); n.anim += dt * 2.2; n.fx = n.from[0] + (n.to[0] - n.from[0]) * n.t; n.fy = n.from[1] + (n.to[1] - n.from[1]) * n.t; if (n.t >= 1) { n.x = n.to[0]; n.y = n.to[1]; n.to = null; n.moving = false; } }
      n.pose(); n.place();
    });
    [player].concat(followers).forEach(function (a) { a.pose(); a.place(); });
    // lights, sway, water, fireflies
    flickers.forEach(function (f) { var k = f.calm ? 1 + Math.sin(time * 1.5 + f.ph) * 0.12 : 1 + Math.sin(time * 9 + f.ph) * 0.06 + Math.sin(time * 23 + f.ph * 2) * 0.05; f.L.intensity = f.base * k; if (f.g) f.g.material.opacity = 0.45 * k; });
    swayers.forEach(function (s) { s.s.mesh.rotation.z = Math.sin(time * 1.3 + s.ph) * s.a; });
    waterMats.forEach(function (t) { t.offset.x = time * 0.02; t.offset.y = time * 0.012; });
    if (fireflies) {
      var p = fireflies.geometry.attributes.position;
      for (var i = 0; i < ffData.length; i++) { var q = ffData[i]; p.setXYZ(i, q.x + Math.sin(time * q.sp + q.ph) * 1.2, q.y + Math.sin(time * q.sp * 1.7 + q.ph) * .3, q.z + Math.cos(time * q.sp * .8 + q.ph) * 1.2); }
      p.needsUpdate = true; fireflies.material.opacity = 0.6 + Math.sin(time * 3) * 0.3;
    }
    var tw = objs.filter(function (o) { return o.glow; })[0];
    if (tw && tw.glow.t < 1) { tw.glow.t = Math.min(1, tw.glow.t + dt * 0.5); tw.glow.L.intensity = 3 * tw.glow.t; tw.glow.g.material.opacity = 0.9 * tw.glow.t; }
    if (tw) tw.glow.L.intensity = 3 * tw.glow.t * (1 + Math.sin(time * 7) * 0.05);
    // camera follows the leader
    var tx = wx(player.fx), tz = wz(player.fy), k = 1 - Math.exp(-dt * 5);
    cam.x += (tx - cam.x) * k; cam.z += (tz - cam.z) * k;
    var hw = map.g[0].length / 2 - 4, hh = map.g.length / 2 - 3;
    var cx = Math.max(-hw, Math.min(hw, cam.x)), cz = Math.max(-hh, Math.min(hh, cam.z));
    var sx = 0, sy = 0; if (cam.shake > 0.01) { sx = (Math.random() - .5) * cam.shake; sy = (Math.random() - .5) * cam.shake; cam.shake *= Math.exp(-dt * 8); }
    var dist = W < H ? 17 : 15;
    camera.position.set(cx + sx, 0.5 + dist * 0.72 + sy, cz + dist * 0.7); camera.lookAt(cx + sx, 0.4 + sy, cz - 0.6);
    sun.position.set(cx - 14, 16, cz + 6); sun.target.position.set(cx, 0, cz);
    carry.position.set(wx(player.fx) + 0.2, 0.9 + Math.max(0, tileH(player.x, player.y)), wz(player.fy) + 0.45);
  }
  function render() { if (map) R.render(scene, camera); }
  function facing() { var v = DIRV[player.dir]; return [player.x + v[0], player.y + v[1]]; }
  function thingAt(x, y) {
    var n = npcAt(x, y); if (n) return { npc: n };
    var o = blocked[x + ',' + y]; if (o) return { obj: o };
    return null;
  }
  function openChest(o) {
    root.remove(o.spr.mesh); var d = OBJ.chestOpen, s = new Sprite(d.a, d.h); s.set(d.f, false); s.at(o.spr.mesh.position.x, o.spr.mesh.position.y, o.spr.mesh.position.z); o.spr = s; o.type = 'chestOpen';
  }
  function faceNpcToPlayer(n) {
    var dx = player.x - n.x, dy = player.y - n.y;
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
  function setPlayer(x, y, dir) {
    [player].concat(followers).forEach(function (a) { a.x = x; a.y = y; a.fx = x; a.fy = y; a.to = null; a.moving = false; a.dir = dir || a.dir; });
    tuck();
  }
  // line the followers up behind the player so the party does not start stacked on one tile
  function tuck() {
    var v = DIRV[player.dir], px = player.x, py = player.y;
    followers.forEach(function (f, k) {
      var nx = px - v[0], ny = py - v[1], moved = false;
      if (walkable(nx, ny) && !(map.exits || []).some(function (e) { return e.x === nx && e.y === ny; })) { px = nx; py = ny; moved = true; }
      f.x = px; f.y = py; f.dir = player.dir;
      // when there is no room behind, nudge the sprite back a hair so the leader draws in front
      f.fx = px - (moved ? 0 : v[0] * 0.04 * (k + 1)); f.fy = py - (moved ? 0 : v[1] * 0.04 * (k + 1));
    });
  }
  function removeNpc(id) { npcs = npcs.filter(function (n) { if (n.id === id) { root.remove(n.spr.mesh); root.remove(n.shadow); return false; } return true; }); }
  return {
    init: init, load: load, update: update, render: render, facing: facing, thingAt: thingAt, openChest: openChest, lightTower: lightTower,
    faceNpc: faceNpcToPlayer, removeNpc: removeNpc, setPlayer: setPlayer,
    get player() { return player; }, get map() { return map; }, get mapId() { return mapId; },
    set busy(v) { busy = v; }, set onStep(f) { onStep = f; }, set onBump(f) { onBump = f; },
    shake: function (v) { cam.shake = v; }, setTowerLit: function (v) { towerLit = v; }
  };
})();
