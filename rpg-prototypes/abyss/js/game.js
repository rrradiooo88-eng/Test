// 심연 채굴장 — hero, monsters, combat, loot, floors and the main loop.
'use strict';
var Game = (function () {
  var SAVE_KEY = 'abyss-mine-save-v1';
  var S = null;            // saved character state
  var L = null;            // current level data
  var hero = null, mobs = [], drops = [], shots = [], npcs = [], chests = [], props = [], blocked = {}, portal = null;
  var flow = {}, flowT = 0, hitStop = 0, mode = 'title', lastT = 0, regenT = 0, floorCache = {}, bossRef = null, target = null, targetT = 0;
  var held = {}, stick = { x: 0, y: 0, on: false }, mouse = { held: false, x: 0, y: 0, right: false };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function irnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return Math.abs(d); }

  /* ---------- character ---------- */
  function newSave() {
    return { lv: 1, exp: 0, str: 10, vit: 10, dex: 10, pts: 0, gold: 40, pot: { hp: 3, mp: 2, tp: 1 }, inv: [], eq: { wpn: makeItem('short', 0, 1), off: null, body: makeItem('tunic', 0, 1), cloak: null, neck: null, ring: null },
      deepest: 0, wps: [0], flags: {}, kills: 0, played: 0, uid: 100 };
  }
  var D = {}; // derived stats
  function recalc() {
    var a = {}; AFFIXES.forEach(function (f) { a[f.k] = 0; });
    var armor = 0, block = 0, wpn = S.eq.wpn, extraMp = 0, skill = 0;
    Object.keys(S.eq).forEach(function (k) { var it = S.eq[k]; if (!it) return; armor += it.armor || 0; block += it.block || 0; extraMp += it.mp || 0; skill += it.skill || 0; Object.keys(it.aff).forEach(function (q) { a[q] += it.aff[q]; }); });
    D.str = S.str + a.str; D.vit = S.vit + a.vit; D.dex = S.dex + a.dex;
    D.maxHp = Math.round(60 + D.vit * 4 + S.lv * 7 + a.hp);
    D.maxMp = Math.round(28 + S.lv * 3 + a.mp + extraMp + D.dex * 0.5);
    var wd = wpn ? wpn.dmg : [1, 3];
    D.dmg = [wd[0] + a.dmgFlat, wd[1] + a.dmgFlat];
    D.mult = 1 + D.str * 0.015 + a.dmgPct / 100;
    D.skill = 1 + skill / 100;
    D.atkTime = 0.52 / (wpn && wpn.spd || 1) / (1 + (a.ias + D.dex * 0.4) / 100);
    D.crit = Math.min(60, 5 + D.dex * 0.2 + a.crit);
    D.armor = Math.round(armor + a.armor + D.dex * 0.4);
    D.block = Math.min(50, block);
    D.ms = 4.3 * (1 + a.ms / 100);
    D.leech = a.leech / 100; D.regen = 0.6 + a.regen + S.lv * 0.05; D.fire = a.fire; D.goldPct = a.gold; D.light = 1 + a.light / 100; D.thorns = a.thorns;
    D.dps = Math.round((D.dmg[0] + D.dmg[1]) / 2 * D.mult * (1 + D.crit / 100 * 0.5) / D.atkTime + D.fire / D.atkTime);
    if (hero) { hero.hp = Math.min(hero.hp, D.maxHp); hero.mp = Math.min(hero.mp, D.maxMp); }
  }
  function gainExp(n) {
    S.exp += n;
    while (S.exp >= EXP_FOR(S.lv)) {
      S.exp -= EXP_FOR(S.lv); S.lv++; S.pts += 5; recalc(); hero.hp = D.maxHp; hero.mp = D.maxMp;
      Sound.play('lvl'); UI.banner('레벨 ' + S.lv, '능력치 점수 5점을 얻었다 (C)');
      World.ring(hero.x, hero.y, 2.5, 0xffd36b, 0.8); World.sparks(hero.x, hero.y, 0.6, 0xffe39a, 60, 5, 1, 3);
      SKILLS.forEach(function (sk) { if (sk.lv === S.lv) UI.toast('새 기술: ' + sk.name + ' (' + sk.key + ')'); });
    }
  }

  /* ---------- items ---------- */
  function baseById(id) { for (var i = 0; i < BASES.length; i++) if (BASES[i].id === id) return BASES[i]; }
  function rollAff(f, ilvl) { var lo = f.r[0] + f.g * (ilvl - 1) * 0.6, hi = f.r[1] + f.g * (ilvl - 1); return Math.max(1, Math.round(rnd(lo, hi))); }
  function makeItem(baseId, rarity, ilvl, unique) {
    var b = baseById(baseId), it = { uid: S ? S.uid++ : Math.floor(Math.random() * 1e9), base: b.id, slot: b.slot, icon: b.icon, rarity: rarity, ilvl: ilvl, aff: {} };
    var scale = 1 + (ilvl - b.lv) * 0.12;
    if (b.dmg) it.dmg = [Math.max(1, Math.round(b.dmg[0] * scale)), Math.max(2, Math.round(b.dmg[1] * scale))];
    if (b.armor) it.armor = Math.round(b.armor * scale);
    if (b.block) it.block = b.block; if (b.spd) it.spd = b.spd; if (b.mp) it.mp = b.mp; if (b.skill) it.skill = b.skill;
    if (unique) { it.name = unique.name; it.lore = unique.lore; Object.keys(unique.fixed).forEach(function (k) { it.aff[k] = Math.round(unique.fixed[k] * (1 + (ilvl - 3) * 0.06)); }); }
    else if (rarity > 0) rollAffixes(it);
    if (!it.name) it.name = itemName(it, b);
    it.value = Math.round((8 + ilvl * 5) * (1 + rarity * 1.6) + Object.keys(it.aff).length * 6);
    return it;
  }
  function rollAffixes(it) {
    it.aff = {};
    var pool = AFFIXES.filter(function (f) { return f.slots.indexOf(it.slot) >= 0; }), n = it.rarity === 1 ? irnd(1, 2) : irnd(3, 4);
    for (var i = 0; i < n && pool.length; i++) { var f = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; it.aff[f.k] = rollAff(f, it.ilvl); }
    it.name = null;
  }
  function itemName(it, b) {
    b = b || baseById(it.base);
    if (it.rarity === 1) { var k = Object.keys(it.aff)[0], f = AFFIXES.filter(function (q) { return q.k === k; })[0]; return f.pre + ' ' + b.name; }
    if (it.rarity === 2) return pick(RARE_A) + ' ' + pick(RARE_B[it.slot]);
    return b.name;
  }
  function randomItem(ilvl, minRarity, mf) {
    var bases = BASES.filter(function (b) { return b.lv <= ilvl + 1; }), b = pick(bases), r = Math.random() - (mf || 0), rar = 0;
    if (ilvl >= 3 && r < 0.012) { var u = pick(UNIQUES); return makeItem(u.base, 3, ilvl, u); }
    if (r < 0.1) rar = 2; else if (r < 0.4) rar = 1;
    rar = Math.max(rar, minRarity || 0);
    return makeItem(b.id, rar, ilvl);
  }

  /* ---------- input ---------- */
  var KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'atk', KeyJ: 'atk', KeyZ: 'atk', Enter: 'atk', KeyQ: 'q', KeyE: 'e', KeyR: 'r', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyK: 'dodge',
    Digit1: 'p1', Digit2: 'p2', KeyT: 'tp', KeyI: 'inv', Tab: 'map', KeyM: 'map', KeyC: 'char', Escape: 'esc', KeyX: 'esc' };
  window.addEventListener('keydown', function (e) {
    var k = KEY[e.code]; if (!k) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    e.preventDefault(); Sound.resume();
    if (!held[k]) press(k);
    held[k] = true;
  });
  window.addEventListener('keyup', function (e) { var k = KEY[e.code]; if (k) held[k] = false; });
  window.addEventListener('blur', function () { for (var hk in held) held[hk] = false; mouse.held = false; });
  function press(k) {
    if (UI.key(k)) return;                 // an open panel or dialogue takes the key
    if (mode !== 'play') return;
    if (k === 'inv') return UI.toggle('inv');
    if (k === 'char') return UI.toggle('char');
    if (k === 'map') return UI.toggleMap();
    if (k === 'esc') return UI.toggle('menu');
    if (k === 'atk') { if (!talkNearby()) heroAttack(); }
    if (k === 'q') useSkill(0); if (k === 'e') useSkill(1); if (k === 'r') useSkill(2);
    if (k === 'dodge') dodge();
    if (k === 'p1') drink('hp'); if (k === 'p2') drink('mp'); if (k === 'tp') feather();
  }
  function bindPointer() {
    var cv = document.getElementById('gl');
    cv.addEventListener('mousedown', function (e) { Sound.resume(); if (mode !== 'play' || UI.blocking()) return; mouse.x = e.clientX; mouse.y = e.clientY; if (e.button === 2) { useSkill(0, World.toGround(e.clientX, e.clientY)); return; } mouse.held = true; clickAt(); });
    window.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; });
    window.addEventListener('mouseup', function () { mouse.held = false; });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // touch: thumb stick + buttons
    var st = document.getElementById('stick'), knob = st.querySelector('i'), sid = null, c0 = null;
    st.addEventListener('pointerdown', function (e) { e.preventDefault(); Sound.resume(); sid = e.pointerId; st.setPointerCapture(sid); var r = st.getBoundingClientRect(); c0 = [r.left + r.width / 2, r.top + r.height / 2]; mv(e); });
    function mv(e) { if (e.pointerId !== sid) return; var dx = e.clientX - c0[0], dy = e.clientY - c0[1], m = Math.hypot(dx, dy), R = 46; if (m > R) { dx *= R / m; dy *= R / m; } knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; stick.x = dx / R; stick.y = dy / R; stick.on = m > 8; }
    st.addEventListener('pointermove', mv);
    ['pointerup', 'pointercancel'].forEach(function (ev) { st.addEventListener(ev, function (e) { if (e.pointerId !== sid) return; sid = null; stick.on = false; stick.x = stick.y = 0; knob.style.transform = ''; }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-k]'), function (b) {
      var k = b.dataset.k;
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); Sound.resume(); held[k] = true; press(k); try { b.setPointerCapture(e.pointerId); } catch (er) {} });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { b.addEventListener(ev, function () { held[k] = false; }); });
    });
    if ('ontouchstart' in window || (window.matchMedia && matchMedia('(pointer:coarse)').matches)) document.body.classList.add('touch');
  }
  function clickAt() {
    var p = World.toGround(mouse.x, mouse.y); if (!p) return;
    var m = mobAt(p, 0.9);
    if (m) { mouse.target = m; return; }
    var n = npcs.filter(function (q) { return Math.hypot(q.x - p.x, q.y - p.y) < 1; })[0];
    if (n) { mouse.npc = n; mouse.target = null; return; }
    mouse.target = null; mouse.npc = null;
  }
  function mobAt(p, r) { var best = null, bd = r; mobs.forEach(function (m) { if (m.dead) return; var d = Math.hypot(m.x - p.x, m.y - p.y) - m.r * 0.5; if (d < bd) { bd = d; best = m; } }); return best; }
  function moveInput() {
    var x = 0, y = 0;
    if (held.left) x -= 1; if (held.right) x += 1; if (held.up) y -= 1; if (held.down) y += 1;
    if (stick.on) { x = stick.x; y = stick.y; }
    var m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    return { x: x, y: y, m: Math.min(1, m) };
  }

  /* ---------- level loading ---------- */
  function solid(tx, ty) {
    if (!L || ty < 0 || tx < 0 || ty >= L.g.length || tx >= L.g[0].length) return true;
    var t = L.g[ty][tx]; if (t === 'R' || t === '#' || t === ' ') return true;
    return !!blocked[tx + ',' + ty];
  }
  function hitsSolid(x, y, r) { r *= 0.85; return solid(Math.round(x - r), Math.round(y - r)) || solid(Math.round(x + r), Math.round(y - r)) || solid(Math.round(x - r), Math.round(y + r)) || solid(Math.round(x + r), Math.round(y + r)); }
  function moveEnt(e, dx, dy) {
    var hit = false;
    if (!hitsSolid(e.x + dx, e.y, e.r)) e.x += dx; else hit = true;
    if (!hitsSolid(e.x, e.y + dy, e.r)) e.y += dy; else hit = true;
    return hit;
  }
  function los(a, b) { var d = dist(a, b), n = Math.ceil(d / 0.3); for (var i = 1; i < n; i++) { var x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n; var t = L.g[Math.round(y)] && L.g[Math.round(y)][Math.round(x)]; if (t === 'R' || t === '#' || t === undefined) return false; } return true; }

  function clearLevel() {
    mobs = []; drops = []; shots = []; npcs = []; chests = []; props = []; blocked = {}; portal = null; bossRef = null; target = null; flow = {};
    UI.clearLabels();
  }
  function enter(level, at, state) {
    if (UI.paused && document.getElementById("panel").hidden === false) UI.close(); clearLevel(); L = level;
    World.build(L.g, L.kind, { dim: L.kind === 'mine' ? Math.max(0.55, 1 - L.floor * 0.06) : 1 });
    L.props.forEach(function (p) { var o = World.prop(p[0], p[1], p[2], { flip: Math.random() < 0.5 && ['crystal', 'stalag', 'cart', 'beam', 'shroom', 'pine', 'oak', 'bush'].indexOf(p[0]) >= 0 }); props.push(o); });
    L.solid.forEach(function (s) { for (var dx = 0; dx < s[2]; dx++) for (var dy = 0; dy < s[3]; dy++) blocked[(s[0] + dx) + ',' + (s[1] - dy)] = 1; });
    (L.chests || []).forEach(function (c, i) {
      var open = state && state.chests && state.chests[i];
      var o = World.prop(open ? 'chestOpen' : 'chest', c[0], c[1]); chests.push({ x: c[0], y: c[1], o: o, open: open, i: i });
    });
    (L.npcs || []).forEach(function (n) { spawnNpc(n); });
    if (L.kind === 'camp') {
      if (S.flags.miner1) spawnNpc({ id: 'miner1', f: 6, x: 20.5, y: 16, name: '광부 할아버지' });
      if (S.flags.miner2) spawnNpc({ id: 'miner2', f: 3, x: 8.5, y: 15.5, name: '견습 광부 토비' });
    }
    if (L.kind === 'mine' && !state) {
      L.spawns.forEach(function (s) { spawnMob(s.type, s.x, s.y, s.champ, s.minion); });
      if ((L.floor === 2 && !S.flags.miner1) || (L.floor === 4 && !S.flags.miner2)) {
        var far = L.spawns.filter(function (s) { return !s.champ && s.type !== 'boss'; }); var sp = far[far.length - 1] || L.spawns[0];
        if (sp) spawnNpc({ id: L.floor === 2 ? 'lost1' : 'lost2', f: L.floor === 2 ? 6 : 3, x: Math.round(sp.x) + 0.5, y: Math.round(sp.y), name: L.floor === 2 ? '쓰러진 광부' : '갇힌 견습 광부', ko: true });
      }
    }
    if (state) {
      state.mobs.forEach(function (s) { var m = spawnMob(s.type, s.x, s.y, s.champ, s.minion, s.aff); m.hp = s.hp; m.awake = s.awake; });
      state.drops.forEach(function (d) { spawnDrop(d.x, d.y, d.kind, d.v, true); });
      (state.npcs || []).forEach(function (n) { spawnNpc(n); });
    }
    var sx = at ? at[0] : L.start[0], sy = at ? at[1] : L.start[1];
    if (!hero) makeHero(sx, sy); else { hero.spr = null; makeHero(sx, sy, true); }
    World.snap(sx, sy);
    if (L.kind === 'mine') { S.deepest = Math.max(S.deepest, L.floor); if (S.wps.indexOf(L.floor) < 0) { S.wps.push(L.floor); S.wps.sort(function (a, b) { return a - b; }); } }
    Sound.music(L.kind === 'camp' ? 'camp' : L.boss ? 'boss' : L.floor >= 3 ? 'deep' : 'mine');
    UI.place(L.name, L.sub); UI.resetMap(L);
    if (L.kind === 'camp') { refreshShop(); save(); }
  }
  function floorState() {
    return {
      mobs: mobs.filter(function (m) { return !m.dead; }).map(function (m) { return { type: m.type, x: m.x, y: m.y, hp: m.hp, champ: m.champ, minion: m.minion, aff: m.aff, awake: m.awake }; }),
      drops: drops.map(function (d) { return { x: d.x, y: d.y, kind: d.kind, v: d.v }; }),
      chests: chests.map(function (c) { return c.open; }),
      npcs: npcs.filter(function (n) { return n.id.indexOf('lost') === 0; }).map(function (n) { return n.def; })
    };
  }

  /* ---------- hero ---------- */
  function makeHero(x, y, keep) {
    var old = hero;
    hero = { x: x, y: y, r: 0.3, face: Math.PI / 2, state: 'idle', t: 0, anim: 0, cd: { atk: 0, dodge: 0, s0: 0, s1: 0, s2: 0 }, inv: 0, vx: 0, vy: 0, flash: 0, hitDone: false };
    hero.hp = old ? old.hp : D.maxHp; hero.mp = old ? old.mp : D.maxMp;
    hero.spr = new World.Sprite('spr_ian', null, 1.3, { xray: true, glow: 0.38 });
    hero.shadow = World.shadowBlob(0.9);
  }
  function heroFacingName() { var c = Math.cos(hero.face), s = Math.sin(hero.face); return Math.abs(c) > Math.abs(s) * 0.9 ? (c > 0 ? 'R' : 'L') : (s > 0 ? 'F' : 'B'); }
  function poseHero() {
    var dir = heroFacingName(), f, walk = hero.state === 'move' && Math.floor(hero.anim * 6) % 2 === 1;
    if (hero.state === 'dead') f = HF.ko;
    else if (hero.state === 'attack') f = hero.t < D.atkTime * 0.3 ? HF.ready : HF.attack;
    else if (hero.state === 'whirl') f = Math.floor(hero.t * 18) % 2 ? HF.attack : HF.ready;
    else if (hero.state === 'cast') f = HF.cast;
    else if (hero.state === 'dash') f = HF.attack;
    else if (hero.flash > 0.12) f = HF.hurt;
    else if (dir === 'F') f = walk ? HF.frontWalk : HF.front;
    else if (dir === 'B') f = walk ? HF.backWalk : HF.back;
    else f = walk ? HF.sideWalk : HF.side;
    var want = dir === 'L' || dir === 'R' ? dir : (Math.cos(hero.face) >= 0 ? 'R' : 'L');
    var art = HERO_FACE[f], flip = (art === 'L' || art === 'R') ? art !== want : false;
    if (hero.state === 'whirl') flip = Math.floor(hero.t * 18) % 4 < 2;
    hero.spr.set(f, flip);
    var bob = hero.state === 'move' ? Math.abs(Math.sin(hero.anim * Math.PI * 3)) * 0.05 : 0;
    if (hero.state === 'dodge') { hero.spr.sx = 1.15; hero.spr.sy = 0.8; } else { hero.spr.sx = 1; hero.spr.sy = 1; }
    hero.spr.at(hero.x, bob, hero.y + 0.15); hero.shadow.position.set(hero.x, 0.02, hero.y + 0.15);
    if (hero.flash > 0) hero.spr.tint(0xff4030, 0.9 * hero.flash / 0.3); else if (hero.inv > 0 && hero.state !== 'dodge' && hero.state !== 'dash') hero.spr.tint(0xffffff, 0.55); else hero.spr.untint();
    hero.spr.visible(hero.state !== 'dodge' || Math.floor(hero.t * 30) % 2 === 0);
  }
  function nearestMob(range, cone) {
    var best = null, bd = range;
    mobs.forEach(function (m) { if (m.dead || !m.awake && dist(m, hero) > range) return; var d = dist(m, hero) - m.r; if (d < bd && (!cone || angDiff(Math.atan2(m.y - hero.y, m.x - hero.x), hero.face) < cone)) { bd = d; best = m; } });
    return best;
  }
  function heroAttack(aim) {
    if (hero.state !== 'idle' && hero.state !== 'move' || hero.cd.atk > 0) return;
    var t = aim || nearestMob(2.6); if (t && t.x !== undefined) hero.face = Math.atan2(t.y - hero.y, t.x - hero.x);
    hero.state = 'attack'; hero.t = 0; hero.hitDone = false; hero.cd.atk = D.atkTime; Sound.play('swing');
  }
  function heroStrike() {
    var hitAny = false, reach = 1.45;
    mobs.forEach(function (m) {
      if (m.dead) return; var d = dist(m, hero);
      if (d < reach + m.r && angDiff(Math.atan2(m.y - hero.y, m.x - hero.x), hero.face) < 1.15) { damageMob(m, 1, 3.2); hitAny = true; }
    });
    chests.forEach(function (c) { if (!c.open && Math.hypot(c.x - hero.x, c.y - hero.y) < 1.5) openChest(c); });
    World.slash(hero.x + Math.cos(hero.face) * 0.55, hero.y + Math.sin(hero.face) * 0.55, hero.face, 1.0, hitAny ? 0xffe2a8 : 0xc8d4e8);
    if (hitAny) { hitStop = 0.055; World.shake(0.12); }
  }
  function useSkill(i, aimPt) {
    var sk = SKILLS[i]; if (mode !== 'play') return;
    if (S.lv < sk.lv) { UI.toast(sk.name + '은(는) 레벨 ' + sk.lv + '에 배운다'); return; }
    if (hero.state !== 'idle' && hero.state !== 'move' && hero.state !== 'attack') return;
    if (hero.cd['s' + i] > 0) return;
    if (hero.mp < sk.mp) { UI.toast('MP가 모자란다'); Sound.play('miss'); return; }
    hero.mp -= sk.mp; hero.cd['s' + i] = sk.cd;
    if (aimPt) hero.face = Math.atan2(aimPt.y - hero.y, aimPt.x - hero.x);
    else { var t = nearestMob(6); if (t && i === 2) hero.face = Math.atan2(t.y - hero.y, t.x - hero.x); }
    if (sk.id === 'whirl') {
      hero.state = 'whirl'; hero.t = 0; Sound.play('whirl'); World.whirl(hero.x, hero.y, 2.3);
      var hit = false; mobs.forEach(function (m) { if (!m.dead && dist(m, hero) < 2.3 + m.r) { damageMob(m, 1.5 * D.skill, 6); hit = true; } });
      if (hit) { hitStop = 0.06; World.shake(0.18); }
    } else if (sk.id === 'burst') {
      hero.state = 'cast'; hero.t = 0; hero.burstDone = false; Sound.play('charge');
      World.sparks(hero.x, hero.y, 1.2, 0xffc060, 30, 2, 0.5, -1);
    } else if (sk.id === 'dash') {
      hero.state = 'dash'; hero.t = 0; hero.inv = 0.35; hero.dashHit = []; Sound.play('dash');
    }
  }
  function dodge() {
    if (hero.cd.dodge > 0 || hero.state === 'dead' || hero.state === 'cast') return;
    var mi = moveInput(); if (mi.m > 0.2) hero.face = Math.atan2(mi.y, mi.x);
    hero.state = 'dodge'; hero.t = 0; hero.inv = 0.34; hero.cd.dodge = 0.75; Sound.play('dodge');
    World.sparks(hero.x, hero.y, 0.3, 0xa0b8d0, 10, 2, 0.35, 2);
  }
  function drink(k) {
    if (hero.state === 'dead') return;
    if (!S.pot[k]) { UI.toast((k === 'hp' ? '회복약' : '마나약') + '이 없다'); Sound.play('miss'); return; }
    if (k === 'hp' && hero.hp >= D.maxHp) return; if (k === 'mp' && hero.mp >= D.maxMp) return;
    S.pot[k]--; Sound.play('potion');
    if (k === 'hp') { hero.healing = { left: D.maxHp * 0.6, t: 1.2 }; World.sparks(hero.x, hero.y, 0.8, 0xff6a6a, 20, 2, 0.8, -1.5); }
    else { hero.mp = Math.min(D.maxMp, hero.mp + D.maxMp * 0.7); World.sparks(hero.x, hero.y, 0.8, 0x6aa8ff, 20, 2, 0.8, -1.5); }
  }
  function feather() {
    if (L.kind !== 'mine') { UI.toast('야영지에서는 쓸 수 없다'); return; }
    if (!S.pot.tp) { UI.toast('귀환 깃털이 없다'); Sound.play('miss'); return; }
    if (mobs.some(function (m) { return !m.dead && m.awake && dist(m, hero) < 4; })) { UI.toast('적이 가까이 있어 집중할 수 없다'); return; }
    S.pot.tp--; Sound.play('portal'); openPortal(hero.x + Math.cos(hero.face) * 1.2, hero.y + Math.sin(hero.face) * 1.2, 'camp');
  }
  function openPortal(x, y, to) {
    if (portal) { World.removeLight(portal.light); World.drop(portal.g); World.drop(portal.g2); }
    if (hitsSolid(x, y, 0.3)) { x = hero.x; y = hero.y + 0.8; if (hitsSolid(x, y, 0.3)) { x = hero.x; y = hero.y; } }
    portal = { x: x, y: y, to: to, t: 0, armed: dist({ x: x, y: y }, hero) > 0.9 };
    portal.g = World.orb(0x6fb8ff, 2.2); portal.g.position.set(x, 1.0, y);
    portal.g2 = World.orb(0xffffff, 1.0); portal.g2.position.set(x, 1.0, y);
    portal.light = World.addLight(0x7cc0ff, 2.6, 6, x, y, 1.2, { calm: 1 });
    World.ring(x, y, 1.6, 0x8fd0ff, 0.6);
  }

  /* ---------- monsters ---------- */
  function spawnMob(type, x, y, champ, minion, affIdx) {
    var d = MONSTERS[type], f = L.floor || 1, k = 1 + (f - 1) * 0.42, kd = 1 + (f - 1) * 0.3;
    var m = { type: type, d: d, x: x, y: y, r: d.r, hp: d.hp * k, maxHp: d.hp * k, dmg: [d.dmg[0] * kd, d.dmg[1] * kd], spd: d.spd, atk: d.atk, armor: d.armor * (1 + (f - 1) * 0.3), exp: d.exp * (1 + (f - 1) * 0.35),
      state: 'idle', t: 0, cd: rnd(0.3, 1.2), awake: false, face: 1, anim: Math.random() * 5, kx: 0, ky: 0, flash: 0, stun: 0, champ: champ, minion: minion, name: d.name, ph: Math.random() * 9 };
    if (champ) {
      var ai = affIdx === undefined ? irnd(0, CHAMP_AFFIX.length - 1) : affIdx, a = CHAMP_AFFIX[ai]; m.aff = ai;
      m.hp = m.maxHp = m.maxHp * 2.6 * (a.hp || 1); m.dmg = [m.dmg[0] * 1.35, m.dmg[1] * 1.35]; m.spd *= a.spd || 1; m.atk *= a.atk || 1; m.armor *= a.armor || 1; m.leech = a.leech || 0; m.fire = a.fire; m.exp *= 3.5;
      m.name = a.name + ' ' + d.name; m.r *= 1.15;
    }
    if (type === 'boss') { m.boss = true; m.phase = 1; m.next = 0; bossRef = m; m.awake = false; }
    m.spr = new World.Sprite(d.a, d.fr, d.h * (champ ? 1.22 : 1), { tilt: type === 'boss' ? 0.8 : 1 });
    if (champ) m.spr.baseGlow = 0.55, m.spr.untint();
    m.shadow = World.shadowBlob(type === 'boss' ? 3.4 : d.r * 2.6);
    if (champ) { m.aura = World.glow(m.fire ? 0xff7030 : 0x6fa8ff, 2.4, 0.45); m.ring = World.groundGlow(m.fire ? 0xff6020 : 0x5f9cff, 2.6, 0.8); }
    mobs.push(m); return m;
  }
  function poseMob(m, dt) {
    var d = m.d, f = d.fr[0];
    if (m.state === 'wind' || m.state === 'strike' || m.state === 'lunge' || m.state === 'charge') f = d.fr[1];
    if (m.flash > 0.08 || m.state === 'hurt' || m.stun > 0 || m.dead) f = d.fr[2];
    if (m.boss && m.phase === 2 && f === d.fr[0]) f = d.fr[3];
    var flip = d.face === 'R' ? m.face < 0 : m.face > 0;
    m.spr.set(f, flip);
    var moving = m.state === 'chase', sq = moving ? Math.sin(m.anim * 10) * 0.04 : Math.sin(World.time * 2 + m.ph) * 0.02;
    m.spr.sx = 1 - sq * 0.5; m.spr.sy = 1 + sq;
    if (m.dead) { m.spr.sy = Math.max(0.05, 1 - m.deadT * 2.5); m.spr.sx = 1 + m.deadT; }
    var hover = d.fly ? d.fly + Math.sin(World.time * 5 + m.ph) * 0.12 : 0;
    m.spr.at(m.x, hover, m.y + 0.15); m.shadow.position.set(m.x, 0.02, m.y + 0.15);
    if (m.flash > 0) m.spr.tint(0xffffff, 0.5 + m.flash * 4); else if (m.state === 'wind' && Math.floor(World.time * 16) % 2) m.spr.tint(0xff5030, 0.7); else if (m.stun > 0) m.spr.tint(0xffe080, 0.6); else m.spr.untint();
    if (m.aura) m.aura.position.set(m.x, 0.7 + hover, m.y + 0.2);
    if (m.ring) { m.ring.position.set(m.x, 0.04, m.y); m.ring.material.opacity = 0.55 + Math.sin(World.time * 4 + m.ph) * 0.2; }
  }
  function damageMob(m, mult, knock, opts) {
    opts = opts || {};
    var raw = rnd(D.dmg[0], D.dmg[1]) * D.mult * mult, crit = Math.random() * 100 < D.crit;
    if (crit) raw *= 1.75;
    var dmg = Math.max(1, Math.round(raw * (1 - m.armor / (m.armor + 70))) + (opts.noFire ? 0 : D.fire));
    if (opts.fire) dmg += Math.round(raw * 0.3);
    m.hp -= dmg; m.flash = 0.12; m.awake = true; target = m; targetT = 3;
    if (!m.boss && m.state !== 'charge') { var a = Math.atan2(m.y - hero.y, m.x - hero.x), kk = knock * (m.champ ? 0.5 : 1); m.kx = Math.cos(a) * kk; m.ky = Math.sin(a) * kk; if (m.state !== 'wind' || mult > 1.2) { m.state = 'hurt'; m.t = 0; } }
    if (D.leech) hero.hp = Math.min(D.maxHp, hero.hp + dmg * D.leech);
    UI.float(m.x, (m.d.fly || 0) + m.d.h * 0.8, m.y, crit ? dmg + '!' : '' + dmg, crit ? 'crit' : 'hit');
    World.sparks(m.x, m.y, 0.6 + (m.d.fly || 0), crit ? 0xffe070 : 0xffb070, crit ? 22 : 12, crit ? 6 : 4.5, 0.45);
    Sound.play(crit ? 'crit' : 'hit');
    if (crit) World.shake(0.2);
    if (m.hp <= 0) killMob(m);
  }
  function killMob(m) {
    if (m.dead) return;
    m.dead = true; m.deadT = 0; S.kills++; Sound.play(m.boss ? 'roar' : 'die');
    gainExp(Math.round(m.exp));
    World.sparks(m.x, m.y, 0.5, m.boss ? 0xff7040 : 0xc8b0a0, m.boss ? 160 : 26, m.boss ? 8 : 3.5, m.boss ? 1.5 : 0.7, 4);
    if (m.d.deathCloud) { World.decal(m.x, m.y, 1.4, 0x60ff70, 3); clouds.push({ x: m.x, y: m.y, t: 3, r: 1.4, dps: m.dmg[0] * 0.8 }); }
    if (m.aura) { World.drop(m.aura); m.aura = null; }
    if (m.ring) { World.drop(m.ring); m.ring = null; }
    // loot
    var f = L.floor, mf = 0;
    if (m.boss) {
      for (var i = 0; i < 4; i++) spawnDrop(m.x + rnd(-1.5, 1.5), m.y + rnd(-1, 1.5), 'item', i === 0 && !S.flags['boss' + f] ? (function () { var u = pick(UNIQUES); return makeItem(u.base, 3, f + 2, u); })() : randomItem(f + 2, 1, 0.08));
      spawnDrop(m.x, m.y + 1.5, 'gold', irnd(200, 320) * f);
      S.flags['boss' + f] = 1; bossRef = null; UI.boss(null);
      setTimeout(function () { onBossDown(f); }, 1600);
    } else {
      if (m.champ) { spawnDrop(m.x + .3, m.y, 'item', randomItem(f + 1, 1, 0.05)); if (Math.random() < .5) spawnDrop(m.x - .3, m.y + .2, 'item', randomItem(f + 1, 1, 0.05)); }
      var r = Math.random();
      if (r < 0.15) spawnDrop(m.x + rnd(-.4, .4), m.y + rnd(-.3, .3), 'item', randomItem(f, 0, mf));
      else if (r < 0.5) spawnDrop(m.x + rnd(-.4, .4), m.y + rnd(-.3, .3), 'gold', Math.round(irnd(3, 8) * (1 + f * 0.6) * (1 + D.goldPct / 100)));
      else if (r < 0.6) spawnDrop(m.x, m.y, 'pot', Math.random() < 0.65 ? 'hp' : 'mp');
    }
  }
  var clouds = [];
  function mobAI(m, dt) {
    var d = m.d, dh = dist(m, hero), toH = Math.atan2(hero.y - m.y, hero.x - m.x);
    if (!m.awake) { if (dh < (m.boss ? 9 : 8.5) && los(m, hero)) wake(m); else return; }
    if (hero.state === 'dead') { m.state = 'idle'; return; }
    m.cd -= dt; m.t += dt;
    if (m.stun > 0) { m.stun -= dt; return; }
    if (m.state === 'hurt') { if (m.t > 0.18) m.state = 'chase'; return; }
    if (m.boss) return bossAI(m, dt, dh, toH);
    if (m.state === 'wind') {
      if (m.t >= d.wind * (m.aff === 0 ? 0.7 : 1)) {
        if (d.ai === 'lunge') { m.state = 'lunge'; m.t = 0; m.la = toH; m.hitOnce = false; Sound.play('lunge'); }
        else if (d.ai === 'charge') { m.state = 'charge'; m.t = 0; m.hitOnce = false; Sound.play('charge2'); }
        else if (d.ai === 'caster') { shoot(m, toH); m.state = 'chase'; m.cd = m.atk; }
        else { // melee strike
          m.state = 'strike'; m.t = 0;
          var reach = d.ai === 'smash' ? 1.25 : d.range + 0.35;
          var px = m.x + Math.cos(m.sa) * (d.ai === 'smash' ? 0.9 : 0), py = m.y + Math.sin(m.sa) * (d.ai === 'smash' ? 0.9 : 0);
          if (Math.hypot(hero.x - px, hero.y - py) < reach + hero.r) hurtHero(rnd(m.dmg[0], m.dmg[1]), m, true);
          if (d.ai === 'smash') { World.ring(px, py, 1.2, 0xffb080, 0.3); World.shake(0.15); Sound.play('smash'); World.sparks(px, py, 0.1, 0xd8c0a0, 16, 3, 0.5); }
          m.cd = m.atk;
        }
      }
      return;
    }
    if (m.state === 'strike') { if (m.t > 0.3) m.state = 'chase'; return; }
    if (m.state === 'lunge') {
      var sp = 9; moveEnt(m, Math.cos(m.la) * sp * dt, Math.sin(m.la) * sp * dt); m.face = Math.cos(m.la);
      if (!m.hitOnce && dist(m, hero) < m.r + hero.r + 0.2) { m.hitOnce = true; hurtHero(rnd(m.dmg[0], m.dmg[1]), m, true); }
      if (m.t > 0.28) { m.state = 'chase'; m.cd = m.atk; }
      return;
    }
    if (m.state === 'charge') {
      var hit = moveEnt(m, Math.cos(m.la) * 8 * dt, Math.sin(m.la) * 8 * dt); m.face = Math.cos(m.la);
      if (m.t % 0.08 < dt) World.sparks(m.x, m.y, 0.2, 0xb0c8e0, 3, 1.5, 0.4);
      if (!m.hitOnce && dist(m, hero) < m.r + hero.r + 0.25) { m.hitOnce = true; hurtHero(rnd(m.dmg[0], m.dmg[1]) * 1.3, m, true); hero.kx = Math.cos(m.la) * 7; hero.ky = Math.sin(m.la) * 7; }
      if (hit || m.t > 0.75) { m.state = 'chase'; m.cd = m.atk; if (hit) { World.shake(0.15); m.stun = 0.6; Sound.play('smash'); } }
      return;
    }
    // chase / position
    m.state = 'chase'; m.face = Math.cos(toH) || m.face;
    var want = d.ai === 'caster' ? (dh < 3.2 ? -1 : dh > 5 ? 1 : 0) : (dh > d.range * 0.85 + m.r ? 1 : 0);
    var canAct = m.cd <= 0 && los(m, hero);
    if (canAct) {
      if (d.ai === 'caster' && dh < d.range) return startWind(m, toH);
      if ((d.ai === 'lunge' && dh < d.range && dh > 1.2) || (d.ai === 'charge' && dh < d.range && dh > 1.8)) return startWind(m, toH);
      if ((d.ai === 'melee' || d.ai === 'flutter' || d.ai === 'smash' || ((d.ai === 'lunge' || d.ai === 'charge') && dh <= 1.4)) && dh < (d.ai === 'smash' ? 1.6 : d.range + m.r + 0.2)) return startWind(m, toH);
    }
    if (want !== 0) {
      var dir = want > 0 ? steer(m, toH, dh) : toH + Math.PI;
      if (d.ai === 'flutter') dir += Math.sin(World.time * 6 + m.ph) * 0.9;
      var s = m.spd * dt * (d.ai === 'caster' && want < 0 ? 0.8 : 1);
      moveEnt(m, Math.cos(dir) * s, Math.sin(dir) * s); m.anim += dt;
    }
  }
  function wake(m) {
    m.awake = true; m.cd = rnd(0.2, 0.8);
    if (m.boss) { bossIntro(m); return; }
    // wake the pack too
    mobs.forEach(function (o) { if (!o.awake && !o.boss && dist(o, m) < 5) { o.awake = true; o.cd = rnd(0.3, 1.2); } });
  }
  function startWind(m, toH) {
    m.state = 'wind'; m.t = 0; m.sa = toH; m.face = Math.cos(toH) || m.face;
    var d = m.d;
    if (d.ai === 'smash') World.telegraph(m.x + Math.cos(toH) * 0.9, m.y + Math.sin(toH) * 0.9, 1.25, d.wind);
    if (d.ai === 'lunge' || d.ai === 'charge') { m.la = toH; var len = d.ai === 'charge' ? 6 : 2.6, tm = World.telegraph(m.x + Math.cos(toH) * len / 2, m.y + Math.sin(toH) * len / 2, 0.55, d.wind); tm.scale.set(1, len / 1.1, 1); tm.rotation.z = -toH + Math.PI / 2; }
    if (d.ai === 'caster') World.sparks(m.x, m.y, 1, 0xffd080, 8, 1.2, 0.5, -1);
  }
  function steer(m, toH, dh) {
    if (dh < 5 && los(m, hero)) return toH;
    var tx = Math.round(m.x), ty = Math.round(m.y), best = null, bv = flow[tx + ',' + ty];
    if (bv === undefined) return toH;
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; var v = flow[(tx + dx) + ',' + (ty + dy)];
      if (v === undefined || v >= bv) continue;
      if (dx && dy && (solid(tx + dx, ty) || solid(tx, ty + dy))) continue;
      bv = v; best = [tx + dx, ty + dy];
    }
    return best ? Math.atan2(best[1] - m.y, best[0] - m.x) : toH;
  }
  function buildFlow() {
    flow = {}; var sx = Math.round(hero.x), sy = Math.round(hero.y), q = [[sx, sy]], head = 0; flow[sx + ',' + sy] = 0;
    while (head < q.length) {
      var c = q[head++], v = flow[c[0] + ',' + c[1]]; if (v > 34) continue;
      for (var i = 0; i < 4; i++) { var nx = c[0] + [1, -1, 0, 0][i], ny = c[1] + [0, 0, 1, -1][i], k = nx + ',' + ny; if (flow[k] === undefined && !solid(nx, ny)) { flow[k] = v + 1; q.push([nx, ny]); } }
    }
  }
  function shoot(m, a, opt) {
    opt = opt || {};
    var o = { x: m.x, y: m.y, vx: Math.cos(a) * (opt.spd || 5.5), vy: Math.sin(a) * (opt.spd || 5.5), t: opt.life || 2.4, dmg: rnd(m.dmg[0], m.dmg[1]) * (opt.mult || 1), r: opt.r || 0.3, h: opt.h || 0.8, slow: !opt.soot, soot: opt.soot };
    o.g = World.orb(opt.soot ? 0x2a1a22 : 0xffd27a, opt.soot ? 0.9 : 0.6, !!opt.soot);
    if (opt.soot) { o.g2 = World.orb(0xff5a20, 0.5); }
    shots.push(o); Sound.play(opt.soot ? 'soot' : 'shoot');
  }
  function hurtHero(dmg, src, melee) {
    if (hero.state === 'dead' || hero.inv > 0) return;
    if (Math.random() * 100 < D.block && melee) { UI.float(hero.x, 1.5, hero.y, '막음', 'block'); Sound.play('block'); World.sparks(hero.x, hero.y, 0.8, 0xe0e8ff, 10, 3, 0.3); return; }
    var lvl = L.floor || 1, red = D.armor / (D.armor + 40 + lvl * 12);
    var d = Math.max(1, Math.round(dmg * (1 - red)));
    hero.hp -= d; hero.flash = 0.3; hero.inv = 0.22;
    UI.float(hero.x, 1.5, hero.y, '' + d, 'hurt'); Sound.play('hurt'); World.shake(0.18); UI.hurtFlash();
    if (src && src.leech) src.hp = Math.min(src.maxHp, src.hp + d * src.leech);
    if (src && melee && D.thorns && !src.dead) { src.hp -= D.thorns; UI.float(src.x, src.d.h, src.y, '' + D.thorns, 'hit'); if (src.hp <= 0) killMob(src); }
    if (src && src.fire && Math.random() < .4) { clouds.push({ x: hero.x, y: hero.y, t: 2.5, r: 0.9, dps: d * 0.6, fire: 1 }); World.decal(hero.x, hero.y, 0.9, 0xff6020, 2.5); }
    if (hero.hp <= 0) heroDie();
  }
  function heroDie() {
    hero.hp = 0; hero.state = 'dead'; hero.t = 0; Sound.play('death'); Sound.music(null);
    var lost = Math.floor(S.gold * 0.15); S.gold -= lost;
    setTimeout(function () { UI.dead(lost); }, 1300);
  }
  function revive() { hero.state = 'idle'; recalc(); hero.hp = D.maxHp; hero.mp = D.maxMp; floorCache = {}; enter(Level.camp()); mode = 'play'; }

  /* ---------- boss ---------- */
  function bossIntro(m) {
    Sound.play('roar'); World.shake(0.6); UI.boss(m);
    if (!S.flags.bossSeen) { S.flags.bossSeen = 1; UI.say([['boss', '…불빛… 따뜻한… 불빛… 전부… 삼켜 주마…'], ['ian', '네가 광부들을 삼킨 그을음이구나. 여기서 끝내겠어!']]); }
  }
  function bossAI(m, dt, dh, toH) {
    m.face = Math.cos(toH) || m.face;
    if (m.phase === 1 && m.hp < m.maxHp * 0.5) {
      m.phase = 2; m.state = 'roar'; m.t = 0; Sound.play('roar'); World.shake(0.8); UI.toast('그을음 군주가 격노했다!');
      World.ring(m.x, m.y, 5, 0xff6030, 0.8); m.spd *= 1.25; m.atk *= 0.78;
      for (var i = 0; i < 3; i++) spawnMob('bat', m.x + rnd(-3, 3), m.y + rnd(1, 3)).awake = true;
    }
    if (m.state === 'roar') { if (m.t > 1.0) m.state = 'chase'; return; }
    if (m.state === 'wind') {
      if (m.t >= m.wt) {
        var mv = m.move;
        if (mv === 'claw') { if (dh < 3.0 + hero.r && angDiff(toH, m.sa) < 0.75) hurtHero(rnd(m.dmg[0], m.dmg[1]) * 1.2, m, true); World.slash(m.x + Math.cos(m.sa) * 1.6, m.y + Math.sin(m.sa) * 1.6, m.sa, 1.8, 0xff9a60); Sound.play('smash'); World.shake(0.25); }
        if (mv === 'breath') { m.breath = 1.1; m.ba = m.sa; Sound.play('breath'); }
        if (mv === 'ring') { var n = m.phase === 2 ? 16 : 11; for (var k = 0; k < n; k++) shoot(m, k / n * 6.283 + rnd(0, .2), { soot: 1, spd: 4.2, life: 3.2, mult: 0.75, r: 0.38, h: 1.0 }); if (m.phase === 2) setTimeout(function () { if (!m.dead) for (var k = 0; k < n; k++) shoot(m, (k + .5) / n * 6.283, { soot: 1, spd: 4.2, life: 3.2, mult: 0.75, r: 0.38, h: 1 }); }, 450); }
        if (mv === 'stomp') { World.ring(m.x, m.y, 3.4, 0xffa060, 0.45); World.shake(0.5); Sound.play('smash'); if (dh < 3.4 + hero.r) { hurtHero(rnd(m.dmg[0], m.dmg[1]) * 1.1, m, false); hero.kx = Math.cos(toH) * 8; hero.ky = Math.sin(toH) * 8; } World.sparks(m.x, m.y, 0.1, 0xb08060, 50, 5, 0.6); }
        m.state = 'recover'; m.t = 0; m.cd = m.atk;
      }
      return;
    }
    if (m.breath > 0) {
      m.breath -= dt;
      for (var b = 0; b < 3; b++) { var a = m.ba + rnd(-0.45, 0.45), r = rnd(1.2, 4.6); World.sparks(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.5, Math.random() < .5 ? 0xff7020 : 0xffc040, 1, 1.5, 0.5, -1); }
      if (dh < 5 && angDiff(toH, m.ba) < 0.5) { m.btick = (m.btick || 0) - dt; if (m.btick <= 0) { m.btick = 0.25; hurtHero(rnd(m.dmg[0], m.dmg[1]) * 0.45, m, false); } }
    }
    if (m.state === 'recover') { if (m.t > 0.55 && !(m.breath > 0)) m.state = 'chase'; return; }
    m.state = 'chase';
    if (m.cd <= 0) {
      var opts = dh < 3.2 ? ['claw', 'claw', 'stomp', 'breath'] : dh < 6 ? ['breath', 'ring', 'claw'] : ['ring', 'breath'];
      if (m.phase === 2 && Math.random() < .25) opts.push('ring');
      m.move = pick(opts); m.state = 'wind'; m.t = 0; m.sa = toH;
      m.wt = { claw: 0.65, breath: 0.9, ring: 0.8, stomp: 0.85 }[m.move] * (m.phase === 2 ? 0.8 : 1);
      if (m.move === 'claw') { var tm = World.telegraph(m.x, m.y, 3.0, m.wt, true); tm.rotation.z = -toH; }
      if (m.move === 'breath') { var tb = World.telegraph(m.x, m.y, 5, m.wt + 1.1, true); tb.rotation.z = -toH; }
      if (m.move === 'stomp') World.telegraph(m.x, m.y, 3.4, m.wt);
      if (m.move === 'ring') World.sparks(m.x, m.y, 1.5, 0x80506a, 30, 1.5, 0.8, -1);
      Sound.play('growl'); return;
    }
    if (dh > 2.4) { var s = m.spd * dt, dir = steer(m, toH, dh); moveEnt(m, Math.cos(dir) * s, Math.sin(dir) * s); m.anim += dt; }
  }
  function onBossDown(f) {
    if (f === 5 && !S.flags.won) {
      S.flags.won = 1; save();
      UI.say([['ian', '…끝났다. 그을음이 걷히고 있어.'], ['ian', '저 안쪽에서 광부들의 등불이 보여. 모두 살아 있어!']], function () { UI.ending(); });
    } else { UI.toast('지하 ' + f + '층의 주인을 쓰러뜨렸다!'); stairsAppear(); }
    if (f === 5) stairsAppear();
  }
  function stairsAppear() {
    var x = 17.5, y = 6.4; L.stairs = [x, y];
    props.push(World.prop('arch', x, y - 0.6)); World.ring(x, y, 2, 0x9fd8ff, 0.8);
  }

  /* ---------- loot on the ground ---------- */
  function spawnDrop(x, y, kind, v, quiet) {
    for (var t = 0; t < 6 && hitsSolid(x, y, 0.2); t++) { x += rnd(-.6, .6); y += rnd(-.6, .6); }
    if (hitsSolid(x, y, 0.2) && hero) { x = hero.x; y = hero.y; }
    var d = { x: x, y: y, kind: kind, v: v, t: quiet ? 1 : 0 };
    if (kind === 'item') { d.spr = World.iconSprite(v.icon, x, y, 0.5); if (v.rarity > 0) d.beam = World.beam(x, y, RARITY[v.rarity].beam); d.label = UI.label(v.name, RARITY[v.rarity].col); if (v.rarity >= 2 && !quiet) Sound.play(v.rarity === 3 ? 'unique' : 'rare'); }
    else if (kind === 'gold') { d.g = World.orb(0xffc840, 0.55); d.g.position.set(x, 0.25, y); d.label = UI.label('금화 ' + v, '#ffd76a'); }
    else { d.spr = World.iconSprite(POTIONS[v].icon, x, y, 0.42); d.label = UI.label(POTIONS[v].name, '#e8e4da'); }
    drops.push(d); return d;
  }
  function removeDrop(d) {
    if (d.spr) d.spr.remove(); if (d.g) World.drop(d.g); if (d.beam) World.drop(d.beam); UI.removeLabel(d.label);
    drops.splice(drops.indexOf(d), 1);
  }
  function pickup(d) {
    if (d.kind === 'gold') { S.gold += d.v; Sound.play('gold'); UI.float(hero.x, 1.6, hero.y, '+' + d.v + '냥', 'gold'); }
    else if (d.kind === 'pot') { if (S.pot[d.v] >= 9) return false; S.pot[d.v]++; Sound.play('pickup'); }
    else { if (S.inv.length >= 30) { if (!d.warned) { UI.toast('가방이 가득 찼다 (I로 정리)'); d.warned = 1; } return false; } S.inv.push(d.v); Sound.play('pickup'); UI.toast('<b style="color:' + RARITY[d.v.rarity].col + '">' + d.v.name + '</b>을(를) 주웠다'); }
    removeDrop(d); return true;
  }
  function dropItem(it) { spawnDrop(hero.x + rnd(-.5, .5), hero.y + 0.6, 'item', it, true).t = -1.5; }
  function openChest(c) {
    c.open = true; World.removeProp(c.o); c.o = World.prop('chestOpen', c.x, c.y); Sound.play('chest');
    var f = L.floor; spawnDrop(c.x + .5, c.y + .7, 'item', randomItem(f, Math.random() < .5 ? 1 : 0, 0.03));
    if (Math.random() < .5) spawnDrop(c.x - .4, c.y + .8, 'item', randomItem(f, 0));
    spawnDrop(c.x, c.y + 1, 'gold', Math.round(irnd(10, 25) * (1 + f * 0.6)));
    if (Math.random() < .5) spawnDrop(c.x + .2, c.y + 1.1, 'pot', pick(['hp', 'hp', 'mp', 'tp']));
    World.sparks(c.x, c.y, 0.6, 0xffd070, 30, 3, 0.8);
  }

  /* ---------- NPCs ---------- */
  function spawnNpc(def) {
    var n = { id: def.id, def: def, x: def.x, y: def.y, r: 0.3, home: [def.x, def.y], wander: def.wander, wt: 2, face: 1, name: def.name, ko: def.ko };
    n.spr = new World.Sprite('npc', [def.f], 1.3); n.spr.set(def.f, false);
    if (def.ko) { n.spr.mesh.rotation.z = -1.45; n.spr.sy = 1; }
    n.shadow = World.shadowBlob(0.9);
    n.label = UI.label(def.name, '#f2c46d', true);
    npcs.push(n); blocked[Math.round(def.x) + ',' + Math.round(def.y)] = 1;
    return n;
  }
  function nearNpc() { var best = null, bd = 1.6; npcs.forEach(function (n) { var d = dist(n, hero); if (d < bd) { bd = d; best = n; } }); return best; }
  function talkNearby() { var n = nearNpc(); if (!n) return false; talk(n); return true; }
  function talk(n) {
    hero.face = Math.atan2(n.y - hero.y, n.x - hero.x); Sound.play('ok');
    if (!n.ko) n.face = hero.x > n.x ? 1 : -1;
    NPCTalk[n.id] && NPCTalk[n.id](n);
  }
  var NPCTalk = {
    elder: function () {
      var lines;
      if (!S.flags.intro) { S.flags.intro = 1; lines = [['elder', '왔구나, 이안. 사흘 전부터 갱도 깊은 곳에서 검은 그을음이 올라오고 있어.'], ['elder', '아래로 내려간 광부들이 하나도 돌아오지 않았단다. 지하 5층 어딘가에 그을음을 뿜는 것이 있을 게다.'], ['ian', '제가 내려가 볼게요. 길을 잃은 광부들도 찾아오겠습니다.'], ['elder', '고맙구나. 다칠 때마다 올라와서 쉬렴. 내 곁에 오면 상처를 돌봐 주마.']]; }
      else if (S.flags.won) lines = [['elder', '갱도에 다시 등불이 켜졌구나. 그래도 더 깊은 곳엔 아직 그을음이 남아 있단다. 조심하렴.']];
      else lines = [['elder', pick(['자, 상처를 보자꾸나. …됐다, 이제 괜찮을 게다.', '갱도 아래로 갈수록 빛이 귀하단다. 등불의 힘이 깃든 장비를 찾아보렴.', '쓰러진 광부들을 보거든 꼭 데려오렴.'])]];
      hero.hp = D.maxHp; hero.mp = D.maxMp; Sound.play('heal'); World.sparks(hero.x, hero.y, 0.8, 0x80ffa0, 24, 2, 0.8, -1.5);
      UI.say(lines);
    },
    merchant: function () { UI.say([['merchant', pick(['어서 와! 약이랑 깃털은 넉넉히 챙겨 가라고.', '갱도에서 주운 잡동사니? 값은 쳐 주지!', '오늘 들여온 물건 좀 봐. 쓸 만한 게 있을 거야.'])]], function () { UI.open('shop'); }); },
    smith: function () { UI.say([['smith', '마법 기운이 깃든 장비를 가져오면 그 기운을 새로 엮어 줄게. 물론 공짜는 아니고!']], function () { UI.open('smith'); }); },
    guard: function () { UI.say([['guard', pick(['갱도 입구는 내 뒤야. 내려가면 수정 등불에 손을 대 봐. 한 번 간 층은 바로 갈 수 있어.', 'Shift로 구르면 공격을 피할 수 있어. 바닥에 빨간 표시가 보이면 바로 굴러!', '귀환 깃털을 쓰면 야영지로 돌아오는 문이 열려. 문은 다시 그 자리로 이어지지.'])]]); },
    girl: function () { UI.say([['girl', pick(['오빠, 반짝이는 빛기둥이 서 있으면 좋은 물건이래! 파란 건 마법, 노란 건 희귀, 주황은 전설!', 'C를 누르면 힘이랑 활력을 올릴 수 있대.', 'Q로 빙글빙글 돌면서 벨 수 있어? 멋지다!'])]]); },
    miner1: function () { UI.say([['miner1', '살려 줘서 고맙네. 갱도 2층에서 그대로 굳어 버리는 줄 알았지.']]); },
    miner2: function () { UI.say([['miner2', '형 덕분에 살았어! 다음엔 나도 등불을 들고 같이 내려갈래.']]); },
    lost1: function (n) { rescue(n, 'miner1', '…으으, 등불… 빛이 보이는군. 자네가 날 깨웠나? 고맙네, 이걸 가져가게. 내 젊을 적 물건일세.'); },
    lost2: function (n) { rescue(n, 'miner2', '이안 형? 진짜 형이야? 그을음이 눈앞을 가려서 길을 잃었어… 고마워! 이거 받아!'); }
  };
  function rescue(n, flag, line) {
    UI.say([[n.id, line]], function () {
      S.flags[flag] = 1; var it = randomItem((L.floor || 1) + 2, 2, 0.05); dropItem(it);
      World.sparks(n.x, n.y, 0.8, 0x9fe6ff, 40, 3, 1, -2); Sound.play('portal');
      n.spr.remove(); World.drop(n.shadow); UI.removeLabel(n.label); delete blocked[Math.round(n.x) + ',' + Math.round(n.y)]; npcs.splice(npcs.indexOf(n), 1);
      UI.toast('광부가 야영지로 돌아갔다 (' + ((S.flags.miner1 ? 1 : 0) + (S.flags.miner2 ? 1 : 0)) + '/2)');
    });
  }
  var shopStock = [];
  function refreshShop() { var lv = Math.max(1, S.deepest); shopStock = []; for (var i = 0; i < 7; i++) shopStock.push(randomItem(lv + (i > 4 ? 1 : 0), i < 3 ? 0 : 1)); }

  /* ---------- transitions ---------- */
  var busy = false;
  function go(levelFn, at, state, msg) {
    if (busy) return; busy = true; mode = 'trans'; for (var hk in held) held[hk] = false; mouse.held = false;
    UI.fade(true);
    setTimeout(function () { enter(levelFn(), at, state); UI.fade(false); mode = 'play'; busy = false; if (msg) UI.toast(msg); }, 420);
  }
  function toFloor(f) { floorCache = {}; go(function () { return Level.mine(f); }); }
  function toCamp(viaPortal) {
    var back = null;
    if (viaPortal && L.kind === 'mine') back = { floor: L.floor, level: L, state: floorState(), at: [portal.x, portal.y + 0.9] };
    go(function () { return Level.camp(); });
    setTimeout(function () { if (back) { floorCache.back = back; openPortal(14.5, 13.2, 'mine'); } }, 470);
  }
  function backThroughPortal() { var b = floorCache.back; if (!b) return; floorCache.back = null; go(function () { return b.level; }, b.at, b.state); setTimeout(function () { openPortal(b.at[0], b.at[1] - 0.9, 'camp'); portal.armed = false; }, 470); }

  /* ---------- per-frame ---------- */
  function update(dt) {
    if (mode !== 'play' || UI.paused()) { if (mode === 'play' || mode === 'trans') { World.update(0, hero, D.light); } return; }
    if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
    S.played += dt;
    var h = hero;
    ['atk', 'dodge', 's0', 's1', 's2'].forEach(function (k) { h.cd[k] = Math.max(0, h.cd[k] - dt); });
    h.inv = Math.max(0, h.inv - dt); h.flash = Math.max(0, h.flash - dt); h.t += dt;
    if (h.state !== 'dead') {
      regenT += dt; h.hp = Math.min(D.maxHp, h.hp + D.regen * dt); h.mp = Math.min(D.maxMp, h.mp + (1.6 + S.lv * 0.08) * dt);
      if (h.healing) { var hk = Math.min(h.healing.left, D.maxHp * 0.6 / 1.2 * dt); h.hp = Math.min(D.maxHp, h.hp + hk); h.healing.left -= hk; if (h.healing.left <= 0) h.healing = null; }
    }
    var mi = moveInput();
    // mouse: hold to walk toward the cursor, click a monster to attack it
    if (mouse.held && h.state !== 'dead') {
      var gp = World.toGround(mouse.x, mouse.y);
      if (mouse.target && !mouse.target.dead) { var dt_ = dist(mouse.target, h); if (dt_ < 1.3 + mouse.target.r) { heroAttack(mouse.target); mi = { x: 0, y: 0, m: 0 }; } else { var a0 = Math.atan2(mouse.target.y - h.y, mouse.target.x - h.x); mi = { x: Math.cos(a0), y: Math.sin(a0), m: 1 }; } }
      else if (gp) { var dx = gp.x - h.x, dy = gp.y - h.y, mm = Math.hypot(dx, dy); if (mm > 0.25) mi = { x: dx / mm, y: dy / mm, m: 1 }; }
    }
    if (mouse.npc && !mouse.held) { if (dist(mouse.npc, h) < 1.6) { var n0 = mouse.npc; mouse.npc = null; talk(n0); } }
    if (held.atk && !talkNearby_soft() && (h.state === 'idle' || h.state === 'move')) heroAttack();
    if (h.state === 'idle' || h.state === 'move') {
      if (mi.m > 0.15) { h.face = Math.atan2(mi.y, mi.x); h.state = 'move'; h.anim += dt * mi.m; var sp = D.ms * mi.m * dt * (h.slowT > 0 ? 0.6 : 1); moveEnt(h, Math.cos(h.face) * sp, Math.sin(h.face) * sp); if (Math.floor(h.anim * 6) !== Math.floor((h.anim - dt) * 6) && Math.floor(h.anim * 6) % 2) Sound.play('step'); }
      else h.state = 'idle';
    } else if (h.state === 'attack') {
      if (!h.hitDone && h.t >= D.atkTime * 0.35) { h.hitDone = true; heroStrike(); }
      if (h.t >= D.atkTime * 0.95) h.state = 'idle';
    } else if (h.state === 'whirl') { if (h.t > 0.32) h.state = 'idle'; }
    else if (h.state === 'cast') {
      if (!h.burstDone && h.t > 0.3) {
        h.burstDone = true; Sound.play('burst'); World.ring(h.x, h.y, 3.6, 0xffb040, 0.5); World.ring(h.x, h.y, 2.4, 0xfff0a0, 0.35); World.shake(0.35);
        World.sparks(h.x, h.y, 0.6, 0xffa030, 90, 7, 0.8, 2); var fl = World.addLight(0xffb050, 9, 12, h.x, h.y, 1.5); fl.calm = 1; flashes.push({ l: fl, t: 0.4 });
        mobs.forEach(function (m) { if (!m.dead && dist(m, h) < 3.6 + m.r) { damageMob(m, 2.2 * D.skill, 7, { fire: 1 }); if (!m.dead && !m.boss) m.stun = 1.5; else if (!m.dead) m.stun = 0.4; } });
        hitStop = 0.08;
      }
      if (h.t > 0.55) h.state = 'idle';
    } else if (h.state === 'dash') {
      var ds = 18 * dt; moveEnt(h, Math.cos(h.face) * ds, Math.sin(h.face) * ds);
      World.sparks(h.x, h.y, 0.6, 0xffe0a0, 3, 1, 0.3, 0);
      mobs.forEach(function (m) { if (!m.dead && h.dashHit.indexOf(m) < 0 && dist(m, h) < 1.1 + m.r) { h.dashHit.push(m); damageMob(m, 1.7 * D.skill, 4); hitStop = 0.04; } });
      if (h.t > 0.24) { h.state = 'idle'; World.slash(h.x, h.y, h.face, 1.2); }
    } else if (h.state === 'dodge') {
      var dd = 8.5 * dt * (1 - h.t / 0.4); moveEnt(h, Math.cos(h.face) * dd, Math.sin(h.face) * dd);
      if (h.t > 0.32) h.state = 'idle';
    }
    if (h.kx || h.ky) { moveEnt(h, h.kx * dt, h.ky * dt); h.kx *= Math.exp(-dt * 10); h.ky *= Math.exp(-dt * 10); if (Math.abs(h.kx) + Math.abs(h.ky) < 0.05) h.kx = h.ky = 0; }
    poseHero();

    // flow field for chasing monsters
    flowT -= dt; if (flowT <= 0 && L.kind === 'mine') { flowT = 0.3; buildFlow(); }
    for (var i = mobs.length - 1; i >= 0; i--) {
      var m = mobs[i];
      if (m.dead) { m.deadT += dt; poseMob(m, dt); if (m.deadT > 0.45) { m.spr.remove(); World.drop(m.shadow); mobs.splice(i, 1); } continue; }
      m.flash = Math.max(0, m.flash - dt);
      if (m.kx || m.ky) { moveEnt(m, m.kx * dt, m.ky * dt); m.kx *= Math.exp(-dt * 9); m.ky *= Math.exp(-dt * 9); if (Math.abs(m.kx) + Math.abs(m.ky) < 0.05) m.kx = m.ky = 0; }
      mobAI(m, dt);
      // keep monsters apart
      for (var j = 0; j < mobs.length; j++) { var o = mobs[j]; if (o === m || o.dead) continue; var dx2 = m.x - o.x, dy2 = m.y - o.y, d2 = Math.hypot(dx2, dy2), mn = (m.r + o.r) * 0.85; if (d2 < mn && d2 > 0.001) { var push = (mn - d2) * 0.5; moveEnt(m, dx2 / d2 * push, dy2 / d2 * push); } }
      var hd = dist(m, h), mn2 = m.r + h.r; if (hd < mn2 && hd > 0.001 && h.state !== 'dodge') { var pu = (mn2 - hd); moveEnt(h, (h.x - m.x) / hd * pu * 0.5, (h.y - m.y) / hd * pu * 0.5); }
      poseMob(m, dt);
    }
    // projectiles
    for (var s = shots.length - 1; s >= 0; s--) {
      var p = shots[s]; p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.g.position.set(p.x, p.h, p.y); if (p.g2) { p.g2.position.set(p.x, p.h, p.y); p.g2.material.opacity = 0.6 + Math.sin(World.time * 20) * 0.3; }
      if (Math.random() < 0.5) World.sparks(p.x, p.y, p.h, p.soot ? 0xff5020 : 0xffd080, 1, 0.5, 0.35, 0);
      var gone = p.t <= 0 || solid(Math.round(p.x), Math.round(p.y));
      if (!gone && Math.hypot(p.x - h.x, p.y - h.y) < p.r + h.r) { hurtHero(p.dmg, null, false); if (p.slow && h.inv <= 0.21) h.slowT = 1.2; gone = true; }
      if (gone) { World.drop(p.g); if (p.g2) World.drop(p.g2); shots.splice(s, 1); World.sparks(p.x, p.y, p.h, p.soot ? 0xff6030 : 0xffe0a0, 8, 2, 0.3); }
    }
    // poison clouds and fire patches
    for (var c = clouds.length - 1; c >= 0; c--) { var q = clouds[c]; q.t -= dt; if (Math.hypot(q.x - h.x, q.y - h.y) < q.r) { q.tick = (q.tick || 0) - dt; if (q.tick <= 0) { q.tick = 0.5; hurtHero(q.dps * 0.5, null, false); } } if (q.t <= 0) clouds.splice(c, 1); }
    for (var fl2 = flashes.length - 1; fl2 >= 0; fl2--) { var F = flashes[fl2]; F.t -= dt; F.l.k = Math.max(0, F.t / 0.4); if (F.t <= 0) { World.removeLight(F.l); flashes.splice(fl2, 1); } }
    // loot pickup
    for (var k = drops.length - 1; k >= 0; k--) {
      var d = drops[k]; d.t += dt;
      if (d.spr) d.spr.at(d.x, 0.05 + Math.max(0, Math.sin(Math.min(1, d.t * 2.5) * Math.PI)) * 0.6, d.y);
      if (d.g) d.g.position.set(d.x, 0.25 + Math.sin(World.time * 4 + d.x) * 0.05, d.y);
      if (d.t > 0.45 && h.state !== 'dead' && Math.hypot(d.x - h.x, d.y - h.y) < 0.65) pickup(d);
    }
    // portal, stairs, waypoints
    if (portal) {
      portal.t += dt; portal.g.material.opacity = 0.7 + Math.sin(portal.t * 5) * 0.2; portal.g.scale.setScalar(2.2 + Math.sin(portal.t * 3) * 0.15);
      if (Math.random() < 0.6) World.sparks(portal.x + rnd(-.4, .4), portal.y, 0.2, 0x9fd8ff, 1, 0.6, 1, -1.5);
      var pd = Math.hypot(portal.x - h.x, portal.y - h.y);
      if (!portal.armed && pd > 1.1) portal.armed = true;
      if (portal.armed && pd < 0.55) { if (portal.to === 'camp') toCamp(true); else backThroughPortal(); }
    }
    if (L.kind === 'mine' && L.stairs && Math.hypot(L.stairs[0] - h.x, L.stairs[1] - h.y) < 0.85) { save(); toFloor(L.floor + 1); }
    var wpP = L.kind === 'mine' ? [L.waypoint[0], L.waypoint[1] + 0.9] : null;
    var calm = (h.state === 'idle' || h.state === 'move') && !mobs.some(function (m) { return !m.dead && m.awake && dist(m, h) < 6; });
    if (L.kind === 'camp' && Math.hypot(L.entrance[0] - h.x, L.entrance[1] - h.y) < 1.1) { if (!h.wpLock && calm) { h.wpLock = 1; UI.open('wp'); } }
    else if (wpP && Math.hypot(wpP[0] - h.x, wpP[1] - h.y) < 0.7) { if (!h.wpLock && calm) { h.wpLock = 1; UI.open('wp'); } }
    else h.wpLock = 0;
    if (h.slowT > 0) h.slowT -= dt;
    // NPC idling
    npcs.forEach(function (n) {
      if (n.wander) { n.wt -= dt; if (n.wt < 0) { n.wt = 2 + Math.random() * 3; n.tx = n.home[0] + rnd(-n.wander, n.wander); n.ty = n.home[1] + rnd(-n.wander, n.wander); } if (n.tx !== undefined) { var nx = n.tx - n.x, ny = n.ty - n.y, nm = Math.hypot(nx, ny); if (nm > 0.1) { n.x += nx / nm * 1.2 * dt; n.y += ny / nm * 1.2 * dt; n.face = nx > 0 ? 1 : -1; } } }
      n.spr.set(n.def.f, n.face < 0 && !n.ko); if (!n.ko) n.spr.sy = 1 + Math.sin(World.time * 2.2 + n.x) * 0.015;
      n.spr.at(n.x, 0, n.y + 0.15); n.shadow.position.set(n.x, 0.02, n.y + 0.15);
      if (n.ko && Math.random() < 0.05) World.sparks(n.x, n.y, 0.5, 0x9fe6ff, 1, 0.5, 1, -1);
    });
    if (targetT > 0) targetT -= dt;
    World.update(dt, h, D.light);
    UI.frame(dt);
  }
  var flashes = [];
  function talkNearby_soft() { var n = nearNpc(); return !!n && !mobs.some(function (m) { return !m.dead && m.awake && dist(m, hero) < 5; }); }
  function loop(t) {
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
    try { update(dt); World.render(); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  }

  /* ---------- save / load ---------- */
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); return true; } catch (e) { return false; } }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function start(load) {
    S = null;
    if (load) { try { S = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { S = null; } }
    if (!S) S = newSave();
    hero = null; recalc(); enter(Level.camp()); mode = 'play';
    if (!S.flags.intro) setTimeout(function () { UI.say([['ian', '갱도에서 그을음이 올라온다고 마루 할머니가 부르셨지. 먼저 할머니께 가 보자.']]); }, 900);
  }

  function boot() {
    bindPointer();
    UI.init();
    World.init(document.getElementById('gl'), function (p) { UI.loading(p); }).then(function () { UI.loading(1); UI.title(hasSave()); });
    requestAnimationFrame(loop);
  }
  setTimeout(boot, 0);

  return {
    get S() { return S; }, get D() { return D; }, get hero() { return hero; }, get L() { return L; }, get mobs() { return mobs; }, get drops() { return drops; }, get npcs() { return npcs; },
    get boss() { return bossRef; }, get target() { return targetT > 0 && target && !target.dead ? target : null; }, get portal() { return portal; }, get shopStock() { return shopStock; }, get mode() { return mode; }, set mode(v) { mode = v; },
    start: start, recalc: recalc, save: save, hasSave: hasSave, revive: revive, toFloor: toFloor, toCamp: toCamp, dropItem: dropItem, makeItem: makeItem, rollAffixes: rollAffixes, itemName: itemName, randomItem: randomItem,
    useSkill: useSkill, drink: drink, feather: feather, press: press, held: held,
    __debug: { spawnMob: function (t, x, y, c) { return spawnMob(t, x, y, c); }, give: function (it) { S.inv.push(it); }, enter: enter, level: Level, setHero: function (x, y) { hero.x = x; hero.y = y; }, kill: killMob }
  };
})();
