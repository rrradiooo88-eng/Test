// 갈림길 여관 — exploration, story runner and turn-based tactical combat.
'use strict';
var Game = (function () {
  var SAVE_KEY = 'inn-crossroads-v1';
  var S = null;            // persistent state
  var L = null;            // current map
  var units = [], npcs = [], objs = [], solid = {}, mode = 'title', leader = null, trail = [];
  var C = null;            // combat state
  var hover = null, aim = null, pick = null, last = performance.now(), busy = 0;
  var held = {};

  /* ---------- state ---------- */
  function newState() {
    var p = {}; PARTY_ORDER.forEach(function (k) { var h = HEROES[k]; p[k] = { hp: h.hp, slots: JSON.parse(JSON.stringify(h.slots)), uses: { secondWind: 1, surge: 1, dawn: 1 } }; });
    return { party: p, inv: { potion: 3 }, gold: 20, flags: {}, quests: { main: { t: '갈림길에 도착했다. 꺼진 등불탑 쪽이 소란스럽다', done: false } }, map: 'village', pos: null,
      leader: 'kai', done: {}, found: {}, opened: {}, stats: { pass: 0, fail: 0, kills: 0, rounds: 0, t0: Date.now() }, wyrm: null };
  }
  function save() { if (!S || mode === 'title' || mode === 'combat' || mode === 'ending') return; try { syncParty(); S.pos = leader ? [leader.x, leader.y] : S.pos; localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }

  /* ---------- map ---------- */
  function key(x, y) { return x + ',' + y; }
  function walkTile(x, y) { return World.isFloor(x, y) && !solid[key(x, y)]; }
  function enterMap(id, at, then) {
    mode = 'trans';
    UI.fade(function () {
      units.forEach(function (u) { u.spr.remove(); }); units = []; npcs = []; objs = []; solid = {}; trail = [];
      L = MAPS[id](); S.map = id;
      World.build(L.g, L.kind);
      L.props.forEach(function (p) {
        var def = OBJ[p[0]]; if (p[3] === 'gate' && S.flags.gateOpen) return;
        if (p[3] === 'tower' && S.flags.lit) def = OBJ.towerOn;
        if (p[3] === 'mchest' && S.opened.mchest) def = OBJ.chestOpen;
        var o = World.prop(def, p[1], p[2], { flip: (p[0] === 'pine' || p[0] === 'oak' || p[0] === 'rock' || p[0] === 'bush') && Math.random() < 0.5 });
        o.tag = p[3]; o.type = p[0]; objs.push(o);
        if (def.solid) { var fx0 = Math.round(p[1] - (def.fw - 1) / 2), fy0 = Math.round(p[2]) - def.fh + 1; for (var yy = 0; yy < def.fh; yy++) for (var xx = 0; xx < def.fw; xx++) solid[key(fx0 + xx, fy0 + yy)] = o; }
      });
      if (id === 'village') addSpecial();
      L.npcs.forEach(function (n) { spawnNpc(n); });
      // monsters standing on the map before a fight
      var encs = L.encounters || {}; if (id === 'village') encs = { bats: [['bat', 15, 13], ['bat', 19, 14], ['bat', 18, 10]] };
      L.encounters = encs;
      Object.keys(encs).forEach(function (e) {
        if (S.done[e] || (e === 'lair' && S.wyrm)) { if (e === 'lair' && S.wyrm === 'sleeping') spawnMon('wyrm', 14.5, 3.5, null).sleeping = true; return; }
        encs[e].forEach(function (m) { if (m[0] === 'cultist' && S.flags.cultFled) return; spawnMon(m[0], m[1], m[2], e); });
      });
      PARTY_ORDER.forEach(function (k, i) { spawnHero(k, at[0] - i * 0.3, at[1] + i * 0.9); });
      leader = units.filter(function (u) { return u.key === S.leader; })[0] || units.filter(function (u) { return u.hero; })[0];
      placeParty(at[0], at[1]);
      World.snap(leader.x, leader.y);
      UI.clearMarks(); UI.place(L.name, L.sub); Sound.music(L.music);
      mode = 'explore'; UI.party(); save();
      if (then) then();
    });
  }
  function addSpecial() {
    // the inn door is an interactable spot in front of the porch
    objs.push({ tag: 'innDoor', x: 9, y: 12, spr: null, label: '여관' });
  }
  function placeParty(x, y) {
    var hs = units.filter(function (u) { return u.hero; }), spots = freeAround(Math.round(x), Math.round(y), hs.length);
    hs.sort(function (a, b) { return a === leader ? -1 : b === leader ? 1 : 0; });
    hs.forEach(function (h, i) { var s = spots[i] || [Math.round(x), Math.round(y)]; h.x = i === 0 ? x : s[0]; h.y = i === 0 ? y : s[1]; h.path = []; });
    trail = [];
  }
  function freeAround(cx, cy, n, occ) {
    var out = [], seen = {}, q = [[cx, cy]]; seen[key(cx, cy)] = 1;
    while (q.length && out.length < n) {
      var c = q.shift();
      if (walkTile(c[0], c[1]) && !(occ && occ[key(c[0], c[1])])) out.push(c);
      [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (d) { var k = key(c[0] + d[0], c[1] + d[1]); if (!seen[k] && Math.abs(c[0] + d[0] - cx) < 8 && Math.abs(c[1] + d[1] - cy) < 8) { seen[k] = 1; q.push([c[0] + d[0], c[1] + d[1]]); } });
    }
    return out;
  }

  /* ---------- units ---------- */
  function spawnHero(k, x, y) {
    var d = HEROES[k], st = S.party[k];
    var u = { key: k, hero: true, team: 'party', name: d.name, d: d, x: x, y: y, hp: st.hp, maxHp: d.hp, ac: d.ac, spd: d.spd, st: d.st, prof: d.prof, saves: d.saves, weapon: d.weapon, spellAb: d.spellAb,
      cond: {}, face: 1, dir: 'down', anim: 0, path: [], size: 1, pose: null, poseT: 0 };
    if (u.hp <= 0) { u.hp = 1; }
    u.spr = new World.Sprite(d.atlas, null, d.h, { xray: 0xffd27a });
    u.shadow = World.shadowBlob(0.9);
    units.push(u); return u;
  }
  function spawnMon(type, x, y, enc) {
    var d = MON[type];
    var u = { key: type, hero: false, team: 'enemy', name: d.name, d: d, x: x, y: y, hp: d.hp, maxHp: d.hp, ac: d.ac, spd: d.spd, st: d.st, prof: [], saves: [],
      cond: {}, face: x > 17 ? -1 : 1, anim: Math.random() * 5, path: [], size: d.size || 1, enc: enc, pose: null, poseT: 0, fly: d.fly };
    u.spr = new World.Sprite(d.a, d.fr, d.h, { tilt: d.boss ? 0.75 : 1 });
    u.shadow = World.shadowBlob(d.boss ? 3.2 : d.h * 0.8);
    units.push(u); return u;
  }
  function spawnNpc(n) {
    var k = n[0], tag = n[3];
    if (tag === 'tobyForest' && S.flags.tobySaved) return;
    if (tag === 'tobyHome' && !S.flags.tobySaved) return;
    var idx = { hana: 0, maru: 1, dor: 2, doyun: 3, bora: 4, moon: 5, toby: 6, miu: 7 }[k];
    var o = { key: k, x: n[1], y: n[2], tag: tag, home: [n[1], n[2]], face: 1 };
    o.spr = new World.Sprite('npc', [0, 1, 2, 3, 4, 5, 6, 7], k === 'toby' || k === 'miu' ? 1.15 : k === 'dor' ? 1.75 : 1.6, {}); o.spr.set(idx, false); o.frame = idx;
    o.shadow = World.shadowBlob(0.8);
    solid[key(Math.round(o.x), Math.round(o.y))] = o;
    npcs.push(o);
  }
  function alive(u) { return u && u.hp > 0 && !u.dead; }
  function up(u) { return alive(u) && !u.cond.down; }
  function heroes() { return units.filter(function (u) { return u.hero; }); }
  function tilesOf(u, x, y) { x = x === undefined ? u.tx : x; y = y === undefined ? u.ty : y; if (u.size === 2) return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]; return [[x, y]]; }
  function centerOf(u, x, y) { x = x === undefined ? u.tx : x; y = y === undefined ? u.ty : y; return u.size === 2 ? { x: x + 0.5, y: y + 0.5 } : { x: x, y: y }; }
  function dist(a, b) {
    if (C && a.tx !== undefined && b.tx !== undefined) { var best = 99; tilesOf(a).forEach(function (p) { tilesOf(b).forEach(function (q) { best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1])); }); }); return best; }
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function distFrom(u, x, y, b) { var best = 99; tilesOf(u, x, y).forEach(function (p) { tilesOf(b).forEach(function (q) { best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1])); }); }); return best; }

  /* ---------- pathfinding (exploration) ---------- */
  function astar(sx, sy, gx, gy, adj) {
    var start = key(sx, sy), open = [[sx, sy, 0, 0]], came = {}, cost = {}; cost[start] = 0;
    var goalOk = function (x, y) { return adj ? Math.max(Math.abs(x - gx), Math.abs(y - gy)) <= 1 && !(x === gx && y === gy) : x === gx && y === gy; };
    var n = 0;
    while (open.length && n++ < 4000) {
      open.sort(function (a, b) { return a[3] - b[3]; }); var c = open.shift();
      if (goalOk(c[0], c[1])) { var path = [], k = key(c[0], c[1]); while (k !== start) { var p = k.split(','); path.unshift([+p[0], +p[1]]); k = came[k]; } return path; }
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue; var nx = c[0] + dx, ny = c[1] + dy;
        if (!walkTile(nx, ny)) continue; if (dx && dy && (!walkTile(c[0] + dx, c[1]) || !walkTile(c[0], c[1] + dy))) continue;
        var nk = key(nx, ny), nc = cost[key(c[0], c[1])] + (dx && dy ? 1.41 : 1);
        if (cost[nk] === undefined || nc < cost[nk]) { cost[nk] = nc; came[nk] = key(c[0], c[1]); open.push([nx, ny, nc, nc + Math.hypot(gx - nx, gy - ny)]); }
      }
    }
    return null;
  }

  /* ---------- input ---------- */
  var KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function bindInput() {
    var cv = document.getElementById('gl');
    window.addEventListener('keydown', function (e) {
      Sound.resume();
      if (UI.key(e)) { e.preventDefault(); return; }
      var k = KEYS[e.code]; if (k) { held[k] = true; e.preventDefault(); if (mode === 'combat') World.cam.free = true; return; }
      if (mode === 'combat' && isPlayerTurn()) {
        if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); endTurn(); }
        else if (e.code === 'Escape' || e.code === 'KeyX') { if (aim) { setAim(null); } else UI.toggle('menu'); }
        else if (/^Digit[1-9]$/.test(e.code)) { var list = C.cur.d.acts, a = list[+e.code.slice(5) - 1]; if (a) chooseAct(a); }
        else if (e.code === 'KeyC') { World.cam.free = false; World.look(C.cur.x, C.cur.y); }
      } else if (mode === 'explore') {
        if (e.code === 'KeyI') UI.toggle('inv'); else if (e.code === 'KeyJ') UI.toggle('journal'); else if (e.code === 'KeyK' || e.code === 'KeyC') UI.toggle('char'); else if (e.code === 'Escape') UI.toggle('menu');
        else if (e.code === 'Tab') { e.preventDefault(); cycleLeader(); }
      }
    });
    window.addEventListener('keyup', function (e) { var k = KEYS[e.code]; if (k) held[k] = false; });
    window.addEventListener('blur', function () { for (var k in held) held[k] = false; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); World.cam.zoom = Math.max(0.6, Math.min(1.5, World.cam.zoom * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: false });
    cv.addEventListener('mousemove', function (e) { pointer(e.clientX, e.clientY, false); });
    cv.addEventListener('mouseleave', function () { hover = null; UI.hideTip(); });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); if (aim) setAim(null); });
    var touchMoved = false, tx0 = 0, ty0 = 0, camx = 0, camz = 0, pinch = 0;
    cv.addEventListener('touchstart', function (e) {
      Sound.resume(); touchMoved = false;
      if (e.touches.length === 2) { pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); return; }
      tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; camx = World.cam.tx; camz = World.cam.tz;
    }, { passive: true });
    cv.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinch) { var p = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); World.cam.zoom = Math.max(0.6, Math.min(1.5, World.cam.zoom * pinch / p)); pinch = p; touchMoved = true; return; }
      var dx = e.touches[0].clientX - tx0, dy = e.touches[0].clientY - ty0;
      if (Math.hypot(dx, dy) > 14) { touchMoved = true; World.cam.free = true; var k = 24 / window.innerHeight * World.cam.zoom; World.cam.tx = camx - dx * k; World.cam.tz = camz - dy * k * 1.3; }
    }, { passive: true });
    cv.addEventListener('touchend', function (e) {
      if (e.touches.length) return; pinch = 0;
      if (touchMoved) return;
      var t = e.changedTouches[0];
      // tap: first tap previews, second tap on the same thing confirms
      var h = pointer(t.clientX, t.clientY, true);
      if (mode === 'combat' && isPlayerTurn()) { if (pick && h && pick.k === h.k) { click(h); pick = null; } else { pick = h; } }
      else { click(h); }
      e.preventDefault();
    });
    cv.addEventListener('click', function (e) { if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; var h = pointer(e.clientX, e.clientY, false); click(h); });
  }
  // what is under the cursor: a unit, an npc, an object or a tile
  function pointer(sx, sy, touch) {
    if (mode !== 'explore' && mode !== 'combat') { hover = null; return null; }
    var best = null, bd = 1e9;
    function test(o, kind, h, w) {
      if (!o.spr && kind !== 'obj') return;
      var base = World.project(o.x, World.hAt(o.x, o.y), o.y), top = World.project(o.x, World.hAt(o.x, o.y) + h, o.y);
      var hh = base.y - top.y, ww = Math.max(28, hh * w);
      if (sx > base.x - ww / 2 && sx < base.x + ww / 2 && sy > top.y && sy < base.y + 10) { var d = Math.abs(sx - base.x) + (kind === 'obj' ? 60 : 0); if (d < bd) { bd = d; best = { kind: kind, o: o, k: kind + (o.key || o.tag) + o.x + o.y }; } }
    }
    units.forEach(function (u) { if (!u.dead) test(u, 'unit', u.d.h || 1.5, u.d.boss ? 0.9 : 0.5); });
    if (mode === 'explore') { npcs.forEach(function (n) { test(n, 'npc', 1.5, 0.45); }); objs.forEach(function (o) { if (interactable(o)) test(o, 'obj', o.type === 'chest' || o.type === 'chestOpen' ? 1 : o.tag === 'innDoor' ? 2.2 : 1.2, 0.8); }); }
    if (!best) { var g = World.toGround(sx, sy); if (g) { var tx = Math.round(g.x), ty = Math.round(g.y); best = { kind: 'tile', x: tx, y: ty, k: 'tile' + tx + ',' + ty }; } }
    hover = best; hover && (hover.sx = sx, hover.sy = sy);
    return best;
  }
  function interactable(o) { return o.tag === 'gate' || o.tag === 'innDoor' || (o.tag === 'mchest' && !S.opened.mchest) || o.tag === 'tower' || o.tag === 'hidden'; }
  function cycleLeader() { var hs = heroes(), i = hs.indexOf(leader); setLeader(hs[(i + 1) % hs.length].key); }
  function setLeader(k) {
    if (mode !== 'explore') return;
    var u = units.filter(function (x) { return x.key === k; })[0]; if (!u) return;
    var old = leader; leader = u; S.leader = k; u.path = []; trail = [];
    if (old && old !== u) old.path = [];
    UI.party(); Sound.play('cursor');
  }

  function click(h) {
    if (!h) return;
    Sound.resume();
    if (mode === 'explore') return exploreClick(h);
    if (mode === 'combat' && isPlayerTurn() && !busy) return combatClick(h);
  }

  /* ---------- exploration ---------- */
  function exploreClick(h) {
    var tgt = null, act = null;
    if (h.kind === 'npc') { tgt = [Math.round(h.o.x), Math.round(h.o.y)]; act = function () { talkTo(h.o); }; }
    else if (h.kind === 'obj') { tgt = [Math.round(h.o.x), Math.round(h.o.y)]; act = function () { useObj(h.o); }; }
    else if (h.kind === 'unit' && !h.o.hero) { tgt = [Math.round(h.o.x), Math.round(h.o.y)]; act = function () { UI.toast(h.o.name + ' — 아직 이쪽을 눈치채지 못했다'); }; }
    else if (h.kind === 'unit' && h.o.hero) { setLeader(h.o.key); return; }
    else if (h.kind === 'tile') {
      if (!walkTile(h.x, h.y)) return;
      var p = astar(Math.round(leader.x), Math.round(leader.y), h.x, h.y); if (p) { leader.path = p; leader.onArrive = null; UI.mark(h.x, h.y); }
      return;
    }
    if (tgt) {
      var lx = Math.round(leader.x), ly = Math.round(leader.y);
      if (Math.max(Math.abs(lx - tgt[0]), Math.abs(ly - tgt[1])) <= 1 && !(lx === tgt[0] && ly === tgt[1])) { leader.path = []; act(); return; }
      var p2 = astar(lx, ly, tgt[0], tgt[1], true);
      if (p2) { leader.path = p2; leader.onArrive = act; } else UI.toast('거기까지 갈 길이 없다');
    }
  }
  function talkTo(n) {
    var hd = n.x - leader.x; leader.face = hd >= 0 ? 1 : -1; n.face = hd > 0 ? -1 : 1;
    var id = n.key === 'toby' ? 'toby' : n.key;
    if (n.key === 'hana' && !S.flags.batsWon) id = 'hanaFirst';
    run(S.flags['seen_' + id] || !STORY[id].first ? id : STORY[id].first);
    S.flags['seen_' + id] = 1;
  }
  function useObj(o) {
    if (o.tag === 'gate') run('gate');
    else if (o.tag === 'innDoor') run(S.flags.metHana ? 'hana' : 'hanaFirst');
    else if (o.tag === 'tower') run('bora');
    else if (o.tag === 'mchest') openChest(o);
  }
  function openChest(o) {
    if (S.opened.mchest) return;
    var best = bestFor('손재주'), best2 = bestFor('운동');
    UI.dialogue([['sys', '단단히 잠긴 광부의 상자다.']], [
      { t: '[손재주] 자물쇠를 딴다.', check: { skill: '손재주', dc: 13 }, passF: function () { lootChest(o); }, failF: function () { UI.toast('자물쇠가 꿈쩍도 하지 않는다'); }, once: 'chestPick' },
      { t: '[운동] 뚜껑을 부순다.', check: { skill: '운동', dc: 14 }, passF: function () { lootChest(o); }, failF: function () { UI.toast('손만 아프다'); }, once: 'chestSmash' },
      { t: '그냥 둔다.', end: true }
    ]);
  }
  function lootChest(o) {
    S.opened.mchest = 1; World.swapProp(o, OBJ.chestOpen); Sound.play('chest');
    give('potion', 1); gold(40); UI.toast('상자 안: 금화 40냥, 회복 물약'); save();
  }

  function moveExplore(dt) {
    if (!leader) return;
    var spd = 3.6, mx = (held.right ? 1 : 0) - (held.left ? 1 : 0), my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    if ((mx || my) && !UI.blocking()) {
      leader.path = []; leader.onArrive = null;
      var m = Math.hypot(mx, my), nx = leader.x + mx / m * spd * dt, ny = leader.y + my / m * spd * dt;
      if (walkTile(Math.round(nx), Math.round(leader.y))) leader.x = nx;
      if (walkTile(Math.round(leader.x), Math.round(ny))) leader.y = ny;
      setDir(leader, mx, my); leader.moving = true;
    } else if (leader.path.length) {
      var t = leader.path[0], dx = t[0] - leader.x, dy = t[1] - leader.y, d = Math.hypot(dx, dy), st = spd * dt;
      if (d <= st) { leader.x = t[0]; leader.y = t[1]; leader.path.shift(); if (!leader.path.length) { UI.clearMarks(); if (leader.onArrive) { var a = leader.onArrive; leader.onArrive = null; a(); } } }
      else { leader.x += dx / d * st; leader.y += dy / d * st; }
      setDir(leader, dx, dy); leader.moving = true;
    } else leader.moving = false;
    // breadcrumb trail for followers
    var lt = trail[0];
    if (!lt || Math.hypot(lt[0] - leader.x, lt[1] - leader.y) > 0.12) { trail.unshift([leader.x, leader.y]); if (trail.length > 60) trail.pop(); }
    heroes().forEach(function (h, i) {
      if (h === leader) return;
      var idx = heroes().filter(function (x) { return x !== leader; }).indexOf(h), want = trail[Math.min(trail.length - 1, (idx + 1) * 8)];
      if (!want) return;
      var dx = want[0] - h.x, dy = want[1] - h.y, d = Math.hypot(dx, dy);
      if (d > 0.08) { var s = Math.min(d, spd * 1.15 * dt * (d > 1.5 ? 1.6 : 1)); h.x += dx / d * s; h.y += dy / d * s; setDir(h, dx, dy); h.moving = true; } else h.moving = false;
    });
    checkSpots();
  }
  function setDir(u, dx, dy) {
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return;
    if (Math.abs(dx) > Math.abs(dy) * 0.8) { u.dir = 'side'; u.face = dx > 0 ? 1 : -1; } else u.dir = dy < 0 ? 'up' : 'down';
  }
  function checkSpots() {
    var lx = Math.round(leader.x), ly = Math.round(leader.y);
    (L.exits || []).forEach(function (e) {
      if (lx >= e.x0 && lx <= e.x1 && ly >= e.y0 && ly <= e.y1) {
        if (e.msg) { if (!leader.msgLock) { leader.msgLock = 1; run(e.msg); leader.path = []; leader.y -= 0.6; } return; }
        if (e.need && !S.flags[e.need]) return;
        S.leader = leader.key; enterMap(e.to, e.at);
      }
    });
    if (ly < 25) leader.msgLock = 0;
    (L.triggers || []).forEach(function (t) {
      if (S.done['trig_' + t.id] || UI.blocking()) return;
      if (t.id === 'lair' && S.wyrm) return;
      if (t.id === 'hall' && S.done.hall) return;
      if (Math.hypot(leader.x - t.x, leader.y - t.y) < t.r) {
        S.done['trig_' + t.id] = 1; leader.path = []; heroes().forEach(function (h) { h.path = []; });
        run(t.id);
      }
    });
    (L.hidden || []).forEach(function (hd) {
      if (S.found[hd.id] === undefined && Math.hypot(leader.x - hd.x, leader.y - hd.y) < 2.6) {
        var b = bestFor('지각'), r = Rules.d20(0), tot = r.r + b.bonus, ok = tot >= hd.dc;
        S.found[hd.id] = ok ? 1 : 0;
        if (ok) {
          UI.toast('<b>' + b.u.name + '</b>의 지각 ' + r.r + Rules.sign(b.bonus) + ' = ' + tot + ' (DC ' + hd.dc + ') — 무언가를 발견했다!', 'good');
          World.sparks(hd.x, hd.y, 0.3, 0xffe08a, 30, 2, 1, -1); World.ring(hd.x, hd.y, 1.2, 0xffe08a, 0.8); Sound.play('chest');
          UI.toast(hd.text);
          if (hd.gold) gold(hd.gold); if (hd.item) give(hd.item, hd.n || 1); if (hd.chest) { gold(25); give('potion', 2); }
          S.stats.pass++;
        }
        save();
      }
    });
  }

  /* ---------- story runner ---------- */
  var G = {
    flag: function (k) { return S.flags[k]; }, set: function (k, v) { if (k === 'wyrm') { S.wyrm = v; return; } S.flags[k] = v === undefined ? 1 : v; },
    give: function (k, n) { give(k, n); }, has: function (k) { return (S.inv[k] || 0) > 0; }, gold: function (n) { if (n) gold(n); return S.gold; },
    quest: function (id, t, done) { S.quests[id] = { t: t, done: !!done }; UI.toast((done ? '✓ ' : '일지 갱신 · ') + t, done ? 'good' : 'quest'); Sound.play('ready'); },
    toast: function (t) { UI.toast(t); },
    fight: function (enc, after) { UI.closeDialogue(); setTimeout(function () { startCombat(enc, after); }, 250); },
    after: function (id) { G._next = id; },
    dismiss: function (enc) { units.filter(function (u) { return u.enc === enc; }).forEach(function (u) { u.fleeing = true; }); S.done[enc] = 1; },
    rest: function () { heroes().forEach(function (h) { h.hp = h.maxHp; h.cond = {}; }); PARTY_ORDER.forEach(function (k) { var st = S.party[k]; st.slots = JSON.parse(JSON.stringify(HEROES[k].slots)); st.uses = { secondWind: 1, surge: 1, dawn: 1 }; }); Sound.play('heal'); UI.party(); },
    openGate: function () { S.flags.gateOpen = 1; objs.filter(function (o) { return o.tag === 'gate'; }).forEach(function (o) { World.removeProp(o); for (var k in solid) if (solid[k] === o) delete solid[k]; }); Sound.play('door'); G.quest('heart', '옛 갱도의 철문이 열렸다. 북쪽 갱도로 들어간다'); },
    moveToby: function () { npcs.filter(function (n) { return n.key === 'toby'; }).forEach(function (n) { n.leaving = true; }); },
    cultFlees: function () { S.flags.cultFled = 1; units.filter(function (u) { return u.key === 'cultist'; }).forEach(function (u) { u.fleeing = true; u.enc = null; }); },
    sleepWyrm: function () { units.filter(function (u) { return u.key === 'wyrm'; }).forEach(function (u) { u.sleeping = true; u.enc = null; }); S.done.lair = 1; },
    relight: function () { UI.closeDialogue(); relight(); },
    ending: function (k) { UI.closeDialogue(); setTimeout(function () { finish(k); }, 600); }
  };
  function bestFor(skill) {
    var best = null; heroes().forEach(function (h) { if (h.cond.down) return; var b = Rules.skillBonus(h, skill); if (!best || b > best.bonus) best = { u: h, bonus: b }; });
    return best || { u: heroes()[0], bonus: 0 };
  }
  function run(id) {
    var n = STORY[id]; if (!n) return;
    if (mode === 'combat') return;
    G._next = null;
    var lines = n.lines.map(function (l) { return typeof l === 'function' ? l(G) : l; });
    UI.dialogue(lines, n.choices ? n.choices.filter(function (c) { return (!c.need || c.need(G)) && !(c.once && S.flags['once_' + c.once]); }).map(function (c) {
      return { t: c.t, check: c.check, end: c.end, once: c.once,
        passF: function () { if (c.act) c.act(G); run(c.pass); }, failF: function () { run(c.fail); },
        go: function () { if (c.act) c.act(G); if (c.go) run(c.go); } };
    }) : null, n.bg, function () { // after lines
      if (n.act) n.act(G);
      if (G._next) { var nx = G._next; G._next = null; setTimeout(function () { run(nx); }, 50); return true; }
      if (n.go && !n.choices) { run(n.go); return true; }
      return false;
    });
    if (n.first === undefined) S.flags['seen_' + id] = 1;
  }
  // a check from a dialogue choice
  function check(c, cb) {
    var b = bestFor(c.check.skill), adv = c.check.adv && c.check.adv(G) ? 1 : 0;
    var r = Rules.d20(adv), tot = r.r + b.bonus, ok = r.r === 20 || (r.r !== 1 && tot >= c.check.dc);
    if (ok) S.stats.pass++; else S.stats.fail++;
    if (c.once) S.flags['once_' + c.once] = 1;
    UI.dice({ who: b.u, skill: c.check.skill, bonus: b.bonus, dc: c.check.dc, roll: r, total: tot, ok: ok, adv: adv }, function () { cb(ok); });
  }
  function checkInfo(c) { var b = bestFor(c.skill), adv = c.adv && c.adv(G) ? 1 : 0; return { who: b.u, bonus: b.bonus, adv: adv, p: Rules.chance(b.bonus, c.dc, adv, false) }; }

  function give(k, n) { S.inv[k] = (S.inv[k] || 0) + (n || 1); if (S.inv[k] <= 0) delete S.inv[k]; UI.party(); }
  function gold(n) { S.gold += n; if (n > 0) Sound.play('coin'); UI.party(); }

  /* ---------- tower & endings ---------- */
  function relight() {
    var t = objs.filter(function (o) { return o.tag === 'tower'; })[0];
    mode = 'cine'; S.inv.heart = 0; S.inv.oil = 0; delete S.inv.heart; delete S.inv.oil;
    World.look(t.x, t.y); Sound.music(null);
    setTimeout(function () { World.beam(t.x, t.y - 0.6, 0xffd27a, 1.4); World.shake(0.3); Sound.play('burst'); World.sparks(t.x, t.y, 5.8, 0xffd27a, 120, 5, 2.2, 1); }, 700);
    setTimeout(function () { World.swapProp(t, OBJ.towerOn); S.flags.lit = 1; Sound.play('win'); UI.banner('등불이 다시 켜졌다', '갈림길에 빛이 돌아왔다'); }, 1300);
    setTimeout(function () { finish(S.wyrm === 'slain' ? 'slayer' : 'light'); }, 5200);
  }
  function finish(kind) {
    mode = 'ending'; Sound.music('victory');
    var st = S.stats; st.mins = Math.max(1, Math.round((Date.now() - st.t0) / 60000));
    UI.ending(kind, st); try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }

  /* =====================================================================
     COMBAT
     ===================================================================== */
  function isPlayerTurn() { return C && C.cur && C.cur.hero && !C.over; }
  function startCombat(enc, after) {
    var foes = units.filter(function (u) { return u.enc === enc || (enc === 'hallSkel' && u.enc === 'hall' && u.key === 'skel'); });
    if (enc === 'hallSkel') enc = 'hall';
    if (!foes.length) { if (after) run(after); return; }
    syncParty(); snapshot = JSON.stringify(S); snapPos = [leader.x, leader.y];
    mode = 'combat'; World.cam.free = false; UI.clearMarks();
    C = { enc: enc, after: after, round: 1, order: [], i: -1, cur: null, over: false };
    // snap everyone to tiles
    var occ = {};
    foes.concat(heroes()).forEach(function (u) {
      var x = Math.round(u.x - (u.size === 2 ? 0.5 : 0)), y = Math.round(u.y - (u.size === 2 ? 0.5 : 0));
      if (u.size !== 2) { var s = freeAround(x, y, 1, occ)[0] || [x, y]; x = s[0]; y = s[1]; }
      u.tx = x; u.ty = y; tilesOf(u).forEach(function (p) { occ[key(p[0], p[1])] = u; });
      u.path = []; u.moving = false; u.cond.prone = 0; u.cond.blessed = 0;
      var c = centerOf(u); u.gx = c.x; u.gy = c.y;
    });
    C.units = foes.concat(heroes());
    C.units.forEach(function (u) { u.ini = Rules.d20(0).r + Rules.mod(u.st.dex); u.ring = World.groundRing(u.hero ? 0x7fc8ff : 0xff6a4a, u.size === 2 ? 2.6 : 1.1, 0.0); });
    C.order = C.units.slice().sort(function (a, b) { return b.ini - a.ini || (a.hero ? -1 : 1); });
    Sound.music(enc === 'lair' ? 'boss' : 'battle'); Sound.play('enc');
    UI.banner('전투 개시', '우선권: ' + C.order.map(function (u) { return u.name + ' ' + u.ini; }).join(' · '));
    UI.log('<b class="hd">— 전투 개시 —</b>');
    C.order.forEach(function (u) { UI.log(u.name + ' 우선권 d20+' + Rules.mod(u.st.dex) + ' = <b>' + u.ini + '</b>'); });
    UI.combat(true);
    setTimeout(nextTurn, 1300);
  }
  var snapshot = null, snapPos = null;
  function living(team) { return C.units.filter(function (u) { return alive(u) && !u.gone && (!team || u.team === team); }); }
  function nextTurn() {
    if (!C || C.over) return;
    if (checkEnd()) return;
    C.i++;
    if (C.i >= C.order.length) { C.i = 0; C.round++; S.stats.rounds++; UI.log('<b class="hd">— ' + C.round + '라운드 —</b>'); }
    var u = C.order[C.i];
    if (!alive(u) || u.gone) return nextTurn();
    C.cur = u; u.act = 1; u.bonus = 1; u.move = u.spd; u.reaction = 1; u.dashed = 0; setAim(null);
    World.cam.free = false; World.look(u.gx, u.gy);
    UI.turn(C.order, u);
    // start of turn effects
    if (u.cond.burning) { var bd = Rules.roll('1d4'); UI.log(u.name + ' 불붙음 피해 ' + bd.total); hurt(u, bd.total, '화염', null); u.cond.burning--; if (!alive(u)) return setTimeout(nextTurn, 600); }
    if (u.cond.down) { UI.log(u.name + '은(는) 쓰러져 있다.'); return setTimeout(nextTurn, 500); }
    if (u.cond.asleep) { UI.float(u, '쿨쿨…', 'info'); UI.log(u.name + '은(는) 잠들어 있다.'); return setTimeout(nextTurn, 700); }
    if (u.hero) { UI.hotbar(u); Sound.play('ready'); refreshAim(); }
    else { UI.hotbar(null); setTimeout(function () { aiTurn(u); }, 550); }
  }
  function endTurn() {
    if (!C || busy) return; if (C.cur && C.cur.hero) { UI.hotbar(null); }
    World.paint({}); setAim(null); setTimeout(nextTurn, 150);
  }
  function checkEnd() {
    if (!living('enemy').length) { victory(); return true; }
    if (!heroes().some(up)) { defeat(); return true; }
    return false;
  }
  function victory() {
    C.over = true; UI.hotbar(null); World.paint({});
    var enc = C.enc, after = C.after; S.done[enc] = 1;
    var reward = { bats: 15, wolves: 20, hall: 40, lair: 120 }[enc] || 0;
    heroes().forEach(function (h) { if (h.cond.down) { h.cond = {}; h.hp = 1; } h.cond = {}; });
    C.units.forEach(function (u) { if (u.ring) { World.drop(u.ring); u.ring = null; } u.cond.asleep = 0; u.cond.prone = 0; });
    units.filter(function (u) { return u.gone || u.dead; }).forEach(function (u) { u.spr.remove(); World.drop(u.shadow); });
    units = units.filter(function (u) { return !u.gone && !u.dead; });
    Sound.music(null); Sound.play('win'); UI.banner('승리', reward ? '금화 ' + reward + '냥' : ''); UI.log('<b class="hd">— 승리 —</b>');
    if (reward) S.gold += reward;
    if (enc === 'hall' && !S.flags.cultFled && !S.flags.letter) { S.flags.letter = 1; give('letter', 1); setTimeout(function () { UI.toast('신도의 품에서 편지 한 장이 떨어졌다', 'quest'); }, 900); }
    syncParty();
    setTimeout(function () { C = null; mode = 'explore'; UI.combat(false); UI.party(); Sound.music(L.music); placeParty(leader.x, leader.y); if (after) run(after); save(); }, 2200);
  }
  function defeat() {
    C.over = true; UI.hotbar(null); World.paint({}); Sound.music(null); Sound.play('death');
    UI.defeat(function () {
      var enc = C.enc, after = C.after; S = JSON.parse(snapshot); C = null; UI.combat(false);
      enterMap(S.map, snapPos, function () { setTimeout(function () { startCombat(enc === 'hall' && S.flags.cultFled ? 'hallSkel' : enc, after); }, 300); });
    });
  }
  function syncParty() { heroes().forEach(function (h) { S.party[h.key].hp = h.hp; }); }

  /* ---------- combat movement ---------- */
  function occMap(except) { var o = {}; C.units.forEach(function (u) { if (!alive(u) || u.gone || u === except) return; tilesOf(u).forEach(function (p) { o[key(p[0], p[1])] = u; }); }); return o; }
  function canStand(u, x, y, occ) { return tilesOf(u, x, y).every(function (p) { var o = occ[key(p[0], p[1])]; return walkTile(p[0], p[1]) && (!o || o === u); }); }
  function stepCost(u, x0, y0, x1, y1) { if (u.fly) return 1; var h0 = World.hAt(x0, y0), h1 = World.hAt(x1, y1); return h1 - h0 > 0.3 ? 2 : 1; }
  // Dijkstra over tiles from the unit; allies can be passed through but not stood on
  function reach(u, budget) {
    var occ = occMap(u), dist = {}, prev = {}, q = [[u.tx, u.ty, 0]]; dist[key(u.tx, u.ty)] = 0;
    while (q.length) {
      q.sort(function (a, b) { return a[2] - b[2]; }); var c = q.shift();
      if (c[2] > dist[key(c[0], c[1])]) continue;
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue; var nx = c[0] + dx, ny = c[1] + dy, k = key(nx, ny);
        var ok = tilesOf(u, nx, ny).every(function (p) { var o = occ[key(p[0], p[1])]; return walkTile(p[0], p[1]) && (!o || o.team === u.team); });
        if (!ok) continue;
        if (dx && dy && (!walkTile(c[0] + dx, c[1]) || !walkTile(c[0], c[1] + dy))) continue;
        var nc = c[2] + stepCost(u, c[0], c[1], nx, ny);
        if (nc > budget) continue;
        if (dist[k] === undefined || nc < dist[k]) { dist[k] = nc; prev[k] = key(c[0], c[1]); q.push([nx, ny, nc]); }
      }
    }
    // remove tiles occupied by allies (can't end there)
    var stand = {}; for (var kk in dist) { var p = kk.split(','); if (canStand(u, +p[0], +p[1], occ)) stand[kk] = dist[kk]; }
    return { dist: stand, all: dist, prev: prev };
  }
  function pathTo(R, x, y, u) { var k = key(x, y), out = []; if (R.all[k] === undefined) return null; while (k !== key(u.tx, u.ty)) { var p = k.split(','); out.unshift([+p[0], +p[1]]); k = R.prev[k]; } return out; }
  function moveBudget(u) { return u.move - (u.cond.prone ? Math.ceil(u.spd / 2) : 0); }
  // walk a path tile by tile; opportunity attacks fire when leaving an enemy's reach
  function walk(u, path, done) {
    if (u.cond.prone) { u.cond.prone = 0; u.move -= Math.ceil(u.spd / 2); UI.float(u, '일어남', 'info'); }
    busy++;
    var i = 0;
    function step() {
      if (!alive(u) || u.cond.down || i >= path.length) { busy--; u.moving = false; done && done(); return; }
      var p = path[i], from = [u.tx, u.ty];
      // who can make an opportunity attack?
      var threats = C.units.filter(function (e) { return alive(e) && !e.gone && e.team !== u.team && e.reaction && !e.cond.asleep && !e.cond.down && meleeReach(e) && distFrom(e, e.tx, e.ty, u) <= meleeReach(e) + 0.01 && distAfter(e, u, p) > meleeReach(e) + 0.01; });
      var go = function () {
        if (!alive(u) || u.cond.down) { busy--; u.moving = false; done && done(); return; }
        u.move -= stepCost(u, from[0], from[1], p[0], p[1]); u.tx = p[0]; u.ty = p[1];
        var c = centerOf(u); u.gx = c.x; u.gy = c.y; u.moving = true; setDir(u, c.x - u.x, c.y - u.y);
        Sound.play('step'); i++; setTimeout(step, 190);
      };
      if (threats.length) {
        var e = threats[0]; e.reaction = 0; UI.float(e, '기회 공격!', 'warn'); UI.log('<i>' + e.name + '의 기회 공격</i>');
        meleeAttack(e, u, go);
      } else go();
    }
    step();
  }
  function distAfter(e, u, p) { return distFrom(u, p[0], p[1], e); }
  function meleeReach(u) { if (u.hero) return 1.5; var m = u.d.atk.filter(function (a) { return !a.ranged; })[0]; return m ? m.reach : 0; }

  /* ---------- attacks ---------- */
  function advInfo(att, tgt, ranged) {
    var adv = [], why = [], hit = 0;
    if (tgt.cond.prone) { if (ranged) { adv.push(-1); why.push('대상 넘어짐(원거리 불리)'); } else { adv.push(1); why.push('대상 넘어짐'); } }
    if (tgt.cond.asleep) { adv.push(1); why.push('대상 잠듦'); }
    if (att.cond.prone) { adv.push(-1); why.push('넘어진 채 공격'); }
    if (ranged && C.units.some(function (e) { return alive(e) && !e.gone && e.team !== att.team && !e.cond.asleep && !e.cond.down && dist(e, att) <= 1.5; })) { adv.push(-1); why.push('적이 붙어 있음'); }
    if (!att.hero && att.d.pack && C.units.some(function (o) { return o !== att && alive(o) && o.team === att.team && !o.cond.asleep && dist(o, tgt) <= 1.5; })) { adv.push(1); why.push('무리 전술'); }
    if (ranged) {
      var ha = World.hAt(att.gx, att.gy), hb = World.hAt(tgt.gx, tgt.gy);
      if (ha - hb > 0.3) { hit += 2; why.push('고지대 +2'); } else if (hb - ha > 0.3) { hit -= 2; why.push('저지대 −2'); }
    }
    return { adv: Rules.combineAdv(adv), why: why, hit: hit };
  }
  function coverOf(att, tgt) {
    if (dist(att, tgt) <= 1.5) return 0;
    var dx = att.gx - tgt.gx, dy = att.gy - tgt.gy, m = Math.max(Math.abs(dx), Math.abs(dy)); if (!m) return 0;
    var cx = tgt.tx + Math.round(dx / m), cy = tgt.ty + Math.round(dy / m), o = solid[key(cx, cy)];
    if (o && o.def && o.def.cover) return 2;
    if (World.tileH(cx, cy) > 0.9 && World.hAt(tgt.gx, tgt.gy) < 0.3) return 2;
    return 0;
  }
  // preview numbers for the UI
  function attackPreview(att, tgt, spec) {
    var ranged = spec.ranged, ai = advInfo(att, tgt, ranged), cov = spec.noCover ? 0 : (ranged ? coverOf(att, tgt) : 0);
    var bonus = spec.bonus + ai.hit, ac = tgt.ac + cov, why = ai.why.slice(); if (cov) why.push('반엄폐 AC+2');
    return { p: Rules.chance(bonus, ac, ai.adv, true, att.cond.blessed), adv: ai.adv, why: why, bonus: bonus, ac: ac };
  }
  function savePreview(caster, tgt, ab, dc) { var b = saveBonusOf(tgt, ab); return { p: 1 - Rules.chance(b, dc, 0, false, tgt.cond.blessed), b: b }; }
  function saveBonusOf(u, ab) { return u.hero ? Rules.saveBonus(u, ab) : Rules.mod(u.st[ab]) + (u.d.boss && (ab === 'dex' || ab === 'con' || ab === 'wis') ? 3 : 0); }
  function weaponSpec(u) { return { name: u.weapon.name, bonus: Rules.weaponAtk(u), dmg: Rules.weaponDmg(u), type: u.weapon.type }; }

  function rollAttack(att, tgt, spec, done) {
    var ranged = spec.ranged, ai = advInfo(att, tgt, ranged), cov = spec.noCover ? 0 : (ranged ? coverOf(att, tgt) : 0);
    var r = Rules.d20(ai.adv), bl = att.cond.blessed ? Rules.d(4) : 0, tot = r.r + spec.bonus + ai.hit + bl, ac = tgt.ac + cov;
    var crit = r.r === 20 || (tgt.cond.asleep && !ranged && dist(att, tgt) <= 1.5 && r.r !== 1 && tot >= ac);
    var hit = r.r === 20 || (r.r !== 1 && tot >= ac);
    var rollTxt = (r.rolls.length > 1 ? 'd20(' + r.rolls.join(',') + (ai.adv > 0 ? ' 이점' : ' 불리') + ')' : 'd20(' + r.r + ')') + Rules.sign(spec.bonus + ai.hit) + (bl ? '+축복' + bl : '');
    var line = '<b style="color:' + (att.hero ? att.d.col : '#ff8a7a') + '">' + att.name + '</b> → ' + tgt.name + ' · ' + spec.name + ': ' + rollTxt + ' = <b>' + tot + '</b> vs AC ' + ac + (cov ? '(엄폐)' : '') + ' ';
    if (!hit) { UI.log(line + '<span class="miss">빗나감</span>'); UI.float(tgt, '빗나감', 'miss'); Sound.play('miss'); done && done(false); return; }
    var dr = Rules.roll(spec.dmg, crit), dmg = dr.total;
    var mult = 1; if (tgt.d.vuln && tgt.d.vuln === spec.type) mult = 2; if (tgt.key === 'wyrm' && spec.type === '광휘' && S.flags.weak) mult = 2;
    dmg *= mult;
    UI.log(line + (crit ? '<span class="crit">치명타!</span>' : '<span class="hit">명중</span>') + ' · 피해 ' + dr.text + ' [' + dr.dice.join(',') + ']' + (dr.bonus ? Rules.sign(dr.bonus) : '') + (mult > 1 ? ' ×2 약점' : '') + ' = <b>' + dmg + '</b> ' + spec.type);
    hurt(tgt, dmg, spec.type, att, crit);
    if (spec.trip && alive(tgt) && !tgt.cond.down) {
      var sv = Rules.d20(0).r + saveBonusOf(tgt, 'str');
      if (sv < spec.trip) { tgt.cond.prone = 1; UI.float(tgt, '넘어짐', 'warn'); UI.log(tgt.name + ' 근력 내성 ' + sv + ' vs DC ' + spec.trip + ' 실패 — 넘어졌다'); }
      else UI.log(tgt.name + ' 근력 내성 ' + sv + ' vs DC ' + spec.trip + ' 성공');
    }
    done && done(true, crit);
  }
  function hurt(u, dmg, type, src, crit) {
    if (!alive(u)) return;
    u.hp -= dmg; u.flash = 0.25; u.pose = 'hurt'; u.poseT = 0.35;
    UI.float(u, (crit ? '치명타 ' : '') + dmg, crit ? 'crit' : u.hero ? 'hurt' : 'dmg');
    World.sparks(u.gx, u.gy, 0.9, type === '화염' ? 0xff8040 : type === '광휘' ? 0xfff0a0 : 0xffffff, crit ? 26 : 12, 2.2, 0.5, 4);
    World.shake(crit ? 0.28 : 0.12); Sound.play(crit ? 'crit' : 'hit');
    if (u.cond.asleep) { u.cond.asleep = 0; UI.float(u, '깨어남', 'info'); }
    if (u.hp <= 0) {
      if (u.hero) { u.hp = 0; u.cond = { down: 1 }; UI.float(u, '쓰러짐', 'crit'); UI.log('<b class="crit">' + u.name + '이(가) 쓰러졌다!</b>'); Sound.play('die'); }
      else { u.hp = 0; u.dead = true; u.deathT = 0; S.stats.kills++; UI.log('<b>' + u.name + '</b>을(를) 쓰러뜨렸다.'); Sound.play('die'); World.sparks(u.gx, u.gy, 0.8, 0x222222, 30, 2, 0.9, 1); if (u.ring) { World.drop(u.ring); u.ring = null; } }
    } else if (u.key === 'wyrm' && u.hp <= u.maxHp / 2 && !u.raged) { u.raged = 1; summonBats(u); }
    UI.party();
  }
  function heal(u, amt, src) {
    var was = u.cond.down; u.hp = Math.min(u.maxHp, Math.max(0, u.hp) + amt); if (was) { u.cond.down = 0; UI.float(u, '일어남', 'good'); }
    UI.float(u, '+' + amt, 'heal'); World.sparks(u.gx || u.x, u.gy || u.y, 0.9, 0x9fffb0, 18, 1.5, 0.9, -1.5); Sound.play('heal'); UI.party();
  }
  function meleeAttack(e, tgt, done) {
    var a = e.hero ? weaponSpec(e) : e.d.atk.filter(function (x) { return !x.ranged; })[0];
    var spec = { name: a.name, bonus: e.hero ? a.bonus : a.hit, dmg: a.dmg, type: a.type, trip: a.trip };
    anim(e, tgt, 'attack');
    setTimeout(function () { World.slash(tgt.gx, tgt.gy, Math.atan2(tgt.gy - e.gy, tgt.gx - e.gx), 0.9, e.hero ? 0xffe2a8 : 0xff9a7a); Sound.play('slash'); rollAttack(e, tgt, spec, function () { setTimeout(done, 450); }); }, 220);
  }
  function anim(u, tgt, pose) { if (tgt) { var dx = tgt.gx - u.gx; if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1; u.dir = 'side'; } u.pose = pose; u.poseT = 0.5; }

  /* ---------- player actions ---------- */
  function canUse(u, id) {
    var a = ACTS[id], st = S.party[u.key];
    if (a.cost === 'action' && !u.act) return '행동을 이미 썼다';
    if (a.cost === 'bonus' && !u.bonus) return '보조 행동을 이미 썼다';
    if (a.uses && !st.uses[id]) return '휴식 후 다시 쓸 수 있다';
    if (a.slot && !slotFor(u, a.slot)) return '주문 슬롯이 없다';
    if (a.item && !(S.inv[a.item] > 0)) return '물약이 없다';
    if (id === 'help' && !heroes().some(function (h) { return h.cond.down; })) return '쓰러진 동료가 없다';
    return null;
  }
  function slotFor(u, lv) { var s = S.party[u.key].slots; for (var l = lv; l <= 2; l++) if (s[l] > 0) return l; return 0; }
  function useSlot(u, lv) { var l = slotFor(u, lv); S.party[u.key].slots[l]--; UI.log('<i>' + l + '레벨 주문 슬롯 사용</i>'); }
  function chooseAct(id) {
    var u = C.cur; if (!isPlayerTurn() || busy) return;
    var why = canUse(u, id); if (why) { UI.toast(why); Sound.play('miss'); return; }
    var a = ACTS[id];
    if (a.target === 'self') { doAct(u, id, u); return; }
    if (a.target === 'aura') { setAim(id); return; }
    if (a.target === 'allies') { setAim(id); return; }
    setAim(aim === id ? null : id);
  }
  function setAim(id) { aim = id; pick = null; UI.aim(id); refreshAim(); }
  // is this target valid for this action?
  function validTarget(u, id, t) {
    var a = ACTS[id];
    if (a.target === 'enemy') return t && t.team !== u.team && alive(t) && !t.gone;
    if (a.target === 'ally') return t && t.team === u.team && alive(t) && (t.hp < t.maxHp || t.cond.down);
    if (a.target === 'allyNear') return t && t.team === u.team && alive(t);
    if (a.target === 'down') return t && t.team === u.team && t.cond.down;
    return false;
  }
  function inRange(u, id, t) { var a = ACTS[id]; return dist(u, t) <= (a.range || 1.5) + 0.01; }
  function combatClick(h) {
    var u = C.cur;
    if (aim) {
      var a = ACTS[aim];
      if (a.target === 'point' || a.target === 'cone') { var pt = h.kind === 'unit' ? { x: h.o.tx, y: h.o.ty } : h.kind === 'tile' ? { x: h.x, y: h.y } : null; if (!pt) return; if (a.target === 'point' && Math.hypot(pt.x - u.tx, pt.y - u.ty) > a.range + 0.01) { UI.toast('사거리 밖이다'); return; } doAct(u, aim, pt); return; }
      if (a.target === 'aura' || a.target === 'allies') { doAct(u, aim, u); return; }
      if (h.kind !== 'unit' || !validTarget(u, aim, h.o)) { UI.toast('대상이 될 수 없다'); return; }
      if (!inRange(u, aim, h.o)) {
        if ((a.range || 1.5) <= 1.5) return approachThen(u, h.o, function () { doAct(u, aim, h.o); });
        UI.toast('사거리 밖이다'); return;
      }
      doAct(u, aim, h.o); return;
    }
    if (h.kind === 'unit' && h.o.team !== u.team && alive(h.o)) {
      if (!u.act) { UI.toast('행동을 이미 썼다'); return; }
      var def = defaultAttack(u);
      if (dist(u, h.o) <= ACTS[def].range + 0.01) return doAct(u, def, h.o);
      if (def === 'attack') return approachThen(u, h.o, function () { doAct(u, 'attack', h.o); });
      UI.toast('사거리 밖이다'); return;
    }
    if (h.kind === 'tile') {
      var R = reach(u, moveBudget(u)), k = key(h.x, h.y);
      if (R.dist[k] === undefined || (h.x === u.tx && h.y === u.ty)) { if (R.all[k] === undefined) UI.toast('이동력이 모자라다'); return; }
      walk(u, pathTo(R, h.x, h.y, u), function () { refreshAim(); });
    }
  }
  function defaultAttack(u) { return u.key === 'lira' ? 'firebolt' : 'attack'; }
  function approachThen(u, t, then) {
    var R = reach(u, moveBudget(u)), best = null;
    for (var k in R.dist) { var p = k.split(','), x = +p[0], y = +p[1]; if (distFrom(u, x, y, t) <= 1.5 && (!best || R.dist[k] < best.c)) best = { x: x, y: y, c: R.dist[k] }; }
    if (!best) { UI.toast('이번 턴에는 닿지 않는다'); return; }
    walk(u, pathTo(R, best.x, best.y, u), function () { if (alive(u) && !u.cond.down && dist(u, t) <= 1.5) then(); else refreshAim(); });
  }
  function spend(u, id) {
    var a = ACTS[id];
    if (a.cost === 'action') u.act--; else if (a.cost === 'bonus') u.bonus--;
    if (a.uses) S.party[u.key].uses[id] = 0;
    if (a.slot) useSlot(u, a.slot);
    if (a.item) { S.inv[a.item]--; if (S.inv[a.item] <= 0) delete S.inv[a.item]; }
  }
  function doAct(u, id, t) {
    var a = ACTS[id]; busy++; spend(u, id); setAim(null); UI.hotbar(u);
    var fin = function () { busy--; UI.hotbar(u); UI.party(); if (!checkEnd()) refreshAim(); };
    UI.callout(u, a.name);
    if (id === 'attack') { meleeAttack(u, t, fin); return; }
    if (id === 'shove') {
      anim(u, t, 'attack');
      setTimeout(function () {
        if (t.size === 2) { UI.log(t.name + '은(는) 너무 커서 넘어뜨릴 수 없다.'); UI.float(t, '면역', 'miss'); return fin(); }
        var ra = Rules.d20(0), tot = ra.r + Rules.skillBonus(u, '운동'), rb = Rules.d20(0), tb = rb.r + Math.max(Rules.mod(t.st.str), Rules.mod(t.st.dex));
        var ok = tot > tb;
        UI.log(u.name + ' 운동 ' + ra.r + Rules.sign(Rules.skillBonus(u, '운동')) + '=' + tot + ' vs ' + t.name + ' ' + rb.r + Rules.sign(tot - ra.r - Rules.skillBonus(u, '운동') + Math.max(Rules.mod(t.st.str), Rules.mod(t.st.dex))) + '=' + tb + ' — ' + (ok ? '<span class="hit">넘어뜨렸다</span>' : '<span class="miss">버텼다</span>'));
        if (ok) { t.cond.prone = 1; UI.float(t, '넘어짐', 'warn'); Sound.play('smash'); World.shake(0.15); } else { UI.float(t, '버팀', 'miss'); Sound.play('miss'); }
        setTimeout(fin, 400);
      }, 250); return;
    }
    if (id === 'secondWind') { var hr = Rules.roll(a.heal); heal(u, hr.total); UI.log(u.name + ' 숨 고르기 ' + a.heal + ' = ' + hr.total); u.pose = 'special'; u.poseT = 0.6; setTimeout(fin, 500); return; }
    if (id === 'surge') { u.act++; UI.float(u, '행동 +1', 'good'); UI.log(u.name + ' 기세 몰이 — 행동 하나를 더 얻었다'); u.pose = 'special'; u.poseT = 0.6; Sound.play('lvl'); setTimeout(fin, 400); return; }
    if (id === 'dash') { u.move += u.spd; UI.float(u, '이동 +' + u.spd, 'good'); setTimeout(fin, 200); return; }
    if (id === 'help') {
      var dn = heroes().filter(function (h) { return h.cond.down && dist(h, u) <= 1.5; })[0] || t;
      if (!dn || dist(dn, u) > 1.5) { UI.toast('곁에 쓰러진 동료가 없다'); u.act++; return fin(); }
      heal(dn, 1); UI.log(u.name + '이(가) ' + dn.name + '을(를) 일으켰다'); setTimeout(fin, 400); return;
    }
    if (id === 'potion') { var pr = Rules.roll(a.heal); heal(t, pr.total); UI.log(u.name + ' 회복 물약 → ' + t.name + ' ' + a.heal + ' = ' + pr.total); Sound.play('potion'); setTimeout(fin, 400); return; }
    if (id === 'healword' || id === 'cure') {
      u.pose = 'special'; u.poseT = 0.7; var hh = Rules.roll(a.heal);
      World.bolt({ x: u.gx, y: u.gy }, { x: t.gx, y: t.gy }, 0x9fffb0, 0.8, 16, function () { heal(t, hh.total); UI.log(u.name + ' ' + a.name + ' → ' + t.name + ' ' + a.heal + ' = ' + hh.total); setTimeout(fin, 350); }, 0.8);
      return;
    }
    if (id === 'bless') {
      u.pose = 'special'; u.poseT = 0.8; Sound.play('heal');
      var tg = heroes().filter(function (h) { return alive(h) && !h.cond.down && dist(h, u) <= 6; }).slice(0, 3);
      tg.forEach(function (h) { h.cond.blessed = 1; UI.float(h, '축복', 'good'); World.beam(h.gx, h.gy, 0xffe27a, 0.8); });
      UI.log(u.name + ' 축복 — ' + tg.map(function (h) { return h.name; }).join(', ')); setTimeout(fin, 700); return;
    }
    if (id === 'firebolt' || id === 'ray') {
      u.pose = 'attack'; u.poseT = 0.6; anim(u, t, 'attack'); Sound.play('fire');
      var n = a.n || 1, k = 0;
      var shoot = function () {
        if (k >= n || !alive(t)) return setTimeout(fin, 300);
        k++; World.bolt({ x: u.gx, y: u.gy }, { x: t.gx, y: t.gy }, 0xff7a2a, 0.9, 15, function () { World.flash(t.gx, t.gy, 0xff8a3a, 1.6); rollAttack(u, t, { name: a.name, bonus: Rules.spellAtk(u), dmg: a.dmg, type: a.type, ranged: 1 }, function () { setTimeout(shoot, 200); }); });
      };
      shoot(); return;
    }
    if (id === 'missile') {
      anim(u, t, 'attack'); var m = 0;
      var dart = function () {
        if (m >= 3) return setTimeout(fin, 300);
        m++; Sound.play('shoot');
        World.bolt({ x: u.gx, y: u.gy }, { x: t.gx, y: t.gy }, 0xc8a0ff, 0.6, 18, function () { var dr = Rules.roll(a.dmg); UI.log(u.name + ' 마법 화살 → ' + t.name + ' ' + a.dmg + ' = <b>' + dr.total + '</b> (자동 명중)'); hurt(t, dr.total, a.type, u); }, 1.2);
        setTimeout(dart, 230);
      };
      dart(); return;
    }
    if (id === 'flame') {
      u.pose = 'special'; u.poseT = 0.7; World.beam(t.gx, t.gy, 0xfff0a0, 0.7); Sound.play('heal');
      setTimeout(function () { saveDamage(u, [t], a, Rules.spellDC(u)); setTimeout(fin, 500); }, 350); return;
    }
    if (id === 'hands') {
      anim(u, { gx: t.x, gy: t.y }, 'special'); Sound.play('fire');
      var tiles = coneTiles(u, t, a.range), hit = unitsOn(tiles);
      tiles.forEach(function (p, i) { if (i % 2 === 0) World.sparks(p[0], p[1], 0.4, 0xff8030, 6, 2, 0.6, -1); });
      setTimeout(function () { saveDamage(u, hit, a, Rules.spellDC(u)); setTimeout(fin, 500); }, 300); return;
    }
    if (id === 'dawn') {
      u.pose = 'special'; u.poseT = 0.9; World.ring(u.gx, u.gy, a.radius + 0.5, 0xfff0a0, 0.7); World.flash(u.gx, u.gy, 0xfff0a0, 5, 0.6); Sound.play('burst');
      var foes = C.units.filter(function (e) { return alive(e) && !e.gone && e.team !== u.team && dist(e, u) <= a.radius + 0.01; });
      setTimeout(function () { saveDamage(u, foes, a, Rules.spellDC(u)); setTimeout(fin, 500); }, 350); return;
    }
    if (id === 'sleep') {
      anim(u, { gx: t.x, gy: t.y }, 'special'); Sound.play('ice');
      World.ring(t.x, t.y, a.radius + 0.5, 0x8fb4ff, 0.8);
      var pool = Rules.roll(a.pool), left = pool.total, cand = C.units.filter(function (e) { return alive(e) && !e.gone && !e.cond.down && !e.cond.asleep && !e.d.boss && Math.hypot(e.gx - t.x, e.gy - t.y) <= a.radius + 0.01; }).sort(function (x, y) { return x.hp - y.hp; });
      var slept = []; cand.forEach(function (e) { if (e.hp <= left) { left -= e.hp; e.cond.asleep = 1; slept.push(e.name); UI.float(e, '잠듦', 'info'); } });
      UI.log(u.name + ' 잠 — 합계 ' + a.pool + ' [' + pool.dice.join(',') + '] = <b>' + pool.total + '</b> · ' + (slept.length ? slept.join(', ') + ' 잠듦' : '아무도 잠들지 않았다'));
      setTimeout(fin, 700); return;
    }
    fin();
  }
  function saveDamage(src, targets, a, dc) {
    targets.forEach(function (t) {
      var sb = saveBonusOf(t, a.save), r = Rules.d20(0), bl = t.cond.blessed ? Rules.d(4) : 0, tot = r.r + sb + bl, ok = tot >= dc;
      var dr = Rules.roll(a.dmg), dmg = ok ? (a.half ? Math.floor(dr.total / 2) : 0) : dr.total;
      var mult = (t.key === 'wyrm' && a.type === '광휘' && S.flags.weak) ? 2 : 1; dmg *= mult;
      UI.log(t.name + ' ' + ABIL[a.save] + ' 내성 d20(' + r.r + ')' + Rules.sign(sb) + (bl ? '+축복' + bl : '') + ' = ' + tot + ' vs DC ' + dc + ' — ' + (ok ? '<span class="miss">성공</span>' : '<span class="hit">실패</span>') + ' · ' + a.name + ' ' + a.dmg + ' [' + dr.dice.join(',') + '] → <b>' + dmg + '</b>' + (mult > 1 ? ' (약점 ×2)' : ''));
      if (dmg > 0) hurt(t, dmg, a.type, src); else { UI.float(t, '버팀', 'miss'); }
    });
    if (!targets.length) UI.log('<i>범위 안에 아무도 없다</i>');
  }
  function coneTiles(u, pt, len) {
    var ang = Math.atan2(pt.y - u.gy, pt.x - u.gx), out = [];
    for (var y = Math.floor(u.gy - len - 1); y <= u.gy + len + 1; y++) for (var x = Math.floor(u.gx - len - 1); x <= u.gx + len + 1; x++) {
      var dx = x - u.gx, dy = y - u.gy, d = Math.hypot(dx, dy); if (d < 0.5 || d > len + 0.5) continue;
      var da = Math.abs(((Math.atan2(dy, dx) - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (da <= 0.56 && World.isFloor(x, y)) out.push([x, y]);
    }
    return out;
  }
  function circleTiles(cx, cy, r) { var out = []; for (var y = Math.floor(cy - r); y <= cy + r; y++) for (var x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r + 0.01 && World.isFloor(x, y)) out.push([x, y]); return out; }
  function unitsOn(tiles) { var set = {}; tiles.forEach(function (p) { set[key(p[0], p[1])] = 1; }); return C.units.filter(function (u) { return alive(u) && !u.gone && tilesOf(u).some(function (p) { return set[key(p[0], p[1])]; }); }); }

  /* ---------- overlay + previews ---------- */
  function refreshAim() {
    if (!C || !isPlayerTurn()) { World.paint({}); return; }
    var u = C.cur, map = {}, tip = null;
    var R = reach(u, moveBudget(u));
    if (!aim) for (var k in R.dist) map[k] = 0x0d2140;
    map[key(u.tx, u.ty)] = 0x4a4418;
    var h = hover;
    if (aim) {
      var a = ACTS[aim];
      if (a.target === 'cone' && h) { var pt = h.kind === 'unit' ? { x: h.o.tx, y: h.o.ty } : h.kind === 'tile' ? { x: h.x, y: h.y } : null; if (pt) { coneTiles(u, pt, a.range).forEach(function (p) { map[key(p[0], p[1])] = 0x8a3a10; }); tip = aoeTip(u, a, unitsOn(coneTiles(u, pt, a.range))); } }
      else if (a.target === 'point' && h) { var pp = h.kind === 'unit' ? { x: h.o.tx, y: h.o.ty } : h.kind === 'tile' ? { x: h.x, y: h.y } : null; if (pp) { var ok = Math.hypot(pp.x - u.tx, pp.y - u.ty) <= a.range; circleTiles(pp.x, pp.y, a.radius).forEach(function (p) { map[key(p[0], p[1])] = ok ? 0x2a3a8a : 0x5a1a1a; }); tip = ok ? sleepTip(a, pp) : '<b>사거리 밖</b>'; } }
      else if (a.target === 'aura' || a.target === 'allies') { circleTiles(u.tx, u.ty, a.radius || a.range).forEach(function (p) { map[key(p[0], p[1])] = a.target === 'aura' ? 0x6a5a10 : 0x2a5a2a; }); tip = a.target === 'aura' ? aoeTip(u, a, C.units.filter(function (e) { return alive(e) && e.team !== u.team && dist(e, u) <= a.radius + 0.01; })) : '<b>축복</b> · 반경 6칸 동료 셋까지'; }
      else {
        C.units.forEach(function (t) { if (validTarget(u, aim, t)) tilesOf(t).forEach(function (p) { map[key(p[0], p[1])] = inRange(u, aim, t) ? 0x7a2a1a : 0x3a1a1a; }); });
        if (h && h.kind === 'unit' && validTarget(u, aim, h.o)) tip = actTip(u, aim, h.o);
      }
    } else if (h) {
      if (h.kind === 'tile') {
        var kk = key(h.x, h.y);
        if (R.dist[kk] !== undefined && !(h.x === u.tx && h.y === u.ty)) { (pathTo(R, h.x, h.y, u) || []).forEach(function (p) { map[key(p[0], p[1])] = 0x3a7ad8; }); tip = '이동 ' + R.dist[kk] + '칸 · 남은 이동력 ' + (moveBudget(u) - R.dist[kk]); }
        else if (R.all[kk] === undefined && World.isFloor(h.x, h.y)) tip = '<span class="bad">이동력이 모자라다</span>';
      } else if (h.kind === 'unit' && h.o.team !== u.team && alive(h.o)) {
        var def = defaultAttack(u);
        tilesOf(h.o).forEach(function (p) { map[key(p[0], p[1])] = 0x8a2a1a; });
        if (dist(u, h.o) > ACTS[def].range + 0.01 && def === 'attack') {
          var best = null; for (var k2 in R.dist) { var q = k2.split(','); if (distFrom(u, +q[0], +q[1], h.o) <= 1.5 && (!best || R.dist[k2] < best.c)) best = { x: +q[0], y: +q[1], c: R.dist[k2] }; }
          if (best) (pathTo(R, best.x, best.y, u) || []).forEach(function (p) { map[key(p[0], p[1])] = 0x4a8ad0; });
          tip = best ? actTip(u, def, h.o, '다가가서 ') : unitTip(h.o) + '<br><span class="bad">이번 턴엔 닿지 않는다</span>';
        } else tip = u.act ? actTip(u, def, h.o) : unitTip(h.o);
      } else if (h.kind === 'unit') tip = unitTip(h.o);
    }
    World.paint(map);
    if (tip && hover) UI.tip(tip, hover.sx, hover.sy); else UI.hideTip();
  }
  function pct(p) { return Math.round(p * 100) + '%'; }
  function unitTip(t) {
    var c = Object.keys(t.cond).filter(function (k) { return t.cond[k]; }).map(function (k) { return '<span style="color:' + COND[k].col + '">' + COND[k].name + '</span>'; }).join(' ');
    return '<b>' + t.name + '</b> · HP ' + Math.max(0, t.hp) + '/' + t.maxHp + ' · AC ' + t.ac + (c ? '<br>' + c : '');
  }
  function actTip(u, id, t, pre) {
    var a = ACTS[id], s = '<b>' + (pre || '') + a.name + '</b> → ' + t.name + ' (HP ' + Math.max(0, t.hp) + '/' + t.maxHp + ')';
    if (id === 'attack' || id === 'firebolt' || id === 'ray') {
      var spec = id === 'attack' ? weaponSpec(u) : { bonus: Rules.spellAtk(u), dmg: a.dmg, type: a.type, ranged: 1 };
      if (id !== 'attack') spec.ranged = 1;
      var pv = attackPreview(u, t, spec), rg = Rules.range(spec.dmg);
      s += '<div class="big ' + (pv.p >= 0.6 ? 'good' : pv.p >= 0.35 ? '' : 'bad') + '">명중 ' + pct(pv.p) + '</div>';
      s += 'd20' + Rules.sign(pv.bonus) + (u.cond.blessed ? '+1d4' : '') + ' vs AC ' + pv.ac + (pv.adv > 0 ? ' · <span class="good">이점</span>' : pv.adv < 0 ? ' · <span class="bad">불리</span>' : '') + '<br>피해 ' + spec.dmg + ' (' + rg[0] + '~' + rg[1] + ') ' + spec.type + ((a.n || 1) > 1 ? ' × ' + a.n : '');
      if (t.d.vuln === spec.type || (t.key === 'wyrm' && spec.type === '광휘' && S.flags.weak)) s += ' <span class="good">약점 ×2</span>';
      if (pv.why.length) s += '<br><small>' + pv.why.join(' · ') + '</small>';
    } else if (id === 'missile') { s += '<div class="big good">자동 명중</div>3발 × ' + a.dmg + ' (' + 3 * Rules.range(a.dmg)[0] + '~' + 3 * Rules.range(a.dmg)[1] + ') 역장'; }
    else if (id === 'flame') { var sp = savePreview(u, t, 'dex', Rules.spellDC(u)); s += '<div class="big ' + (sp.p >= 0.6 ? 'good' : '') + '">적중 ' + pct(sp.p) + '</div>민첩 내성 DC ' + Rules.spellDC(u) + ' (대상 ' + Rules.sign(sp.b) + ')<br>피해 1d8 광휘 · 엄폐 무시' + (t.key === 'wyrm' && S.flags.weak ? ' <span class="good">약점 ×2</span>' : ''); }
    else if (id === 'shove') { var mine = Rules.skillBonus(u, '운동'), theirs = Math.max(Rules.mod(t.st.str), Rules.mod(t.st.dex)), p = 0; for (var a1 = 1; a1 <= 20; a1++) for (var b1 = 1; b1 <= 20; b1++) if (a1 + mine > b1 + theirs) p++; s += t.size === 2 ? '<div class="big bad">너무 크다</div>' : '<div class="big">성공 ' + pct(p / 400) + '</div>운동 ' + Rules.sign(mine) + ' 대 ' + Rules.sign(theirs) + '<br>성공하면 넘어진다'; }
    else if (a.heal) s += '<div class="big good">회복 ' + a.heal + '</div>' + (t.cond.down ? '쓰러진 동료를 일으킨다' : '');
    else if (id === 'help') s += '<div class="big good">HP 1로 일으킨다</div>';
    if (!inRange(u, id, t) && (a.range || 1.5) > 1.5) s += '<br><span class="bad">사거리 밖 (' + a.range + '칸)</span>';
    return s;
  }
  function aoeTip(u, a, hit) {
    var dc = Rules.spellDC(u), s = '<b>' + a.name + '</b> · ' + ABIL[a.save] + ' 내성 DC ' + dc + '<br>피해 ' + a.dmg + (a.half ? ' (성공 시 절반)' : '');
    if (!hit.length) return s + '<br><small>범위 안에 아무도 없다</small>';
    hit.forEach(function (t) { var sp = savePreview(u, t, a.save, dc); s += '<br>' + (t.team === u.team ? '<span class="bad">⚠ 아군 ' + t.name + '</span>' : t.name) + ' · 실패 확률 ' + pct(sp.p); });
    return s;
  }
  function sleepTip(a, pt) {
    var c = C.units.filter(function (e) { return alive(e) && !e.gone && !e.cond.asleep && !e.d.boss && Math.hypot(e.gx - pt.x, e.gy - pt.y) <= a.radius + 0.01; }).sort(function (x, y) { return x.hp - y.hp; });
    return '<b>잠</b> · 합계 5d8 (평균 22)<br>' + (c.length ? c.map(function (e) { return (e.team === 'party' ? '<span class="bad">⚠ ' : '') + e.name + ' HP ' + e.hp + (e.team === 'party' ? '</span>' : ''); }).join('<br>') : '<small>범위 안에 대상이 없다</small>');
  }

  /* ---------- enemy AI ---------- */
  function aiTurn(u) {
    if (!C || C.over) return;
    var targets = heroes().filter(up);
    if (!targets.length) return endTurn();
    var d = u.d;
    if (d.boss) return bossTurn(u, targets);
    if (d.ai === 'caster') return casterTurn(u, targets);
    meleeTurn(u, targets, function () { endTurn(); });
  }
  function scoreTarget(u, t) { return dist(u, t) * 1.0 + t.hp / 12 + t.ac / 6 - (t.cond.prone ? 1 : 0) - (t.cond.asleep ? 2 : 0); }
  function meleeTurn(u, targets, done) {
    var reachR = meleeReach(u);
    var inReach = targets.filter(function (t) { return dist(u, t) <= reachR + 0.01; }).sort(function (a, b) { return scoreTarget(u, a) - scoreTarget(u, b); });
    if (inReach.length) { return meleeAttack(u, inReach[0], done); }
    var R = reach(u, moveBudget(u)), best = null;
    targets.forEach(function (t) {
      for (var k in R.dist) { var p = k.split(','), x = +p[0], y = +p[1]; if (distFrom(u, x, y, t) <= reachR + 0.01) { var sc = R.dist[k] + scoreTarget(u, t) * 0.6; if (!best || sc < best.sc) best = { x: x, y: y, t: t, sc: sc }; } }
    });
    if (best) return walk(u, pathTo(R, best.x, best.y, u), function () { if (alive(u) && dist(u, best.t) <= reachR + 0.01 && up(best.t)) meleeAttack(u, best.t, done); else done(); });
    // can't reach: walk toward the nearest target
    var nt = targets.sort(function (a, b) { return dist(u, a) - dist(u, b); })[0], far = reach(u, 40), goal = null;
    for (var k3 in far.dist) { var q = k3.split(','); if (distFrom(u, +q[0], +q[1], nt) <= reachR + 0.01 && (!goal || far.dist[k3] < goal.c)) goal = { x: +q[0], y: +q[1], c: far.dist[k3] }; }
    if (!goal) return done();
    var full = pathTo(far, goal.x, goal.y, u) || [], part = [], used = 0, budget = moveBudget(u), px = u.tx, py = u.ty, occ = occMap(u);
    for (var i = 0; i < full.length; i++) { var c = stepCost(u, px, py, full[i][0], full[i][1]); if (used + c > budget) break; used += c; part.push(full[i]); px = full[i][0]; py = full[i][1]; }
    while (part.length && !canStand(u, part[part.length - 1][0], part[part.length - 1][1], occ)) part.pop();
    if (!part.length) return done();
    walk(u, part, done);
  }
  function casterTurn(u, targets) {
    var d = u.d, near = targets.filter(function (t) { return dist(u, t) <= 1.5; });
    if (near.length) return meleeAttack(u, near[0], endTurn);
    // fire burst on a cluster
    if (!u.burstUsed) {
      var best = null; targets.forEach(function (t) { if (dist(u, t) > d.burst.range) return; var n = targets.filter(function (o) { return Math.hypot(o.gx - t.gx, o.gy - t.gy) <= d.burst.radius + 0.5; }); if (n.length >= 2 && (!best || n.length > best.n.length)) best = { t: t, n: n }; });
      if (best) {
        u.burstUsed = 1; anim(u, best.t, 'attack'); UI.callout(u, d.burst.name); Sound.play('fire');
        World.ring(best.t.gx, best.t.gy, d.burst.radius + 0.6, 0xff6a2a, 0.6);
        return setTimeout(function () { best.n.forEach(function (o) { World.flash(o.gx, o.gy, 0xff7a2a, 2); }); saveDamage(u, best.n, { name: d.burst.name, save: d.burst.save, dmg: d.burst.dmg, type: d.burst.type, half: 1 }, d.burst.dc); setTimeout(endTurn, 700); }, 400);
      }
    }
    var rng = d.atk[0], inR = targets.filter(function (t) { return dist(u, t) <= rng.reach; }).sort(function (a, b) { return a.hp - b.hp; });
    var shoot = function (t) { anim(u, t, 'attack'); UI.callout(u, rng.name); Sound.play('fire'); World.bolt({ x: u.gx, y: u.gy }, { x: t.gx, y: t.gy }, 0xff6a2a, 0.9, 13, function () { World.flash(t.gx, t.gy, 0xff7a2a, 1.4); rollAttack(u, t, { name: rng.name, bonus: rng.hit, dmg: rng.dmg, type: rng.type, ranged: 1 }, function () { setTimeout(endTurn, 500); }); }); };
    if (inR.length) return shoot(inR[0]);
    meleeTurn(u, targets, endTurn);
  }
  function bossTurn(u, targets) {
    var d = u.d;
    if (!u.breathReady) { var rr = Rules.d(6); if (rr >= 6 || C.round === 1) { u.breathReady = 1; if (C.round > 1) UI.log('<i>그을음 용의 목구멍이 다시 달아오른다 (재충전 ' + rr + ')</i>'); } }
    // breath: pick the direction that catches the most heroes
    if (u.breathReady) {
      var best = null;
      targets.forEach(function (t) { var tiles = coneTiles(u, { x: t.gx, y: t.gy }, d.breath.range), hit = unitsOn(tiles).filter(function (x) { return x.hero && up(x); }); if (hit.length && (!best || hit.length > best.hit.length)) best = { t: t, hit: hit, tiles: tiles }; });
      if (best && (best.hit.length >= 2 || C.round >= 3)) {
        u.breathReady = 0; anim(u, best.t, 'attack'); UI.callout(u, d.breath.name); Sound.play('breath'); World.shake(0.4);
        var m = {}; best.tiles.forEach(function (p) { m[key(p[0], p[1])] = 0x8a2a0a; }); World.paint(m);
        best.tiles.forEach(function (p, i) { if (i % 2 === 0) setTimeout(function () { World.sparks(p[0], p[1], 0.6, i % 4 ? 0xff6a2a : 0x444444, 8, 2.5, 0.8, -1); }, i * 15); });
        return setTimeout(function () { World.paint({}); saveDamage(u, best.hit, { name: d.breath.name, save: d.breath.save, dmg: d.breath.dmg, type: d.breath.type, half: 1 }, d.breath.dc); setTimeout(endTurn, 800); }, 700);
      }
    }
    var close = targets.filter(function (t) { return dist(u, t) <= d.tail.radius + 0.01; });
    if (close.length >= 2) {
      anim(u, close[0], 'attack'); UI.callout(u, d.tail.name); Sound.play('smash'); World.ring(u.gx, u.gy, d.tail.radius + 0.6, 0xff9a5a, 0.5); World.shake(0.3);
      return setTimeout(function () {
        close.forEach(function (t) {
          var r = Rules.d20(0), sb = saveBonusOf(t, 'str'), bl = t.cond.blessed ? Rules.d(4) : 0, tot = r.r + sb + bl, ok = tot >= d.tail.dc;
          if (ok) { UI.log(t.name + ' 근력 내성 ' + tot + ' vs DC ' + d.tail.dc + ' — 성공, 피했다'); UI.float(t, '버팀', 'miss'); }
          else { var dr = Rules.roll(d.tail.dmg); UI.log(t.name + ' 근력 내성 ' + tot + ' vs DC ' + d.tail.dc + ' — <span class="hit">실패</span> · 꼬리 쓸기 ' + d.tail.dmg + ' = <b>' + dr.total + '</b>, 넘어짐'); hurt(t, dr.total, '타격', u); if (alive(t) && !t.cond.down) t.cond.prone = 1; }
        });
        setTimeout(endTurn, 700);
      }, 450);
    }
    meleeTurn(u, targets, endTurn);
  }
  function summonBats(w) {
    UI.callout(w, '포효'); Sound.play('roar'); World.shake(0.5); UI.log('<b class="crit">그을음 용이 포효한다! 그을음 박쥐들이 몰려온다.</b>');
    var occ = occMap(null), spots = freeAround(w.tx, w.ty + 3, 2, occ);
    spots.forEach(function (s) {
      var b = spawnMon('bat', s[0], s[1], C.enc); b.tx = s[0]; b.ty = s[1]; b.gx = s[0]; b.gy = s[1]; b.ini = 0;
      b.ring = World.groundRing(0xff6a4a, 1.1, 0.0); C.units.push(b); C.order.splice(C.i + 1, 0, b);
      World.sparks(s[0], s[1], 0.8, 0x333333, 30, 2, 0.8, 0);
    });
    UI.turn(C.order, C.cur);
  }

  /* ---------- per-frame visuals ---------- */
  function poseUnit(u, dt) {
    var d = u.d; u.anim += dt;
    if (C && mode === 'combat' && u.gx !== undefined) {
      var dx = u.gx - u.x, dy = u.gy - u.y, dd = Math.hypot(dx, dy), s = Math.min(dd, 6 * dt);
      if (dd > 0.01) { u.x += dx / dd * s; u.y += dy / dd * s; u.moving = true; } else u.moving = false;
    }
    if (u.poseT > 0) { u.poseT -= dt; if (u.poseT <= 0) u.pose = null; }
    var h = World.hAt(u.x, u.y) + (d.fly && !u.dead ? d.fly + Math.sin(World.time * 5 + u.anim) * 0.08 : 0);
    if (u.hero) {
      var f, flip = false;
      if (u.cond.down) f = PF.down;
      else if (u.pose === 'attack') { f = PF.attack; flip = u.face < 0; }
      else if (u.pose === 'special') { f = PF.special; flip = u.face < 0; }
      else if (u.pose === 'hurt') { f = PF.hurt; flip = u.face < 0; }
      else {
        var walkF = u.moving && Math.floor(u.anim * 5.5) % 2 === 1;
        if (C && mode === 'combat' && !u.moving) { u.dir = 'side'; var foe = nearestFoe(u); if (foe) u.face = foe.gx >= u.gx ? 1 : -1; }
        if (u.dir === 'up') f = walkF ? PF.backWalk : PF.back; else if (u.dir === 'down') f = walkF ? PF.frontWalk : PF.front; else { f = walkF ? PF.sideWalk : PF.side; flip = u.face < 0; }
      }
      u.spr.set(f, flip);
      u.spr.sy = u.moving ? 1 + Math.abs(Math.sin(u.anim * 11)) * 0.03 : 1 + Math.sin(World.time * 2 + u.anim) * 0.012;
      u.spr.set(f, flip);
      u.spr.at(u.x, h, u.y + 0.1);
    } else {
      var fr = d.fr[0];
      if (u.pose === 'attack') fr = d.fr[1]; else if (u.pose === 'hurt' || u.dead) fr = d.fr[2];
      if (C && mode === 'combat') { var t = nearestFoe(u); if (t && Math.abs(t.gx - u.gx) > 0.2) u.face = t.gx > u.gx ? 1 : -1; }
      u.spr.set(fr, u.face < 0);
      if (u.cond.asleep || u.sleeping) { u.spr.sy = 0.92 + Math.sin(World.time * 1.5) * 0.02; } else u.spr.sy = 1 + Math.sin(World.time * 2.4 + u.anim) * 0.02;
      u.spr.set(fr, u.face < 0);
      var ox = d.boss ? 0 : 0; u.spr.at(u.x + ox, h, u.y + 0.1);
      if (u.dead) { u.deathT += dt; u.spr.opacity(Math.max(0, 1 - u.deathT * 1.4)); u.spr.sy = Math.max(0.2, 1 - u.deathT); if (u.deathT > 0.8 && !u.gone) { u.gone = true; u.spr.visible(false); u.shadow.visible = false; } }
      if (u.fleeing && !u.dead) { u.x += (u.face < 0 ? 1 : -1) * 0; u.y -= dt * 3.5; u.flee = (u.flee || 0) + dt; u.spr.opacity(Math.max(0, 1 - u.flee)); if (u.flee > 1) { u.gone = true; u.spr.visible(false); u.shadow.visible = false; } }
    }
    if (u.flash > 0) { u.flash -= dt; u.spr.tint(0xff4030, 1.4); } else if (u.cond.blessed) u.spr.tint(0xffe27a, 0.55); else if (u.cond.asleep) u.spr.tint(0x6a8aff, 0.5); else u.spr.untint();
    u.shadow.position.set(u.x, World.hAt(u.x, u.y) + 0.02, u.y + 0.1);
    if (u.ring) { u.ring.position.set(u.gx !== undefined ? u.gx : u.x, World.hAt(u.x, u.y) + 0.05, u.gy !== undefined ? u.gy : u.y); u.ring.material.opacity = C && C.cur === u ? 0.9 + Math.sin(World.time * 6) * 0.1 : 0.35; }
  }
  function nearestFoe(u) { var best = null, bd = 99; (C ? C.units : units).forEach(function (o) { if (o.team === u.team || !alive(o) || o.gone) return; var d = Math.hypot(o.x - u.x, o.y - u.y); if (d < bd) { bd = d; best = o; } }); return best; }
  function poseNpc(n, dt) {
    if (n.leaving) { n.y += dt * 2.5; n.x -= dt * 1.5; n.lt = (n.lt || 0) + dt; n.spr.opacity(Math.max(0, 1 - n.lt / 1.5)); if (n.lt > 1.5) { n.spr.visible(false); n.shadow.visible = false; n.gone = true; for (var k in solid) if (solid[k] === n) delete solid[k]; } }
    n.spr.sy = 1 + Math.sin(World.time * 2.1 + n.x) * 0.014; n.spr.set(n.frame, n.face < 0);
    n.spr.at(n.x, World.hAt(n.x, n.y), n.y + 0.1); n.shadow.position.set(n.x, World.hAt(n.x, n.y) + 0.02, n.y + 0.1);
  }

  /* ---------- loop ---------- */
  var hoverT = 0, saveT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'title' || !L) { return; }
    if (mode === 'explore' && !UI.blocking()) moveExplore(dt);
    if (mode === 'combat' && World.cam.free) { var mx = (held.right ? 1 : 0) - (held.left ? 1 : 0), my = (held.down ? 1 : 0) - (held.up ? 1 : 0); World.cam.tx += mx * dt * 10; World.cam.tz += my * dt * 10; }
    units.forEach(function (u) { poseUnit(u, dt); });
    npcs.forEach(function (n) { if (!n.gone) poseNpc(n, dt); });
    npcs = npcs.filter(function (n) { return !n.gone; });
    var focus = mode === 'combat' && C && C.cur ? { x: C.cur.x, y: C.cur.y } : leader;
    World.update(dt, focus);
    World.render();
    hoverT += dt; if (mode === 'combat' && hoverT > 0.08) { hoverT = 0; refreshAim(); }
    if (mode === 'explore' && hoverT > 0.1) { hoverT = 0; exploreHoverTip(); }
    saveT += dt; if (mode === 'explore' && saveT > 6) { saveT = 0; save(); }
    UI.frame(dt);
  }
  function exploreHoverTip() {
    var h = hover; if (!h || UI.blocking()) { UI.hideTip(); document.body.style.cursor = ''; return; }
    var t = null;
    if (h.kind === 'npc') t = '<b>' + WHO[h.o.key].name + '</b> · 대화';
    else if (h.kind === 'obj') t = h.o.tag === 'gate' ? '<b>잠긴 철문</b>' : h.o.tag === 'innDoor' ? '<b>갈림길 여관</b> · 들어가기' : h.o.tag === 'tower' ? '<b>등불탑</b> · ' + (S.flags.lit ? '환하게 타오른다' : '불이 꺼져 있다') : h.o.tag === 'mchest' ? '<b>잠긴 상자</b>' : null;
    else if (h.kind === 'unit' && !h.o.hero) t = '<b>' + h.o.name + '</b>' + (h.o.sleeping ? ' · 잠들어 있다' : ' · 적');
    else if (h.kind === 'unit') t = '<b>' + h.o.name + '</b> · 눌러서 앞장세우기';
    document.body.style.cursor = t ? 'pointer' : '';
    if (t) UI.tip(t, h.sx, h.sy); else UI.hideTip();
  }

  /* ---------- boot ---------- */
  function start(cont) {
    S = cont ? load() : null; if (!S) S = newState();
    UI.party();
    var m = MAPS[S.map]();
    enterMap(S.map, S.pos || m.start);
    if (!cont) setTimeout(function () { UI.toast('땅을 눌러 이동하고, 사람이나 물건을 눌러 살펴본다'); }, 2600);
  }
  function boot() {
    bindInput(); UI.init();
    World.init(document.getElementById('gl'), function (p) { UI.loading(p); }).then(function () { UI.loading(1); UI.title(hasSave()); });
    requestAnimationFrame(loop);
  }
  setTimeout(boot, 0);

  return {
    get S() { return S; }, get C() { return C; }, get units() { return units; }, get npcs() { return npcs; }, get leader() { return leader; }, get mode() { return mode; }, get L() { return L; }, get aim() { return aim; },
    start: start, save: save, hasSave: hasSave, run: run, check: check, checkInfo: checkInfo, chooseAct: chooseAct, endTurn: endTurn, canUse: canUse, setLeader: setLeader, slotFor: slotFor, isPlayerTurn: isPlayerTurn,
    alive: alive, heroes: heroes, give: give, held: held,
    __debug: { click: function (h) { combatClick(h); }, enterMap: enterMap, startCombat: startCombat, G: G, units: function () { return units; }, setLeaderPos: function (x, y) { leader.x = x; leader.y = y; placeParty(x, y); }, kill: function (u) { hurt(u, 999, '역장', null); } }
  };
})();
