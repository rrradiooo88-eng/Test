// 3D diorama renderer: terrain from a tile grid (with ledges and water), painted billboard sprites,
// pooled lights, a per-tile overlay for tactical combat, and effects.
'use strict';
var World = (function () {
  var R, scene, camera, W = 1, H = 1, TEX = {}, root = null, grid = null, kind = 'village';
  var hemi, sun, carry, lightPool = [], sources = [], swayers = [], fx = [], time = 0, waterTex = null;
  var cam = { x: 0, z: 0, tx: 0, tz: 0, shake: 0, zoom: 1, free: false }, focus = { x: 0, y: 0 };
  var BLOCK_H = { '#': 2.8, '^': 0.5 }, TILT = 0.42;
  var MODELS = ['knight.glb', 'boss.glb'], GLB = {};
  var IMAGES = ['props.webp', 'tex_floor.jpg', 'tex_wall.jpg', 'tex_lava.jpg'];

  function init(canvas, progress) {
    R = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.5, 140);
    hemi = new THREE.HemisphereLight(0xa9b8e8, 0x4a3438, 0.6); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffb27a, 0.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 80; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target);
    carry = new THREE.PointLight(0xffc070, 1.2, 8, 1.5); scene.add(carry);
    for (var i = 0; i < 8; i++) { var L = new THREE.PointLight(0xffffff, 0, 6, 1.7); scene.add(L); lightPool.push(L); }
    resize(); window.addEventListener('resize', resize);
    var loader = new THREE.TextureLoader(), done = 0;
    var total = IMAGES.length + MODELS.length;
    var glbs = MODELS.map(function (f) {
      return new Promise(function (res) {
        // models ship as base64 text (.glb.txt) so any static host serves them
        var fail = function (e) { console.error('model', f, e); done++; progress(done / total); res(); };
        fetch('a/' + f + '.txt').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (txt) {
          var bin = atob(txt.trim()), buf = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          new THREE.GLTFLoader().parse(buf.buffer, '', function (g) { GLB[f.replace(/\.\w+$/, '')] = g; done++; progress(done / total); res(); }, fail);
        }).catch(fail);
      });
    });
    return Promise.all(glbs.concat(IMAGES.map(function (f) {
      return new Promise(function (res) {
        loader.load('a/' + f, function (t) {
          t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy());
          TEX[f.replace(/\.\w+$/, '')] = t; done++; progress(done / total); res();
        }, undefined, function () { done++; progress(done / total); res(); });
      });
    })));
  }
  function resize() { var c = R.domElement; W = c.clientWidth || window.innerWidth; H = c.clientHeight || window.innerHeight; R.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 46 : 32; camera.updateProjectionMatrix(); }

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
  function cell(x, y) { return grid[y] && grid[y][x]; }
  function isFloor(x, y) { var t = cell(x, y); return !!t && t !== 'R' && t !== '#' && t !== ' ' && t !== '~'; }
  // rock walls on the camera side of a room are cut low so they never hide the fight
  function tileH(x, y) {
    if (y < 0 || x < 0 || !grid || y >= grid.length || x >= grid[0].length) return -3;
    var t = grid[y][x];
    if (t === '#' && (isFloor(x, y - 1) || isFloor(x - 1, y - 1) || isFloor(x + 1, y - 1)) && !isFloor(x, y + 1)) return 0.45;
    return BLOCK_H[t] || 0;
  }
  function hAt(x, y) { var h = tileH(Math.round(x), Math.round(y)); return h > 0 && h < 1 ? h : 0; } // standing height
  function buildTerrain() {
    var B = { floor: new Batch(), lava: new Batch(), wall: new Batch(), top: new Batch(), step: new Batch() };
    var TOP = { '.': 'floor', ',': 'lava', '#': 'top', '^': 'step' };
    var Hh = grid.length, Ww = grid[0].length, s = 3;
    for (var y = 0; y < Hh; y++) for (var x = 0; x < Ww; x++) {
      var t = grid[y][x]; if (t === ' ') continue;
      var h = tileH(x, y), x0 = x - .5, x1 = x + .5, z0 = y - .5, z1 = y + .5;
      var br = 0.84 + 0.18 * hash(x, y), col = [br, br, br];
      if (t === '#') {
        var near = false;
        for (var dy = -1; dy <= 1 && !near; dy++) for (var dx = -1; dx <= 1; dx++) { var q = (grid[y + dy] || '')[x + dx]; if (q && q !== '#' && q !== ' ') { near = true; break; } }
        if (!near) continue;
      }
      B[TOP[t] || 'floor'].quad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], [0, 1, 0], [[x0 / s, z0 / s], [x0 / s, z1 / s], [x1 / s, z1 / s], [x1 / s, z0 / s]], [col, col, col, col]);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = x + d[0], ny = y + d[1], edge = nx < 0 || ny < 0 || nx >= Ww || ny >= Hh;
        var nh = edge ? -0.4 : tileH(nx, ny);
        if (!edge && grid[ny][nx] === ' ') return;
        if (nh >= h - 0.001) return;
        var cb = [.42, .38, .36], ct = [.95, .92, .9], bb = t === '^' ? B.step : B.wall, ss = 2.4;
        if (d[0] === 1) bb.quad([x1, nh, z1], [x1, nh, z0], [x1, h, z0], [x1, h, z1], [1, 0, 0], [[z1 / ss, nh / ss], [z0 / ss, nh / ss], [z0 / ss, h / ss], [z1 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[0] === -1) bb.quad([x0, nh, z0], [x0, nh, z1], [x0, h, z1], [x0, h, z0], [-1, 0, 0], [[z0 / ss, nh / ss], [z1 / ss, nh / ss], [z1 / ss, h / ss], [z0 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[1] === 1) bb.quad([x0, nh, z1], [x1, nh, z1], [x1, h, z1], [x0, h, z1], [0, 0, 1], [[x0 / ss, nh / ss], [x1 / ss, nh / ss], [x1 / ss, h / ss], [x0 / ss, h / ss]], [cb, cb, ct, ct]);
        if (d[1] === -1) bb.quad([x1, nh, z0], [x0, nh, z0], [x0, h, z0], [x1, h, z0], [0, 0, -1], [[x1 / ss, nh / ss], [x0 / ss, nh / ss], [x0 / ss, h / ss], [x1 / ss, h / ss]], [cb, cb, ct, ct]);
      });
    }
    var under = new THREE.Mesh(new THREE.PlaneGeometry(Ww + 60, Hh + 60), texMat('tex_wall', 0x2a2624)); under.material.map.repeat.set((Ww + 60) / 3, (Hh + 60) / 3);
    under.material.vertexColors = false; under.rotation.x = -Math.PI / 2; under.position.set(Ww / 2, -0.42, Hh / 2); root.add(under);
    B.floor.mesh(texMat('tex_floor', 0xbab4ae));
    lavaMat = texMat('tex_lava', 0xffffff); lavaMat.emissive = new THREE.Color(0xff5a1a); lavaMat.emissiveMap = TEX.tex_lava; lavaMat.emissiveIntensity = 0.55; B.lava.mesh(lavaMat);
    B.wall.mesh(texMat('tex_wall', 0xb0a8a4)); B.top.mesh(texMat('tex_wall', 0x3a3634)); B.step.mesh(texMat('tex_floor', 0xb8b0aa));
  }
  var lavaMat = null;
  // a soft-edged glowing crack in the floor
  function lavaPool(x, y, r) {
    var t = TEX.tex_lava.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r / 1.6, r / 1.6);
    var a = canvasTex('lavaAlpha', function (c, s) {
      var g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#eee'); g.addColorStop(.85, '#555'); g.addColorStop(1, '#000');
      c.fillStyle = g; c.fillRect(0, 0, s, s);
      for (var i = 0; i < 40; i++) { var an = Math.random() * 6.28, rr = s * (.36 + Math.random() * .14); c.fillStyle = 'rgba(0,0,0,' + (.3 + Math.random() * .5) + ')'; c.beginPath(); c.arc(s / 2 + Math.cos(an) * rr, s / 2 + Math.sin(an) * rr, s * (.04 + Math.random() * .08), 0, 6.3); c.fill(); }
    }, 256);
    var m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshLambertMaterial({ map: t, alphaMap: a, transparent: true, depthWrite: false, emissive: 0xff5a1a, emissiveMap: t, emissiveIntensity: kind === 'rage' ? 1.1 : 0.6 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = hash(x, y) * 6; m.position.set(x, 0.02, y); m.receiveShadow = true; root.add(m);
    lavaMats.push(m.material); return m;
  }
  var lavaMats = [];

  /* ---------- sprites ---------- */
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
      var xm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: opts.xray, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false, alphaTest: 0.3, side: THREE.DoubleSide }));
      xm.renderOrder = 20; m.add(xm); this.xray = xm;
    }
  }
  Sprite.prototype.set = function (frame, flip) {
    var f = ATLAS[this.atlas][frame], img = TEX[this.atlas].image;
    if (frame !== this.frame) {
      var u0 = f[0] / img.width, u1 = (f[0] + f[2]) / img.width, v1 = 1 - f[1] / img.height, v0 = 1 - (f[1] + f[3]) / img.height;
      var uv = this.mesh.geometry.attributes.uv; uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true;
      this.frame = frame; this.fw = f[2] * this.k; this.fh = f[3] * this.k; this.ax = f[4] === undefined ? 0.5 : f[4];
    }
    this.flip = !!flip;
    this.mesh.scale.set(this.fw * (this.flip ? -1 : 1) * this.sx, this.fh * this.sy, 1);
  };
  Sprite.prototype.at = function (x, y, z) { var o = (0.5 - this.ax) * this.fw * this.sx; this.mesh.position.set(x + (this.flip ? -o : o), y, z); };
  Sprite.prototype.tint = function (hex, k) { this.mesh.material.emissive.set(hex); this.mesh.material.emissiveIntensity = k; };
  Sprite.prototype.untint = function () { this.mesh.material.emissive.set(0xffffff); this.mesh.material.emissiveIntensity = this.baseGlow; };
  Sprite.prototype.opacity = function (o) { this.mesh.material.opacity = o; this.mesh.material.transparent = true; };
  Sprite.prototype.remove = function () { root.remove(this.mesh); };
  Sprite.prototype.visible = function (v) { this.mesh.visible = v; };


  /* ---------- skinned 3D actors ---------- */
  // Every clip from every loaded model goes in one pool: both rigs share bone names.
  var CLIPS = null;
  function clipPool() {
    if (CLIPS) return CLIPS;
    CLIPS = {};
    Object.keys(GLB).forEach(function (k) {
      GLB[k].animations.forEach(function (c) {
        // keep the body where the game puts it: drop sideways drift of the hips
        c.tracks.forEach(function (t) {
          if (/Hips\.position$/.test(t.name)) { var v = t.values, x0 = v[0], z0 = v[2]; for (var i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
        });
        if (!CLIPS[c.name]) CLIPS[c.name] = c;
      });
    });
    return CLIPS;
  }
  function Actor(key, height, opts) {
    opts = opts || {};
    var g = GLB[key], model = g.scene, self = this;
    this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner); this.inner.add(model);
    this.meshes = []; this.bones = {};
    model.traverse(function (o) { if (o.isBone) self.bones[o.name] = o; });
    // skinned meshes draw where their bones are, so measure the skeleton, not the mesh box
    model.updateMatrixWorld(true);
    var v = new THREE.Vector3(), top = -1e9, bot = 1e9;
    Object.keys(this.bones).forEach(function (n) { self.bones[n].getWorldPosition(v); top = Math.max(top, v.y); bot = Math.min(bot, v.y); });
    var h0 = (top - bot) * 1.04 || 1.8;
    this.scale = height / h0; this.inner.scale.setScalar(this.scale); this.group.updateMatrixWorld(true);
    model.traverse(function (o) {
      if (o.isBone) self.bones[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        var m = o.material; m.envMapIntensity = 0; if (m.metalness !== undefined) { m.metalness = Math.min(m.metalness, opts.metal || 0.55); m.roughness = Math.max(m.roughness, 0.45); }
        self.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0);
        self.baseEI = m.emissiveIntensity; m.emissiveIntensity = (opts.glow || 1) * self.baseEI;
        var fl = m.clone(); fl.emissiveMap = null; fl.emissive = new THREE.Color(0xffffff); fl.emissiveIntensity = 0.6;
        self.meshes.push({ mesh: o, base: m, flash: fl });
      }
    });
    this.glowK = opts.glow || 1;
    this.mixer = new THREE.AnimationMixer(model); this.actions = {}; this.cur = null; this.prev = null; this.fadeT = 0; this.fadeD = 0.15;
    var pool = clipPool();
    Object.keys(pool).forEach(function (n) { var a = self.mixer.clipAction(pool[n]); a.play(); a.setEffectiveWeight(0); a.paused = true; self.actions[n] = a; });
    root.add(this.group);
  }
  Actor.prototype.has = function (n) { return !!this.actions[n]; };
  Actor.prototype.dur = function (n) { return this.actions[n] ? this.actions[n].getClip().duration : 1; };
  // show clip n at time t (seconds into the clip); switching clips cross-fades
  Actor.prototype.pose = function (n, t, fade) {
    var a = this.actions[n]; if (!a) return;
    if (this.cur !== n) { this.prev = this.cur; this.prevT = this.curT; this.cur = n; this.fadeT = 0; this.fadeD = fade === undefined ? 0.14 : fade; }
    this.curT = t;
  };
  Actor.prototype.update = function (dt) {
    var self = this; this.fadeT += dt;
    var k = this.fadeD > 0 ? Math.min(1, this.fadeT / this.fadeD) : 1;
    Object.keys(this.actions).forEach(function (n) {
      var a = self.actions[n];
      if (n === self.cur) { a.setEffectiveWeight(k); a.time = Math.max(0, Math.min(self.curT, a.getClip().duration - 0.001)); }
      else if (n === self.prev && k < 1) { a.setEffectiveWeight(1 - k); a.time = Math.max(0, Math.min(self.prevT, a.getClip().duration - 0.001)); }
      else a.setEffectiveWeight(0);
    });
    this.mixer.update(0);
  };
  Actor.prototype.place = function (x, h, y, yaw) { this.group.position.set(x, h, y); this.group.rotation.y = yaw; };
  Actor.prototype.flash = function (on) { this.meshes.forEach(function (q) { q.mesh.material = on ? q.flash : q.base; }); };
  Actor.prototype.tint = function (hex, k) { this.meshes.forEach(function (q) { q.flash.emissive.set(hex); q.flash.emissiveIntensity = k; }); };
  Actor.prototype.glow = function (k) { var self = this; this.meshes.forEach(function (q) { q.base.emissiveIntensity = k * self.baseEI; }); };
  Actor.prototype.attach = function (bone, obj) { var b = this.bones[bone]; if (b) { this.group.updateMatrixWorld(true); var ws = new THREE.Vector3(); b.getWorldScale(ws); obj.scale.multiplyScalar(1 / ws.x); b.add(obj); } return obj; };
  Actor.prototype.bonePos = function (bone, v) { var b = this.bones[bone]; v = v || new THREE.Vector3(); if (b) b.getWorldPosition(v); return v; };

  // weapons, built from primitives
  function metal(color, opts) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, metalness: 0.6, roughness: 0.42 }, opts || {})); }
  function makeSword(len, wide, glow) {
    var g = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(wide, len, wide * 0.18), metal(glow ? 0x2a1a14 : 0xb8bcc4, glow ? { emissive: 0xff5a18, emissiveIntensity: 0.9, emissiveMap: canvasTex('bladeGlow', function (c, s) { c.fillStyle = '#000'; c.fillRect(0, 0, s, s); c.strokeStyle = '#ff8a3c'; c.lineWidth = s * 0.05; for (var i = 0; i < 9; i++) { c.beginPath(); var y = Math.random() * s; c.moveTo(s * 0.1, y); c.lineTo(s * 0.5, y + (Math.random() - .5) * s * .3); c.lineTo(s * 0.9, y + (Math.random() - .5) * s * .2); c.stroke(); } c.fillStyle = 'rgba(255,140,60,.9)'; c.fillRect(0, 0, s * 0.08, s); c.fillRect(s * 0.92, 0, s * 0.08, s); }, 128) } : {}));
    blade.position.y = len / 2 + wide * 0.6; blade.castShadow = true; g.add(blade);
    var tip = new THREE.Mesh(new THREE.ConeGeometry(wide * 0.5, wide * 1.4, 4), blade.material); tip.position.y = len + wide * 0.6 + wide * 0.7; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.25; g.add(tip);
    var guard = new THREE.Mesh(new THREE.BoxGeometry(wide * 4.2, wide * 0.5, wide * 0.6), metal(0x8a6a34)); guard.position.y = wide * 0.4; g.add(guard);
    var grip = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.28, wide * 0.28, wide * 3.2, 8), metal(0x3a2418, { metalness: 0.1, roughness: 0.8 })); grip.position.y = -wide * 1.3; g.add(grip);
    var pom = new THREE.Mesh(new THREE.SphereGeometry(wide * 0.5, 10, 8), metal(0x8a6a34)); pom.position.y = -wide * 3; g.add(pom);
    g.userData.len = len; return g;
  }
  function makeShield(w, h, tex) {
    var sh = new THREE.Shape(); sh.moveTo(-w / 2, h * 0.5); sh.quadraticCurveTo(0, h * 0.58, w / 2, h * 0.5); sh.lineTo(w / 2, h * 0.05); sh.quadraticCurveTo(w * 0.42, -h * 0.3, 0, -h * 0.5); sh.quadraticCurveTo(-w * 0.42, -h * 0.3, -w / 2, h * 0.05); sh.closePath();
    var geo = new THREE.ExtrudeGeometry(sh, { depth: w * 0.06, bevelEnabled: true, bevelThickness: w * 0.02, bevelSize: w * 0.025, bevelSegments: 2, curveSegments: 10 });
    var uv = geo.attributes.uv, pos = geo.attributes.position;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    var face = new THREE.MeshStandardMaterial({ map: tex || null, color: tex ? 0xffffff : 0x8a8a90, metalness: 0.35, roughness: 0.55 });
    var m = new THREE.Mesh(geo, [face, metal(0x8a6a34)]); m.castShadow = true;
    var g = new THREE.Group(); m.position.z = -w * 0.03; g.add(m); return g;
  }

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
  function groundRing(color, size, op) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: canvasTex('gring', radial([[0, 'rgba(255,255,255,.12)'], [.6, 'rgba(255,255,255,.08)'], [.8, 'rgba(255,255,255,.95)'], [.88, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]), 128), color: color, transparent: true, opacity: op || .8, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 3; root.add(m); return m;
  }
  function glow(color, size, op) {
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: color, transparent: true, opacity: op === undefined ? .6 : op, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(size, size, 1); root.add(s); return s;
  }

  /* ---------- lights ---------- */
  function addLight(color, intensity, dist, x, y, h, opt) { var s = { color: new THREE.Color(color), i: intensity, d: dist, x: x, y: y, h: h || 1, k: 1, calm: opt && opt.calm, ph: Math.random() * 9 }; sources.push(s); return s; }
  function removeLight(s) { var i = sources.indexOf(s); if (i >= 0) sources.splice(i, 1); }
  function updateLights() {
    var fx_ = cam.x, fy = cam.z;
    sources.forEach(function (s) { s.dd = (s.x - fx_) * (s.x - fx_) + (s.y - fy) * (s.y - fy) - s.i * 6; });
    var list = sources.slice().sort(function (a, b) { return a.dd - b.dd; });
    lightPool.forEach(function (L, i) {
      var s = list[i];
      if (!s) { L.intensity = 0; return; }
      var k = s.calm ? 1 + Math.sin(time * 1.6 + s.ph) * 0.08 : 1 + Math.sin(time * 9 + s.ph) * 0.07 + Math.sin(time * 23 + s.ph * 2) * 0.05;
      L.color.copy(s.color); L.intensity = s.i * k * s.k; L.distance = s.d; L.position.set(s.x, s.h, s.y + 0.3);
    });
  }

  /* ---------- props ---------- */
  function prop(def, x, y, opts) {
    opts = opts || {};
    var s = new Sprite(def.a, [def.f], def.h, { tilt: def.tilt || (def.h > 2.5 ? 0.7 : 1), noShadow: def.noShadow, glow: def.glow });
    s.set(def.f, !!opts.flip); s.at(x, hAt(x, y), y + (def.z === undefined ? 0.3 : def.z));
    var o = { def: def, x: x, y: y, spr: s };
    if (def.sway) swayers.push({ s: s, a: def.sway, ph: hash(x, y) * 6 });
    if (def.light) addPropLight(o);
    return o;
  }
  function addPropLight(o) {
    var d = o.def.light, lx = o.x + (d[4] || 0), ly = o.y + (d[5] || 0);
    o.light = addLight(d[0], d[1], d[2], lx, ly, d[3], { calm: o.def.calm });
    o.glow = glow(d[0], d[6] || 1.1, .5); o.glow.position.set(lx, d[3], ly + 0.45);
  }
  function removeProp(o) { o.spr.remove(); if (o.light) removeLight(o.light); if (o.glow) root.remove(o.glow); }
  function swapProp(o, def) { removeProp(o); var n = prop(def, o.x, o.y); o.def = n.def; o.spr = n.spr; o.light = n.light; o.glow = n.glow; return o; }

  /* ---------- tactical overlay ---------- */
  // one quad per floor tile; colours are written per frame by the game (additive, so black = invisible)
  var ov = null, ovIndex = {};
  function buildOverlay() {
    var pos = [], col = [], n = 0; ovIndex = {};
    for (var y = 0; y < grid.length; y++) for (var x = 0; x < grid[0].length; x++) {
      if (!isFloor(x, y)) continue;
      var h = tileH(x, y) + 0.035, a = 0.47;
      var q = [[x - a, h, y - a], [x - a, h, y + a], [x + a, h, y + a], [x - a, h, y - a], [x + a, h, y + a], [x + a, h, y - a]];
      q.forEach(function (p) { pos.push(p[0], p[1], p[2]); col.push(0, 0, 0); });
      ovIndex[x + ',' + y] = n++;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    ov = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTex('tile', function (c, s) { c.fillStyle = '#fff'; c.globalAlpha = .55; c.fillRect(0, 0, s, s); c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(3, 3, s - 6, s - 6); }, 64) }));
    var uv = []; for (var i = 0; i < n; i++) uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    ov.renderOrder = 2; root.add(ov);
  }
  // map: { "x,y": hexColor } ; everything else is cleared
  function paint(map) {
    if (!ov) return;
    var c = ov.geometry.attributes.color, arr = c.array; arr.fill(0);
    var tmp = new THREE.Color();
    for (var k in map) {
      var i = ovIndex[k]; if (i === undefined) continue;
      tmp.set(map[k]); for (var j = 0; j < 6; j++) { arr[(i * 6 + j) * 3] = tmp.r; arr[(i * 6 + j) * 3 + 1] = tmp.g; arr[(i * 6 + j) * 3 + 2] = tmp.b; }
    }
    c.needsUpdate = true;
  }

  /* ---------- effects ---------- */
  function groundMesh(tex, size, color, additive) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, color: color || 0xffffff, transparent: true, depthWrite: false, blending: additive === false ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; root.add(m); return m;
  }
  var slashTex = function () {
    return canvasTex('slash', function (x, s) {
      x.translate(s / 2, s / 2);
      for (var i = 0; i < 26; i++) { var a0 = -1.25 + i * 0.1, r = s * 0.46; x.strokeStyle = 'rgba(255,' + (200 + i * 2) + ',' + (120 + i * 4) + ',' + (0.05 + i * 0.035) + ')'; x.lineWidth = 2 + i * 0.5; x.beginPath(); x.arc(0, 0, r - i * 0.6, a0, a0 + 0.12); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, s * 0.44, -1.25, 1.35); x.stroke();
    }, 256);
  };
  function slash(x, y, ang, r, color) {
    var m = groundMesh(slashTex(), r * 2.2, color || 0xffe2a8); m.position.set(x, hAt(x, y) + 0.6, y); m.rotation.z = -ang + 0.05;
    fx.push({ m: m, t: 0, d: 0.22, up: function (k) { m.material.opacity = 1 - k; m.scale.setScalar(0.85 + k * 0.3); m.rotation.z -= 0.06; } });
  }
  function ring(x, y, r, color, dur) {
    var tex = canvasTex('ring', radial([[0, 'rgba(255,255,255,0)'], [.72, 'rgba(255,255,255,0)'], [.86, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]), 128);
    var m = groundMesh(tex, 1, color); m.position.set(x, hAt(x, y) + 0.08, y);
    fx.push({ m: m, t: 0, d: dur || 0.45, up: function (k) { m.scale.setScalar(0.2 + r * 2 * k); m.material.opacity = 1 - k * k; } });
  }
  // a projectile flying from a to b, calls done() on arrival
  function bolt(a, b, color, size, speed, done, arc) {
    var s = glow(color, size || 0.9, 1), core = glow(0xffffff, (size || 0.9) * 0.4, 1);
    var ha = hAt(a.x, a.y) + 0.9, hb = hAt(b.x, b.y) + 0.7, d = Math.hypot(b.x - a.x, b.y - a.y), dur = Math.max(0.15, d / (speed || 14));
    fx.push({ m: s, extra: core, t: 0, d: dur, up: function (k) {
      var x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, h = ha + (hb - ha) * k + Math.sin(k * Math.PI) * (arc || 0.4);
      s.position.set(x, h, y); core.position.set(x, h, y);
      if (Math.random() < 0.7) sparks(x, y, h, color, 1, 0.6, 0.35, 0, true);
      if (k >= 1 && done) { done(); done = null; }
    } });
  }
  function flash(x, y, color, size, dur) {
    var s = glow(color, size, 1); s.position.set(x, hAt(x, y) + 0.8, y);
    fx.push({ m: s, t: 0, d: dur || 0.35, up: function (k) { s.material.opacity = 1 - k; s.scale.setScalar(size * (0.6 + k * 0.8)); } });
  }
  function beam(x, y, color, dur) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 6), new THREE.MeshBasicMaterial({ map: canvasTex('beam', function (c, s) { var g = c.createLinearGradient(0, 0, s, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); }), color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, hAt(x, y) + 3, y); m.rotation.x = -0.42; root.add(m);
    fx.push({ m: m, t: 0, d: dur || 0.6, up: function (k) { m.material.opacity = Math.sin(k * Math.PI); m.scale.x = 1 - k * 0.6; } });
  }

  // particles
  var P = null, PN = 1200, pd = [], pi = 0;
  function makeParticles() {
    var g = new THREE.BufferGeometry(), pos = new Float32Array(PN * 3), col = new Float32Array(PN * 3);
    for (var i = 0; i < PN; i++) { pos[i * 3 + 1] = -99; pd.push({ l: 0 }); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    P = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.17, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    P.frustumCulled = false;
  }
  function sparks(x, y, h, color, n, speed, life, grav, absH) {
    var c = new THREE.Color(color), base = absH ? 0 : hAt(x, y);
    for (var i = 0; i < n; i++) {
      var p = pd[pi]; pi = (pi + 1) % PN;
      var a = Math.random() * 6.283, e = Math.random() * 1.2 - 0.2, sp = speed * (0.4 + Math.random() * 0.8);
      p.x = x; p.y = base + h; p.z = y; p.vx = Math.cos(a) * Math.cos(e) * sp; p.vz = Math.sin(a) * Math.cos(e) * sp; p.vy = Math.sin(e) * sp + speed * 0.3;
      p.l = p.L = life * (0.6 + Math.random() * 0.6); p.r = c.r; p.g = c.g; p.b = c.b; p.grav = grav === undefined ? 6 : grav; p.floor = base;
    }
  }
  function updateParticles(dt) {
    var pos = P.geometry.attributes.position, col = P.geometry.attributes.color;
    for (var i = 0; i < PN; i++) {
      var p = pd[i];
      if (p.l <= 0) { if (pos.array[i * 3 + 1] !== -99) pos.array[i * 3 + 1] = -99; continue; }
      p.l -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor + 0.02) { p.y = p.floor + 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      var k = Math.max(0, p.l / p.L);
      pos.array[i * 3] = p.x; pos.array[i * 3 + 1] = p.y; pos.array[i * 3 + 2] = p.z;
      col.array[i * 3] = p.r * k; col.array[i * 3 + 1] = p.g * k; col.array[i * 3 + 2] = p.b * k;
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
  var motes = null, moteData = [];
  function makeMotes(n, color) {
    var g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); moteData = [];
    for (var i = 0; i < n; i++) moteData.push({ x: (Math.random() - .5) * 28, z: (Math.random() - .5) * 22, y: 0.3 + Math.random() * 2.4, ph: Math.random() * 9, sp: .2 + Math.random() * .4 });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    motes = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: glowTex(), color: color, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending }));
    motes.frustumCulled = false; root.add(motes);
  }

  /* ---------- building a level ---------- */
  var LOOK = {
    ash:  { sky: [0x2a2a30, 0x6a625c], fog: [0x3a3634, 16, 40], hemi: [0xb8b4c0, 0x2a2224, 0.55], sun: [0xffd0a0, 0.55], carry: [0.9, 7], motes: 0xffb070 },
    rage: { sky: [0x1a0c08, 0x5a2414], fog: [0x2a1410, 14, 36], hemi: [0xc09080, 0x2a1210, 0.5], sun: [0xff8a4a, 0.7], carry: [0.9, 7], motes: 0xff7030 }
  };
  function setLook(k) {
    var L = LOOK[k]; kind = k;
    var cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; var x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#' + new THREE.Color(L.sky[0]).getHexString()); gr.addColorStop(1, '#' + new THREE.Color(L.sky[1]).getHexString()); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    var st = new THREE.CanvasTexture(cv); st.encoding = THREE.sRGBEncoding; scene.background = st;
    scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);
    hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
    sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
    carry.intensity = L.carry[0]; carry.distance = L.carry[1];
    if (motes) motes.material.color.set(L.motes);
    if (lavaMat) lavaMat.emissiveIntensity = k === 'rage' ? 1.1 : 0.55;
    lavaMats.forEach(function (m) { m.emissiveIntensity = k === 'rage' ? 1.25 : 0.6; });
  }
  function build(g, k) {
    if (root) { scene.remove(root); root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    root = new THREE.Group(); scene.add(root);
    sources = []; swayers = []; fx = []; grid = g; ov = null; motes = null; lavaMats = [];
    if (!P) makeParticles(); root.add(P); pd.forEach(function (p) { p.l = 0; });
    buildTerrain();
    makeMotes(60, LOOK[k].motes);
    setLook(k);
  }

  /* ---------- per frame ---------- */
  function update(dt, target) {
    if (!root) return;
    time += dt;
    if (target && !cam.free) { cam.tx = target.x; cam.tz = target.y; }
    if (cam.wantDist) cam.dist += (cam.wantDist - cam.dist) * (1 - Math.exp(-dt * 2.5));
    updateLights(); updateParticles(dt);
    if (waterTex) { waterTex.offset.x = Math.sin(time * 0.3) * 0.05; waterTex.offset.y = time * 0.015; }
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.t += dt; var k = Math.min(1, f.t / f.d); f.up(k);
      if (k >= 1) { root.remove(f.m); if (f.extra) root.remove(f.extra); fx.splice(i, 1); }
    }
    swayers.forEach(function (s) { s.s.mesh.rotation.z = Math.sin(time * 1.3 + s.ph) * s.a; });
    var kk = 1 - Math.exp(-dt * 5);
    cam.x += (cam.tx - cam.x) * kk; cam.z += (cam.tz - cam.z) * kk;
    if (motes) {
      var p = motes.geometry.attributes.position;
      for (var j = 0; j < moteData.length; j++) { var q = moteData[j]; p.setXYZ(j, cam.x + q.x + Math.sin(time * q.sp + q.ph) * 1.2, q.y + Math.sin(time * q.sp * 1.7 + q.ph) * .3, cam.z + q.z + Math.cos(time * q.sp * .8 + q.ph) * 1.2); }
      p.needsUpdate = true;
    }
    var sx = 0, sy = 0; if (cam.shake > 0.01) { sx = (Math.random() - .5) * cam.shake; sy = (Math.random() - .5) * cam.shake; cam.shake *= Math.exp(-dt * 9); }
    var dist = (cam.dist || (W < H ? 17 : 15)) * cam.zoom * (W < H ? 1.25 : 1);
    camera.position.set(cam.x + sx, 0.4 + dist * 0.76 + sy, cam.z + dist * 0.65); camera.lookAt(cam.x + sx, 0.4 + sy, cam.z - 0.3);
    sun.position.set(cam.x - 12, 18, cam.z + 6); sun.target.position.set(cam.x, 0, cam.z);
    if (target) carry.position.set(target.x + 0.25, hAt(target.x, target.y) + 1.5, target.y + 0.5);
  }
  function render() { if (root) R.render(scene, camera); }
  var v3 = null;
  function project(x, h, y) { if (!v3) v3 = new THREE.Vector3(); v3.set(x, h, y).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, on: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }; }
  var ray = null;
  // screen -> tile, marching along the ray so ledges are picked correctly
  function toGround(sx, sy) {
    if (!ray) ray = new THREE.Raycaster();
    ray.setFromCamera({ x: sx / W * 2 - 1, y: -(sy / H) * 2 + 1 }, camera);
    var o = ray.ray.origin, d = ray.ray.direction;
    if (d.y >= 0) return null;
    var t0 = (2.0 - o.y) / d.y, t1 = (-0.4 - o.y) / d.y;
    for (var i = 0; i <= 160; i++) {
      var t = t0 + (t1 - t0) * i / 160, x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      var th = tileH(Math.round(x), Math.round(z)); if (th > 1) th = 1.0;
      if (y <= Math.max(th, 0)) return { x: x, y: z };
    }
    var tp = -o.y / d.y; return { x: o.x + d.x * tp, y: o.z + d.z * tp };
  }
  function shake(v) { cam.shake = Math.max(cam.shake, v); }
  function snap(x, y) { cam.x = cam.tx = x; cam.z = cam.tz = y; }
  function look(x, y) { cam.tx = x; cam.tz = y; }

  return {
    init: init, build: build, toGround: toGround, update: update, render: render, project: project, shake: shake, snap: snap, look: look, tileH: tileH, hAt: hAt, isFloor: isFloor,
    Sprite: Sprite, Actor: Actor, makeSword: makeSword, makeShield: makeShield, GLB: GLB, prop: prop, removeProp: removeProp, swapProp: swapProp, shadowBlob: shadowBlob, glow: glow, groundRing: groundRing, drop: function (o) { root.remove(o); },
    addLight: addLight, removeLight: removeLight, slash: slash, ring: ring, bolt: bolt, flash: flash, beam: beam, sparks: sparks, paint: paint,
    get time() { return time; }, cam: cam, TEX: TEX, setLook: setLook, lavaPool: lavaPool, add: function (o) { root.add(o); return o; }, canvasTex: canvasTex, radial: radial
  };
})();
