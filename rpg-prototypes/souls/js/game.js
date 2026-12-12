// 재의 기사 — a stamina-driven boss fight in a ruined ash courtyard.
'use strict';
var Game = (function () {
  /* ---------- tuning ---------- */
  var P_MAX = { hp: 100, st: 100 }, FLASKS = 4, BOSS_HP = 1500, POISE = 150;
  var COST = { light: 15, heavy: 30, roll: 22, sprint: 16 };

  /* ---------- the arena ---------- */
  function makeMap() {
    var W = 31, H = 43, g = [];
    for (var y = 0; y < H; y++) { var r = []; for (var x = 0; x < W; x++) r.push('#'); g.push(r); }
    var cx = 15, cy = 15;
    for (y = 1; y < 30; y++) for (x = 1; x < W - 1; x++) {
      var dx = (x - cx) / 12.6, dy = (y - cy) / 12.8; if (dx * dx + dy * dy <= 1) g[y][x] = '.';
    }
    for (y = 27; y < 41; y++) for (x = 13; x <= 17; x++) g[y][x] = '.';
    for (y = 34; y < 41; y++) for (x = 10; x <= 20; x++) g[y][x] = '.';
    for (x = 12; x <= 18; x++) { g[3][x] = '^'; g[2][x] = '^'; }
    return g;
  }
  // [frame, x, y, solid radius, light]
  var PROPS = [
    [0, 4.5, 9, 0.55], [0, 25.5, 9, 0.55], [1, 3.8, 20, 0.6], [0, 26, 21, 0.55], [1, 8, 3.6, 0.6], [0, 22.5, 3.8, 0.55],
    [3, 15, 1.6, 0.9], [9, 9.5, 2.6, 0], [9, 20.5, 2.6, 0], [6, 27.4, 15, 0.9], [6, 2.6, 13.5, 0.8], [8, 6, 25, 0], [8, 24.5, 25.5, 0],
    [10, 11.2, 26.6, 0], [7, 2.8, 25.5, 0.4],
    [2, 7.5, 6, 0.35, 1], [2, 22.5, 6, 0.35, 1], [2, 4.5, 15, 0.35, 1], [2, 25.5, 15, 0.35, 1], [2, 8, 24, 0.35, 1], [2, 22, 24, 0.35, 1],
    [2, 11.5, 35, 0.35, 1], [2, 18.5, 35, 0.35, 1], [11, 15, 36.2, 0, 2], [8, 11, 39.5, 0], [6, 19.5, 39.6, 0.8], [7, 10.8, 34.8, 0.4]
  ];
  var LAVA = [[9, 10, 2.2], [21.5, 9, 1.8], [10.5, 21, 1.9], [20, 20.5, 2.4], [15, 4.6, 1.6], [5, 16, 1.4], [25, 14.5, 1.5], [15, 37.5, 0.9]];
  var PROP_H = [4.6, 2.1, 2.6, 2.4, 4.4, 2.2, 1.6, 3.6, 1.8, 1.4, 1.5, 1.1];
  var GATE = { x: 15, y: 29.2 }, REST = { x: 15, y: 36.2 }, START = { x: 15, y: 38.4 }, BOSS_START = { x: 15, y: 10 };

  /* ---------- state ---------- */
  var p = null, b = null, solids = [], decals = [], fires = [], mode = 'title', fight = false, locked = false, hitstop = 0, slow = 1;
  var stats = { deaths: 0, flasks: 0, t0: 0, tries: 0 }, gateFog = null, gateWall = false, introDone = false;
  var keys = {}, buf = null, mouse = { l: false, r: false }, joy = { x: 0, y: 0, on: false };
  var last = performance.now();

  function dist(a, c) { return Math.hypot(a.x - c.x, a.y - c.y); }
  function ang(a, c) { return Math.atan2(c.y - a.y, c.x - a.x); }
  function angDiff(a, c) { var d = (c - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function clamp(v, a, c) { return Math.max(a, Math.min(c, v)); }
  function rnd(a, c) { return a + Math.random() * (c - a); }

  /* ---------- world setup ---------- */
  function buildWorld() {
    World.build(makeMap(), 'ash');
    solids = [];
    LAVA.forEach(function (c) { World.lavaPool(c[0], c[1], c[2]); });
    PROPS.forEach(function (q) {
      var def = { a: 'props', f: q[0], h: PROP_H[q[0]], tilt: PROP_H[q[0]] > 3 ? 0.75 : 1, z: 0.1 };
      if (q[4] === 1) { def.light = [0xff9440, 2.2, 8, 2.4, 0, 0, 1.4]; def.glow = 0.6; }
      if (q[4] === 2) { def.light = [0xff7a30, 3.2, 9, 0.8, 0, 0, 2.2]; def.glow = 0.7; }
      var o = World.prop(def, q[1], q[2], { flip: q[0] !== 3 && q[0] !== 4 && ((q[1] * 7 + q[2]) | 0) % 2 === 0 });
      if (q[3]) solids.push({ x: q[1], y: q[2], r: q[3] });
      if (q[4] === 1) o.fire = true;
    });
    gateFog = World.prop({ a: 'props', f: 4, h: 4.4, tilt: 0.75, z: 0.2, light: [0xc8d4ff, 1.2, 6, 1.6, 0, 0, 2.4], glow: 0.9 }, GATE.x, GATE.y, {});
  }
  function walkable(x, y, r) {
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2 + Math.PI / 4, xx = x + Math.cos(a) * r * 0.85, yy = y + Math.sin(a) * r * 0.85;
      if (!World.isFloor(Math.round(xx), Math.round(yy))) return false;
    }
    if (!World.isFloor(Math.round(x), Math.round(y))) return false;
    if (gateWall && y > GATE.y - 0.9 && y < GATE.y + 1.2) return false;
    return true;
  }
  function move(u, dx, dy, r) {
    if (!dx && !dy) return;
    var nx = u.x + dx, ny = u.y + dy;
    if (walkable(nx, u.y, r)) u.x = nx; if (walkable(u.x, ny, r)) u.y = ny;
    solids.forEach(function (s) { var d = Math.hypot(u.x - s.x, u.y - s.y), m = s.r + r; if (d < m && d > 0.001) { u.x = s.x + (u.x - s.x) / d * m; u.y = s.y + (u.y - s.y) / d * m; } });
  }

  /* ---------- the knight ---------- */
  function newKnight() {
    var k = { x: START.x, y: START.y, hp: P_MAX.hp, st: P_MAX.st, flasks: FLASKS, s: 'idle', t: 0, fx: 0, fy: -1, flip: false, dir: 'back', combo: 0, stT: 0, iframe: false, chain: false, hitDone: false, sprint: false, walk: 0, vx: 0, vy: 0, healDone: false, hurtFlash: 0 };
    k.act = new World.Actor('knight', 1.95, { metal: 0.5 }); k.shadow = World.shadowBlob(1.0); k.yaw = Math.PI;
    k.sword = k.act.attach('RightHand', World.makeSword(0.92, 0.075, false));
    k.shieldObj = k.act.attach('LeftForeArm', World.makeShield(0.62, 0.86, shieldTex()));
    k.act.pose('idle', 0);
    return k;
  }
  function newBoss() {
    var c = { x: BOSS_START.x, y: BOSS_START.y, h: 0, hp: BOSS_HP, poise: POISE, poiseT: 0, s: 'sleep', t: 0, atk: null, flip: true, face: Math.PI / 2, cd: 1.2, phase: 1, lastAtk: [], flash: 0, dmgShown: 0 };
    c.act = new World.Actor('boss', 4.8, { glow: 1.2, metal: 0.5 }); c.shadow = World.shadowBlob(3.4); c.yaw = -Math.PI / 2;
    c.sword = c.act.attach('RightHand', World.makeSword(1.75, 0.26, true));
    c.act.pose('b_idle', 0);
    return c;
  }
  function inputDir() {
    var x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x, y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.y, m = Math.hypot(x, y);
    if (m < 0.18) return { x: 0, y: 0, m: 0 };
    return { x: x / m, y: y / m, m: Math.min(1, m) };
  }
  function useSt(n) { p.st -= n; p.stT = 0.65; }
  function canAct() { return p.st > 0; }
  function setState(s) { p.s = s; p.t = 0; p.hitDone = false; p.chain = false; p.iframe = false; p.healDone = false; }
  function faceTo(x, y) { var m = Math.hypot(x, y); if (m > 0.01) { p.fx = x / m; p.fy = y / m; } if (Math.abs(p.fx) > 0.15) p.flip = p.fx < 0; }
  function aimDir() {
    if (locked && b && b.s !== 'dead') { var a = ang(p, b); return { x: Math.cos(a), y: Math.sin(a) }; }
    var d = inputDir(); if (d.m) return d; return { x: p.fx, y: p.fy };
  }
  function press(act) { buf = { a: act, t: 0.28 }; Sound.resume(); }
  function tryBuffered() {
    if (!buf) return;
    var a = buf.a, s = p.s, free = s === 'idle' || s === 'move' || s === 'block';
    // a short window near the end of an attack lets the next input chain
    var late = (s === 'light' && p.t > 0.3) || (s === 'heavy' && p.t > 0.82) || (s === 'roll' && p.t > 0.42);
    if (!free && !late) return;
    if (a === 'light' || a === 'heavy') {
      if (!canAct()) return;
      if (a === 'light' && b && b.s === 'stagger' && dist(p, b) < 3.4) { buf = null; return riposte(); }
      var d = aimDir(); faceTo(d.x, d.y);
      if (a === 'light') { p.combo = s === 'light' ? (p.combo + 1) % 2 : 0; setState('light'); useSt(COST.light); Sound.play('swing'); }
      else { setState('heavy'); useSt(COST.heavy); }
      buf = null; return;
    }
    if (a === 'roll') {
      if (!canAct()) return;
      var r = inputDir(); if (!r.m) { r = { x: -p.fx, y: -p.fy }; }
      p.rx = r.x; p.ry = r.y; faceTo(r.x, r.y); setState('roll'); useSt(COST.roll); Sound.play('dash'); buf = null; return;
    }
    if (a === 'heal') {
      buf = null;
      if (p.flasks <= 0) { UIx.toast('잿불 병이 비었다'); Sound.play('cancel'); return; }
      setState('heal'); return;
    }
  }
  function riposte() {
    setState('riposte'); p.iframe = true; var a = ang(p, b); faceTo(Math.cos(a), Math.sin(a)); Sound.play('charge');
  }
  function updateKnight(dt) {
    var d = inputDir(), spd = 0;
    p.t += dt; p.stT -= dt;
    var blocking = (keys.block || mouse.block) && (p.s === 'idle' || p.s === 'move' || p.s === 'block');
    if (blocking && p.s !== 'block') setState('block'); else if (!blocking && p.s === 'block') setState('idle');
    if (p.stT <= 0 && !p.sprint) p.st = Math.min(P_MAX.st, p.st + dt * (p.s === 'block' ? 18 : p.s === 'idle' || p.s === 'move' ? 46 : 26));
    tryBuffered();
    switch (p.s) {
      case 'idle': case 'move':
        p.sprint = keys.sprintHeld && d.m && p.st > 0;
        spd = p.sprint ? 6.6 : 4.0;
        if (p.sprint) { p.st -= dt * COST.sprint; p.stT = 0.4; }
        if (d.m) { p.s = 'move'; move(p, d.x * spd * d.m * dt, d.y * spd * d.m * dt, 0.35); if (!locked || p.sprint) faceTo(d.x, d.y); p.walk += dt * spd; }
        else { p.s = 'idle'; }
        if (locked && b && !p.sprint) { var a = ang(p, b); faceTo(Math.cos(a), Math.sin(a)); }
        if (d.m && Math.random() < dt * (p.sprint ? 5 : 3)) Sound.play('step');
        break;
      case 'block':
        if (d.m) move(p, d.x * 1.9 * dt, d.y * 1.9 * dt, 0.35);
        if (locked && b) { var a2 = ang(p, b); faceTo(Math.cos(a2), Math.sin(a2)); } else if (d.m) faceTo(d.x, d.y);
        break;
      case 'light':
        var act0 = p.combo ? 0.12 : 0.15, act1 = act0 + 0.11;
        if (p.t < act1 && p.t > 0.05) lunge(dt, 2.6);
        if (!p.hitDone && p.t >= act0) { p.hitDone = true; meleeHit(2.25, 1.25, 42 + Math.random() * 8, 14, false); }
        if (p.t > 0.56) setState('idle');
        break;
      case 'heavy':
        if (p.t > 0.42 && p.t < 0.58) lunge(dt, 3.2);
        if (!p.hitDone && p.t >= 0.5) { p.hitDone = true; meleeHit(2.5, 1.1, 88 + Math.random() * 12, 40, true); World.shake(0.25); World.sparks(p.x + p.fx * 1.6, p.y + p.fy * 1.6, 0.1, 0xffb060, 26, 3, 0.6); }
        if (p.t > 1.02) setState('idle');
        break;
      case 'riposte':
        if (p.t < 0.3 && b) { var dd = dist(p, b); if (dd > 2.0) { var aa = ang(p, b); move(p, Math.cos(aa) * 9 * dt, Math.sin(aa) * 9 * dt, 0.35); } }
        if (!p.hitDone && p.t >= 0.3) {
          p.hitDone = true; hitstop = 0.22; World.shake(0.5); Sound.play('crit');
          damageBoss(260, 0, true); UIx.banner('치명타'); World.sparks(b.x, b.y, 2.4, 0xffe0a0, 60, 5, 0.9); World.flash(b.x, b.y, 0xffc080, 4);
          if (b.s !== 'dead') { b.s = 'hurt'; b.t = 0; b.poise = POISE; }
        }
        if (p.t > 0.95) setState('idle');
        break;
      case 'roll':
        p.iframe = p.t > 0.04 && p.t < 0.38;
        var rs = p.t < 0.36 ? 9.2 * (1 - p.t / 0.5) : 1.2;
        if (p.t < 0.5) move(p, p.rx * rs * dt, p.ry * rs * dt, 0.35);
        if (p.t > 0.56) setState('idle');
        break;
      case 'heal':
        if (d.m) move(p, d.x * 1.3 * dt, d.y * 1.3 * dt, 0.35);
        if (!p.healDone && p.t > 0.6) { p.healDone = true; p.flasks--; stats.flasks++; p.hp = Math.min(P_MAX.hp, p.hp + 45); Sound.play('potion'); World.sparks(p.x, p.y, 1.2, 0xffb050, 26, 1.4, 1, -2); UIx.float(p, '+45', 'heal'); }
        if (p.t > 1.05) setState('idle');
        break;
      case 'hurt':
        move(p, p.vx * dt, p.vy * dt, 0.35); p.vx *= Math.exp(-dt * 6); p.vy *= Math.exp(-dt * 6);
        if (p.t > p.hurtT) setState('idle');
        break;
      case 'down':
        p.iframe = true;
        if (p.t < 0.4) move(p, p.vx * dt, p.vy * dt, 0.35);
        p.vx *= Math.exp(-dt * 5); p.vy *= Math.exp(-dt * 5);
        if (p.t > 1.15) { setState('idle'); p.iframe = false; }
        break;
      case 'dead':
        break;
    }
    p.st = clamp(p.st, -20, P_MAX.st);
  }
  function lunge(dt, s) { if (b && b.s !== 'dead' && dist(p, b) < 2.1) return; move(p, p.fx * s * dt, p.fy * s * dt, 0.35); }
  function meleeHit(reach, spread, dmg, poise, heavy) {
    if (!b || b.s === 'dead' || b.s === 'sleep') { World.slash(p.x + p.fx * 1.2, p.y + p.fy * 1.2, Math.atan2(p.fy, p.fx), 1.1, 0xffffff); return; }
    var a = Math.atan2(p.fy, p.fx);
    World.slash(p.x + p.fx * 1.1, p.y + p.fy * 1.1, a, heavy ? 1.5 : 1.15, heavy ? 0xffd080 : 0xffffff);
    var d = dist(p, b) - 1.15, off = Math.abs(angDiff(a, ang(p, b)));
    if (b.h > 1.2) return;
    if (d <= reach && off <= spread) {
      hitstop = heavy ? 0.11 : 0.06; World.shake(heavy ? 0.3 : 0.14);
      damageBoss(Math.round(dmg), poise, false);
      var hx = b.x + (p.x - b.x) * 0.4, hy = b.y + (p.y - b.y) * 0.4;
      World.sparks(hx, hy, 1.6, 0xffc070, heavy ? 30 : 16, 3.2, 0.5); World.flash(hx, hy, 0xffa050, heavy ? 2.4 : 1.4, 0.2);
      Sound.play(heavy ? 'smash' : 'hit');
    } else Sound.play('miss');
  }

  /* ---------- the boss ---------- */
  var ATK = {
    slam:   { frames: [[0, 'overWind'], [0.95, 'slam']], hit: 0.95, end: 2.0, track: 0.7, shape: { t: 'rect', len: 5.6, w: 2.2, off: 0.4 }, dmg: 36, kd: 1, sfx: 'smash' },
    sweep:  { frames: [[0, 'sweepWind'], [0.82, 'sweep']], hit: 0.82, end: 1.7, track: 0.62, shape: { t: 'arc', r: 4.6, spread: 3.5 }, dmg: 28, push: 4, sfx: 'whirl' },
    thrust: { frames: [[0, 'sweepWind'], [0.72, 'thrust']], dash: [0.72, 1.06, 8.5], end: 1.85, track: 0.55, shape: { t: 'rect', len: 10.5, w: 1.9, off: 0 }, dmg: 32, kd: 1, sfx: 'lunge' },
    leap:   { frames: [[0, 'land'], [0.5, 'leap'], [1.45, 'land']], leap: [0.5, 1.45], hit: 1.45, end: 2.5, track: 0.5, shape: { t: 'circle', r: 3.1 }, dmg: 40, kd: 1, sfx: 'smash' },
    stomp:  { frames: [[0, 'walk'], [0.42, 'stomp']], hit: 0.42, end: 1.2, track: 0.3, shape: { t: 'circle', r: 2.9 }, dmg: 16, push: 6, sfx: 'smash' },
    roar:   { frames: [[0, 'roar']], hit: 0.95, end: 2.3, track: 0, shape: { t: 'circle', r: 5.2 }, dmg: 22, push: 9, sfx: 'roar' },
    fslam:  { frames: [[0, 'fireRaise'], [0.85, 'slam']], hit: 0.85, end: 1.9, track: 0.62, shape: { t: 'rect', len: 5.6, w: 2.2, off: 0.4 }, dmg: 38, kd: 1, fire: 'line', sfx: 'smash' }
  };
  function decideAttack() {
    var d = dist(p, b), list;
    if (d < 2.9) list = [['stomp', 40], ['sweep', 40], ['slam', 20]];
    else if (d < 5) list = [['sweep', 34], ['slam', 30], ['combo', b.phase > 1 ? 26 : 0], ['stomp', 6], ['thrust', 8]];
    else if (d < 9.5) list = [['thrust', 32], ['leap', 30], ['walk', 38]];
    else list = [['leap', 46], ['thrust', 22], ['walk', 32]];
    if (b.phase > 1) list = list.map(function (q) { return q[0] === 'slam' ? ['fslam', q[1]] : q; });
    list = list.filter(function (q) { return q[1] > 0 && !(b.lastAtk[0] === q[0] && b.lastAtk[1] === q[0]); });
    var tot = list.reduce(function (s, q) { return s + q[1]; }, 0), r = Math.random() * tot;
    for (var i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) return list[i][0]; }
    return list[0][0];
  }
  function startAttack(name) {
    if (name === 'combo') { b.combo = true; name = 'sweep'; } else b.combo = false;
    if (name === 'walk') { b.s = 'walk'; b.t = 0; b.walkFor = rnd(0.7, 1.3); return; }
    b.lastAtk.unshift(name); b.lastAtk.length = 3;
    b.s = 'atk'; b.t = 0; b.atk = ATK[name]; b.atkName = name; b.hitDone = false; b.decal = null; b.face = ang(b, p);
    b.speed = b.phase > 1 ? 1.16 : 1;
    if (name === 'roar') Sound.play('roar');
  }
  function bossFrame(name) { b.frame = name; }
  function updateBoss(dt) {
    if (!b) return;
    var A;
    b.flash = Math.max(0, b.flash - dt);
    b.poiseT += dt; if (b.poiseT > 4) b.poise = Math.min(POISE, b.poise + dt * 40);
    switch (b.s) {
      case 'sleep': bossFrame('idle'); b.flip = p.x < b.x; return;
      case 'intro':
        b.t += dt; bossFrame(b.t < 1.6 ? 'idle' : 'roar');
        if (b.t > 1.6 && !b.roared) { b.roared = true; Sound.play('roar'); World.shake(0.6); World.ring(b.x, b.y, 6, 0xff7a30, 0.9); }
        if (b.t > 3.0) { b.s = 'idle'; b.cd = 0.4; }
        return;
      case 'idle':
        b.t += dt; b.cd -= dt; bossFrame('idle');
        turnTo(dt, 2.2);
        if (dist(p, b) > 3.4 && b.cd < 0.6) { walkBoss(dt, 1.6); bossFrame('walk'); }
        if (b.cd <= 0 && p.s !== 'dead') startAttack(b.phase === 2 && !b.roaredP2 ? 'roar' : decideAttack());
        break;
      case 'walk':
        b.t += dt; bossFrame(Math.floor(b.t * 2.4) % 2 ? 'walk' : 'idle'); turnTo(dt, 3); walkBoss(dt, 2.7);
        if (b.t > b.walkFor || dist(p, b) < 3.6) { b.s = 'idle'; b.cd = 0.05; }
        break;
      case 'atk':
        A = b.atk; b.t += dt * b.speed;
        var fr = A.frames[0][1]; A.frames.forEach(function (f) { if (b.t >= f[0]) fr = f[1]; }); bossFrame(fr);
        if (b.atkName === 'fslam' && b.t < A.hit) World.sparks(b.x + Math.cos(b.face) * 0.9, b.y + Math.sin(b.face) * 0.9, 4.6, 0xff7030, 1, 1.5, 0.5, -1);
        if (b.t < A.track) { turnTo(dt, 5); }
        showDecal(A);
        if (A.dash && b.t >= A.dash[0] && b.t <= A.dash[1]) {
          var sp = A.dash[2] / (A.dash[1] - A.dash[0]);
          move(b, Math.cos(b.face) * sp * dt * b.speed, Math.sin(b.face) * sp * dt * b.speed, 1.0);
          if (!b.hitDone && Math.hypot(p.x - (b.x + Math.cos(b.face) * 1.8), p.y - (b.y + Math.sin(b.face) * 1.8)) < 1.6) { b.hitDone = true; hitPlayer(A.dmg, A.kd, 0, b.face); }
          if (Math.random() < 0.6) World.sparks(b.x, b.y, 0.3, 0xffa050, 3, 2, 0.4);
        }
        if (A.leap) {
          if (b.t >= A.leap[0] && !b.leapFrom) { b.leapFrom = { x: b.x, y: b.y }; var tg = clampArena(p.x, p.y); b.leapTo = tg; b.decalPos = tg; Sound.play('charge'); }
          if (b.t >= A.leap[0] && b.t < A.leap[1]) { var k = (b.t - A.leap[0]) / (A.leap[1] - A.leap[0]); b.x = b.leapFrom.x + (b.leapTo.x - b.leapFrom.x) * k; b.y = b.leapFrom.y + (b.leapTo.y - b.leapFrom.y) * k; b.h = Math.sin(k * Math.PI) * 4.2; b.flip = b.leapTo.x < b.leapFrom.x; }
          if (b.t >= A.leap[1]) b.h = 0;
        }
        if (A.hit !== undefined && !b.hitDone && b.t >= A.hit) { b.hitDone = true; resolveHit(A); }
        if (b.combo && b.atkName === 'sweep' && b.t >= 1.08) { clearDecal(); startAttack(b.phase > 1 ? 'fslam' : 'slam'); b.combo = false; break; }
        if (b.t >= A.end) { clearDecal(); b.s = 'idle'; b.t = 0; b.leapFrom = null; b.decalPos = null; b.cd = b.phase > 1 ? rnd(0.25, 0.7) : rnd(0.5, 1.1); if (b.atkName === 'roar') b.roaredP2 = true; }
        break;
      case 'stagger':
        b.t += dt; bossFrame('stagger'); if (b.t > 3.2) { b.s = 'idle'; b.cd = 0.3; b.poise = POISE; }
        break;
      case 'hurt':
        b.t += dt; bossFrame('hurt'); if (b.t > 0.9) { b.s = 'idle'; b.cd = 0.2; }
        break;
      case 'dying':
        b.t += dt; bossFrame(b.t < 2.2 ? 'die' : 'ash');
        if (b.t < 2.2 && Math.random() < 0.6) World.sparks(b.x + rnd(-1, 1), b.y, rnd(0.5, 3.5), Math.random() < 0.5 ? 0xff8040 : 0x555555, 4, 1.4, 1.4, -1.5);
        if (b.t > 2.2 && !b.ashed) { b.ashed = true; World.flash(b.x, b.y, 0xffb070, 6, 0.8); World.shake(0.4); Sound.play('burst'); }
        if (b.t > 4.2 && mode === 'play') victory();
        break;
    }
  }
  function turnTo(dt, rate) { var t = ang(b, p), d = angDiff(b.face, t); b.face += clamp(d, -rate * dt, rate * dt); if (Math.abs(Math.cos(b.face)) > 0.12) b.flip = Math.cos(b.face) < 0; }
  function walkBoss(dt, s) { move(b, Math.cos(b.face) * s * dt, Math.sin(b.face) * s * dt, 1.0); }
  function clampArena(x, y) { var dx = x - 15, dy = y - 15, m = Math.hypot(dx, dy); if (m > 10.5) { dx *= 10.5 / m; dy *= 10.5 / m; } return { x: 15 + dx, y: 15 + dy }; }
  function resolveHit(A) {
    var s = A.shape, o = b.decalPos || b, hit = false;
    Sound.play(A.sfx); World.shake(A.dmg > 30 ? 0.45 : 0.25);
    if (s.t === 'circle') {
      hit = Math.hypot(p.x - o.x, p.y - o.y) <= s.r + 0.3;
      World.ring(o.x, o.y, s.r + 0.4, b.atkName === 'roar' ? 0xff5a20 : 0xffa060, 0.5); World.sparks(o.x, o.y, 0.2, 0xffa050, 50, 5, 0.8);
      if (b.phase > 1 && b.atkName === 'leap') { spawnFire(o.x, o.y, 2.4, 3.5); }
    } else if (s.t === 'arc') {
      var d = dist(p, b), off = Math.abs(angDiff(b.face, ang(b, p)));
      hit = d <= s.r + 0.3 && off <= s.spread / 2 + 0.15;
      World.slash(b.x, b.y, b.face, s.r * 0.9, 0xffa050);
      if (b.phase > 1) { for (var i = -2; i <= 2; i++) { var aa = b.face + i * 0.32; spawnFire(b.x + Math.cos(aa) * 5.4, b.y + Math.sin(aa) * 5.4, 1.0, 2.4); } }
    } else if (s.t === 'rect') {
      var lx = p.x - b.x, ly = p.y - b.y, c = Math.cos(b.face), sn = Math.sin(b.face), along = lx * c + ly * sn, side = -lx * sn + ly * c;
      hit = along >= s.off - 0.3 && along <= s.off + s.len + 0.3 && Math.abs(side) <= s.w / 2 + 0.3;
      var ex = b.x + c * (s.off + s.len * 0.75), ey = b.y + sn * (s.off + s.len * 0.75);
      World.sparks(ex, ey, 0.1, 0xffa050, 40, 4.5, 0.7); World.flash(ex, ey, 0xff9040, 3);
      if (A.fire === 'line') for (var j = 0; j < 5; j++) (function (j) { setTimeout(function () { if (b && b.s !== 'dead' && mode === 'play') spawnFire(b.x + c * (3 + j * 1.6), b.y + sn * (3 + j * 1.6), 1.15, 3.8, true); }, j * 90); })(j);
    }
    flashDecal();
    if (hit) hitPlayer(A.dmg, A.kd, A.push || 0, s.t === 'circle' ? ang(o, p) : b.face);
  }
  function hitPlayer(dmg, kd, push, dirA) {
    if (p.s === 'dead' || mode !== 'play') return;
    if (p.iframe) { if (p.s === 'roll') UIx.float(p, '회피', 'dodge'); return; }
    var from = dirA + Math.PI, front = Math.abs(angDiff(Math.atan2(p.fy, p.fx), from)) < 1.6;
    if (p.s === 'block' && front) {
      var cost = dmg * 1.35; p.st -= cost; p.stT = 0.9; Sound.play('block'); World.sparks(p.x + p.fx * 0.5, p.y + p.fy * 0.5, 1.2, 0xffffff, 18, 3, 0.4);
      if (p.st < 0) { dmg = Math.round(dmg * 0.6); UIx.float(p, '방어 붕괴', 'warn'); setState('hurt'); p.hurtT = 1.0; p.vx = Math.cos(dirA) * 3; p.vy = Math.sin(dirA) * 3; }
      else { dmg = Math.round(dmg * 0.12); p.vx = 0; move(p, Math.cos(dirA) * 0.5, Math.sin(dirA) * 0.5, 0.35); if (!dmg) return; }
    } else {
      if (kd) { setState('down'); p.vx = Math.cos(dirA) * 6; p.vy = Math.sin(dirA) * 6; }
      else { setState('hurt'); p.hurtT = 0.42; p.vx = Math.cos(dirA) * (2 + push); p.vy = Math.sin(dirA) * (2 + push); }
      hitstop = 0.08;
    }
    p.hp -= dmg; p.hurtFlash = 0.3; UIx.hurt(); UIx.float(p, '' + dmg, 'hurt'); Sound.play('hurt'); World.shake(0.35);
    World.sparks(p.x, p.y, 1.2, 0xff5030, 14, 2.5, 0.5);
    if (p.hp <= 0) die();
  }
  function damageBoss(dmg, poise, crit) {
    if (b.s === 'dying' || b.s === 'dead') return;
    if (b.atkName === 'roar' && b.s === 'atk') dmg = Math.round(dmg * 0.5);
    b.hp -= dmg; b.flash = 0.12; UIx.float(b, '' + dmg, crit ? 'crit' : 'dmg'); UIx.bossDmg(dmg);
    if (b.s !== 'stagger' && !crit) { b.poise -= poise; b.poiseT = 0; if (b.poise <= 0) { b.s = 'stagger'; b.t = 0; clearDecal(); b.h = 0; b.leapFrom = null; Sound.play('block'); UIx.toast('잿불 군주가 무너졌다 — 가까이서 공격해 치명타'); World.sparks(b.x, b.y, 2, 0xffffff, 40, 3, 0.6); } }
    if (b.hp <= BOSS_HP / 2 && b.phase === 1) { b.phase = 2; World.setLook('rage'); Sound.music('boss2'); UIx.toast('잿불 군주의 검이 불길에 휩싸인다'); }
    if (b.hp <= 0) { b.hp = 0; b.s = 'dying'; b.t = 0; clearDecal(); fires.forEach(function (f) { f.life = Math.min(f.life, 0.4); }); Sound.music(null); Sound.play('roar'); }
  }

  /* ---------- telegraphs and fire ---------- */
  var THREE_ = null;
  function decalMat(color, op) { return new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }); }
  function shapeGeo(s) {
    if (s.t === 'circle') return new THREE.CircleGeometry(s.r, 48);
    if (s.t === 'arc') return new THREE.RingGeometry(0.4, s.r, 48, 1, -s.spread / 2, s.spread);
    var g = new THREE.PlaneGeometry(s.len, s.w); g.translate(s.off + s.len / 2, 0, 0); return g;
  }
  function showDecal(A) {
    var s = A.shape; if (!s) return;
    var o = b.decalPos || (A.leap ? null : b); if (!o) return;
    if (!b.decal) {
      var grp = new THREE.Group(), geo = shapeGeo(s);
      var edge = new THREE.Mesh(geo, decalMat(0xd01800, 0.22)), fill = new THREE.Mesh(geo, decalMat(0xff3010, 0.4));
      edge.rotation.x = fill.rotation.x = -Math.PI / 2; grp.add(edge); grp.add(fill); World.add(grp);
      b.decal = { g: grp, fill: fill, edge: edge, t: 0 };
    }
    var dcl = b.decal, end = A.hit !== undefined ? A.hit : A.dash[0];
    dcl.g.position.set(o.x, 0.06, o.y); dcl.g.rotation.y = s.t === 'circle' ? 0 : -b.face;
    var k = clamp(b.t / end, 0, 1); dcl.fill.scale.setScalar(Math.max(0.02, k)); dcl.fill.material.opacity = 0.25 + k * 0.35;
    dcl.edge.material.opacity = 0.2 + 0.08 * Math.sin(World.time * 14);
    if (A.dash && b.t > A.dash[1]) clearDecal();
  }
  function flashDecal() {
    var dcl = b.decal; if (!dcl) return; b.decal = null;
    dcl.fill.scale.setScalar(1); dcl.fill.material.color.set(0xffb070); dcl.fill.material.opacity = 0.5;
    var t0 = World.time; fading.push({ d: dcl, t0: t0 });
  }
  var fading = [];
  function clearDecal() { if (b && b.decal) { b.decal.g.parent && b.decal.g.parent.remove(b.decal.g); b.decal = null; } }
  function spawnFire(x, y, r, life, line) {
    if (!World.isFloor(Math.round(x), Math.round(y))) return;
    var m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ map: World.canvasTex('firepatch', World.radial([[0, 'rgba(255,220,140,1)'], [.45, 'rgba(255,110,30,.8)'], [1, 'rgba(255,40,0,0)']]), 128), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.07, y); World.add(m);
    var L = World.addLight(0xff6a20, 2.2, 5, x, y, 0.8);
    fires.push({ x: x, y: y, r: r, life: life, max: life, m: m, L: L, tick: 0 });
    World.sparks(x, y, 0.2, 0xff8030, 14, 2.6, 0.7, -1);
  }
  function updateFires(dt) {
    fires = fires.filter(function (f) {
      f.life -= dt; var k = clamp(f.life / 0.5, 0, 1);
      f.m.material.opacity = k * (0.75 + 0.25 * Math.sin(World.time * 18 + f.x));
      if (Math.random() < dt * 14) World.sparks(f.x + rnd(-f.r, f.r) * 0.6, f.y + rnd(-f.r, f.r) * 0.6, 0.1, Math.random() < 0.5 ? 0xff7a20 : 0xffc060, 1, 1.2, 0.7, -2.5);
      f.tick -= dt;
      if (f.tick <= 0 && f.life > 0.3 && Math.hypot(p.x - f.x, p.y - f.y) < f.r && !p.iframe && p.s !== 'dead') { f.tick = 0.5; p.hp -= 7; UIx.float(p, '7', 'burn'); UIx.hurt(); Sound.play('fire'); if (p.hp <= 0) die(); }
      if (f.life <= 0) { f.m.parent && f.m.parent.remove(f.m); World.removeLight(f.L); return false; }
      return true;
    });
    fading = fading.filter(function (q) { var k = (World.time - q.t0) / 0.35; q.d.fill.material.opacity = 0.5 * (1 - k); q.d.edge.material.opacity = 0.16 * (1 - k); if (k >= 1) { q.d.g.parent && q.d.g.parent.remove(q.d.g); return false; } return true; });
  }

  /* ---------- flow ---------- */
  function startFight() {
    fight = true; gateWall = true; stats.tries++; locked = true;
    b.s = 'intro'; b.t = 0; b.roared = false;
    gateFog.spr.opacity(0.35); UIx.bossBar(true); UIx.place('잿불 군주', '재의 왕좌를 지키는 자'); Sound.music('boss');
    World.cam.wantDist = 18;
  }
  function die() {
    p.hp = 0; setState('dead'); stats.deaths++; mode = 'dead'; Sound.music(null); Sound.play('death');
    setTimeout(function () { UIx.dead(function () { respawn(); }); }, 1300);
  }
  function respawn() {
    UIx.fade(function () {
      clearDecal(); fires.forEach(function (f) { f.life = 0; }); updateFires(0);
      p.x = START.x; p.y = START.y; p.hp = P_MAX.hp; p.st = P_MAX.st; p.flasks = FLASKS; setState('idle'); p.fx = 0; p.fy = -1;
      b.x = BOSS_START.x; b.y = BOSS_START.y; b.h = 0; b.hp = BOSS_HP; b.poise = POISE; b.s = 'sleep'; b.phase = 1; b.roaredP2 = false; b.lastAtk = []; b.flip = true;
      fight = false; gateWall = false; locked = false; gateFog.spr.opacity(1); World.setLook('ash'); UIx.bossBar(false); World.cam.wantDist = 12; World.snap(p.x, p.y - 2);
      mode = 'play'; Sound.music('camp');
    });
  }
  function rest() {
    p.hp = P_MAX.hp; p.st = P_MAX.st; p.flasks = FLASKS; Sound.play('heal'); World.sparks(REST.x, REST.y, 0.4, 0xffa040, 40, 2.4, 1.2, -2);
    UIx.toast('잿불 곁에서 쉬었다. 체력과 잿불 병이 다시 찼다');
  }
  function victory() {
    mode = 'won'; Sound.music('victory');
    UIx.won(); var secs = Math.round((Date.now() - stats.t0) / 1000);
    setTimeout(function () { UIx.ending({ deaths: stats.deaths, flasks: stats.flasks, mins: Math.floor(secs / 60), secs: secs % 60, tries: stats.tries }); }, 3800);
  }

  /* ---------- 3D actors per frame ---------- */
  function shieldTex() {
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#9aa0a8'); g.addColorStop(0.5, '#5d6168'); g.addColorStop(1, '#3a3d42'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 260; i++) { x.fillStyle = 'rgba(' + (Math.random() < .5 ? '0,0,0' : '255,255,255') + ',' + (Math.random() * .07) + ')'; x.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 30, 1 + Math.random() * 2); }
    x.strokeStyle = '#8a6a34'; x.lineWidth = 14; x.strokeRect(10, 10, 236, 236);
    x.save(); x.translate(128, 112); x.fillStyle = '#b08a44'; x.strokeStyle = '#5a4020'; x.lineWidth = 3;
    for (var r = 0; r < 12; r++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(-9, 22); x.lineTo(0, 62); x.lineTo(9, 22); x.closePath(); x.fill(); x.stroke(); }
    x.beginPath(); x.arc(0, 0, 26, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  // map game-time t (0..T, impact at hitT) onto a clip span a..e whose impact frame is h
  function seg(t, T, hitT, a, h, e) { return t < hitT ? a + (h - a) * (t / hitT) : h + (e - h) * Math.min(1, (t - hitT) / Math.max(0.01, T - hitT)); }
  function lerpAng(a, b, k) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
  function poseKnight(dt) {
    var A = p.act, s = p.s, t = p.t;
    if (s === 'idle') A.pose('idle', World.time % A.dur('idle'), 0.2);
    else if (s === 'move') { if (p.sprint) A.pose('run', (p.walk / 6.6 * 1.05) % A.dur('run'), 0.16); else A.pose('walk', (p.walk / 4.0 * 0.95) % A.dur('walk'), 0.18); }
    else if (s === 'block') A.pose('block', 0.3 + Math.min(t, 0.25) * 1.6 + Math.sin(World.time * 2) * 0.05, 0.1);
    else if (s === 'light') { if (p.combo) A.pose('slash2', seg(t, 0.56, 0.12, 0.95, 1.32, 2.0), 0.08); else A.pose('slash', seg(t, 0.56, 0.15, 0.5, 0.92, 1.5), 0.08); }
    else if (s === 'heavy') A.pose('heavy', seg(t, 1.02, 0.5, 0.25, 1.35, 2.2), 0.1);
    else if (s === 'riposte') A.pose('heavy', seg(t, 0.95, 0.3, 0.85, 1.35, 2.2), 0.08);
    else if (s === 'roll') A.pose('roll', Math.min(1.75, t / 0.56 * 1.7), 0.06);
    else if (s === 'heal') A.pose('drink', 1.8 + t / 1.05 * 3.4, 0.15);
    else if (s === 'hurt') A.pose('hit', Math.min(1.2, t * 1.8), 0.06);
    else if (s === 'down') { if (t < 0.8) A.pose('down', Math.min(2.4, t * 2.6), 0.08); else A.pose('idle', 0.2, 0.35); }
    else if (s === 'dead') A.pose('dead', Math.min(2.95, t * 1.1), 0.1);
    var want = Math.atan2(p.fx, p.fy);
    if (s === 'roll') want = Math.atan2(p.rx, p.ry);
    p.yaw = lerpAng(p.yaw, want, Math.min(1, dt * (s === 'move' || s === 'idle' ? 14 : 22)));
    A.place(p.x, 0, p.y, p.yaw); A.update(dt);
    if (p.hurtFlash > 0) { p.hurtFlash -= dt; A.tint(0xff3020, 0.45); A.flash(true); } else A.flash(false);
    p.shadow.position.set(p.x, 0.03, p.y);
  }
  var BOSS_CLIP = {
    slam: ['b_slam', 0.35, 1.55, 1.87], fslam: ['b_slam', 0.35, 1.55, 1.87], sweep: ['b_sweep', 1.35, 2.4, 3.7],
    thrust: ['b_thrust', 0, 0.95, 3.0], leap: ['b_leap', 0.25, 1.69, 3.0], stomp: ['b_leap', 1.15, 1.69, 2.6], roar: ['b_roar', 0.4, 1.55, 4.2]
  };
  function poseBoss(dt) {
    if (!b) return;
    var A = b.act, t = b.t, fr = b.frame, sink = 0;
    if (b.s === 'atk') {
      var C = BOSS_CLIP[b.atkName], AT = b.atk, hitT = AT.hit !== undefined ? AT.hit : AT.dash ? AT.dash[0] : AT.end * 0.5;
      A.pose(C[0], seg(t, AT.end, hitT, C[1], C[2], C[3]), 0.16);
    } else if (b.s === 'intro') A.pose(t < 1.6 ? 'b_idle' : 'b_roar', t < 1.6 ? t % 1.7 : 0.9 + (t - 1.6) * 1.1, 0.3);
    else if (b.s === 'stagger') A.pose('hit', t < 2.6 ? Math.min(0.62, t * 1.2) + Math.sin(World.time * 3) * 0.03 : 0.62 + (t - 2.6) * 1.6, 0.12);
    else if (b.s === 'hurt') A.pose('hit', Math.min(1.3, t * 1.7), 0.08);
    else if (b.s === 'dying') { A.pose('b_death', Math.min(2.2, t), 0.15); if (t > 2.4) sink = Math.min(3, (t - 2.4) * 0.9); }
    else if (fr === 'walk' || b.s === 'walk') { b.walkT = (b.walkT || 0) + dt * (b.s === 'walk' ? 1.6 : 1.1); A.pose('b_walk', b.walkT % A.dur('b_walk'), 0.25); }
    else A.pose('b_idle', World.time % A.dur('b_idle'), 0.25);
    var want = Math.atan2(Math.cos(b.face), Math.sin(b.face));
    if (b.s === 'sleep') want = Math.atan2(p.x - b.x, p.y - b.y);
    if (b.leapFrom && b.leapTo && b.s === 'atk') want = Math.atan2(b.leapTo.x - b.leapFrom.x, b.leapTo.y - b.leapFrom.y);
    b.yaw = lerpAng(b.yaw, want, Math.min(1, dt * 10));
    A.place(b.x, b.h - sink, b.y, b.yaw); A.update(dt);
    if (b.flash > 0) { A.tint(0xffe8d0, 0.32); A.flash(true); }
    else if (b.s === 'stagger' && Math.sin(World.time * 12) > 0.4) { A.tint(0xffd080, 0.35); A.flash(true); }
    else { A.flash(false); A.glow(b.phase > 1 ? 2.2 + Math.sin(World.time * 7) * 0.4 : 1.2); }
    b.shadow.position.set(b.x, 0.03, b.y); var sc = (1 / (1 + b.h * 0.25)) * (sink ? Math.max(0, 1 - sink / 2) : 1); b.shadow.scale.set(sc, sc, sc);
    if (b.phase > 1 && b.s !== 'dying' && Math.random() < dt * 22) World.sparks(b.x + rnd(-1.2, 1.2), b.y, rnd(1, 4.5) + b.h, Math.random() < 0.6 ? 0xff7030 : 0xffc060, 1, 1, 0.9, -2);
  }

  /* ---------- input ---------- */
  var KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  var spaceT = 0, spaceDown = false;
  function bind() {
    var cv = document.getElementById('gl');
    window.addEventListener('keydown', function (e) {
      Sound.resume();
      if (UIx.key(e)) { e.preventDefault(); return; }
      if (mode !== 'play') return;
      var k = KEYMAP[e.code]; if (k) { keys[k] = true; e.preventDefault(); return; }
      if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
      if (e.code === 'KeyJ') press('light');
      else if (e.code === 'KeyK') press('heavy');
      else if (e.code === 'Space') { e.preventDefault(); spaceDown = true; spaceT = 0; }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') keys.block = true;
      else if (e.code === 'KeyR') press('heal');
      else if (e.code === 'KeyE') interact();
      else if (e.code === 'Tab' || e.code === 'KeyQ') { e.preventDefault(); toggleLock(); }
      else if (e.code === 'Escape') UIx.pause(true);
    });
    window.addEventListener('keyup', function (e) {
      var k = KEYMAP[e.code]; if (k) keys[k] = false;
      if (e.code === 'Space') { if (spaceDown && spaceT < 0.24 && mode === 'play') press('roll'); spaceDown = false; keys.sprintHeld = false; }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') keys.block = false;
    });
    window.addEventListener('blur', function () { for (var k in keys) keys[k] = false; mouse.block = false; spaceDown = false; });
    cv.addEventListener('mousedown', function (e) { Sound.resume(); if (mode !== 'play') return; if (e.button === 0) press('light'); else if (e.button === 2) press('heavy'); else if (e.button === 1) { e.preventDefault(); toggleLock(); } });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); World.cam.zoom = clamp(World.cam.zoom * (e.deltaY > 0 ? 1.06 : 0.94), 0.75, 1.3); }, { passive: false });
    // touch: left half is a floating stick, buttons on the right
    var stick = document.getElementById('stick'), knob = document.getElementById('knob'), sid = null, sx = 0, sy = 0;
    document.getElementById('touchpad').addEventListener('touchstart', function (e) {
      Sound.resume(); var t = e.changedTouches[0]; sid = t.identifier; sx = t.clientX; sy = t.clientY; joy.on = true;
      stick.style.transform = 'translate(' + sx + 'px,' + sy + 'px)'; stick.classList.add('on'); e.preventDefault();
    }, { passive: false });
    document.getElementById('touchpad').addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier !== sid) continue;
        var dx = t.clientX - sx, dy = t.clientY - sy, m = Math.hypot(dx, dy), R = 52; if (m > R) { dx *= R / m; dy *= R / m; }
        joy.x = dx / R; joy.y = dy / R; knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
      e.preventDefault();
    }, { passive: false });
    function endStick(e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === sid) { sid = null; joy.x = joy.y = 0; joy.on = false; knob.style.transform = ''; stick.classList.remove('on'); } }
    document.getElementById('touchpad').addEventListener('touchend', endStick); document.getElementById('touchpad').addEventListener('touchcancel', endStick);
    Array.prototype.forEach.call(document.querySelectorAll('[data-btn]'), function (el) {
      var a = el.getAttribute('data-btn'), t0 = 0;
      el.addEventListener('touchstart', function (e) {
        e.preventDefault(); Sound.resume(); el.classList.add('down'); t0 = performance.now();
        if (mode !== 'play') return;
        if (a === 'block') mouse.block = true; else if (a === 'roll') { keys.sprintHeld = false; spaceDown = true; spaceT = 0; } else if (a === 'lock') toggleLock(); else if (a === 'use') interact(); else press(a);
      }, { passive: false });
      el.addEventListener('touchend', function (e) {
        e.preventDefault(); el.classList.remove('down');
        if (a === 'block') mouse.block = false;
        if (a === 'roll') { if (spaceDown && spaceT < 0.24 && mode === 'play') press('roll'); spaceDown = false; keys.sprintHeld = false; }
      }, { passive: false });
    });
  }
  function toggleLock() { if (!b || b.s === 'dying') { locked = false; return; } if (!locked && dist(p, b) > 22) { UIx.toast('너무 멀다'); return; } locked = !locked; Sound.play('cursor'); }
  function interact() {
    if (mode !== 'play') return;
    var near = nearSpot();
    if (near === 'rest') rest();
    else if (near === 'gate') { UIx.fade(function () { p.y = GATE.y - 1.6; p.x = GATE.x; World.snap(p.x, p.y - 2); startFight(); }); }
  }
  function nearSpot() {
    if (p.s === 'dead') return null;
    if (dist(p, REST) < 2.2 && !fight) return 'rest';
    if (!fight && Math.abs(p.x - GATE.x) < 2.2 && p.y > GATE.y && p.y < GATE.y + 2.4) return 'gate';
    return null;
  }

  /* ---------- loop ---------- */
  function loop(now) {
    requestAnimationFrame(loop);
    var real = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'title') return;
    if (spaceDown) { spaceT += real; if (spaceT >= 0.24) keys.sprintHeld = true; }
    var dt = real;
    if (hitstop > 0) { hitstop -= real; dt = real * 0.04; }
    if (mode === 'play' || mode === 'dead' || mode === 'won') {
      if (!UIx.paused()) {
        if (buf) { buf.t -= dt; if (buf.t <= 0) buf = null; }
        updateKnight(dt); updateBoss(dt); updateFires(dt);
        if (!fight && p.y < GATE.y - 0.4 && mode === 'play') startFight();
      }
    }
    poseKnight(real); poseBoss(real);
    var focus = { x: p.x, y: p.y - 0.6 };
    if (locked && b && fight && b.s !== 'dying') { focus.x = p.x + (b.x - p.x) * 0.35; focus.y = p.y + (b.y - p.y) * 0.35 - 0.6; focus.x = clamp(focus.x, p.x - 5, p.x + 5); focus.y = clamp(focus.y, p.y - 3.6, p.y + 2); World.cam.wantDist = clamp(16 + dist(p, b) * 0.4, 17, 23); }
    else World.cam.wantDist = fight ? 18 : 13;
    World.update(UIx.paused() ? 0 : real, focus);
    World.render();
    UIx.frame(real, p, b, locked && fight, nearSpot(), fight);
  }
  function start() {
    mode = 'play'; stats.t0 = Date.now(); World.snap(p.x, p.y - 2); Sound.music('camp');
    setTimeout(function () { UIx.toast(UIx.touch ? '왼쪽을 끌어 이동, 오른쪽 단추로 싸운다' : 'WASD 이동 · 좌클릭/J 공격 · 우클릭/K 강공격 · Space 구르기 · Shift 막기 · R 회복'); }, 900);
  }
  function boot() {
    bind(); UIx.init();
    World.init(document.getElementById('gl'), function (q) { UIx.loading(q); }).then(function () {
      buildWorld(); p = newKnight(); b = newBoss(); World.cam.dist = 12; World.cam.wantDist = 12; World.snap(START.x, START.y - 2);
      UIx.loading(1); UIx.title();
      requestAnimationFrame(loop);
    });
  }
  setTimeout(boot, 0);
  return {
    start: start, get p() { return p; }, get b() { return b; }, get mode() { return mode; }, get locked() { return locked; }, get fight() { return fight; }, FLASKS: FLASKS, BOSS_HP: BOSS_HP, POISE: POISE, P_MAX: P_MAX,
    __debug: { state: function () { return { px: p.x, py: p.y, ps: p.s, hp: p.hp, st: p.st, fl: p.flasks, bx: b.x, by: b.y, bs: b.s, bh: b.hp, atk: b.atkName, bt: b.t, hit: b.atk && b.atk.hit, dash: b.atk && b.atk.dash && b.atk.dash[0], face: b.face, phase: b.phase, h: b.h, lx: b.leapTo && b.leapTo.x, ly: b.leapTo && b.leapTo.y, mode: mode, fight: fight, fires: fires.map(function (f) { return [f.x, f.y, f.r]; }) }; }, press: press, keys: keys, startFight: startFight, interact: interact, damageBoss: function (n) { damageBoss(n, 0, false); }, startAttack: function (n) { startAttack(n); }, setPos: function (x, y) { p.x = x; p.y = y; } }
  };
})();
