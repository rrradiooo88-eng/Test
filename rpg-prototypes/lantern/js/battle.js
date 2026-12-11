// Side-view ATB battle on a 2D canvas over painted backgrounds.
'use strict';
var Battle = (function () {
  var cv, x, W = 1, H = 1, DPR = 1, IMG = {}, bg = null, active = false, resolveFn = null;
  var party = [], foes = [], fx = [], queue = [], ready = [], running = false, menu = null, msgT = 0, shakeT = 0, flashT = 0, flashCol = '#fff';
  var waitMode = true, opts = {}, time = 0, ended = false, introT = 0, boss = null, turnCount = 0;
  var $ = function (id) { return document.getElementById(id); };

  function loadImg(src) { return new Promise(function (r) { var i = new Image(); i.onload = function () { r(i); }; i.onerror = function () { r(null); }; i.src = src; }); }
  function preload() {
    var list = ['spr_ian.webp', 'spr_sena.webp', 'spr_rumi.webp', 'mon1.webp', 'mon2.webp', 'mon3.webp', 'boss.webp', 'icons.webp', 'bg_field.jpg', 'bg_cave.jpg', 'bg_boss.jpg'];
    return Promise.all(list.map(function (f) { return loadImg('a/' + f).then(function (i) { IMG[f.replace(/\.\w+$/, '')] = i; }); }));
  }
  function resize() {
    if (!cv) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = cv.clientWidth || window.innerWidth; H = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); x.setTransform(DPR, 0, 0, DPR, 0, 0); layout();
    var bp = $('bparty'); if (bp) document.documentElement.style.setProperty('--bph', bp.offsetHeight + 'px');
  }
  function layout() {
    var narrow = W < 640, top = narrow ? H * 0.2 : H * 0.3, bot = narrow ? H - ($('bparty').offsetHeight || 150) - 24 : H * 0.84;
    var span = bot - top;
    party.forEach(function (p, i) { p.hx = W * (narrow ? 0.72 : 0.74) + i * W * (narrow ? 0.07 : 0.045); p.hy = top + span * (0.42 + i * 0.27); p.size = Math.min(H * (narrow ? 0.17 : 0.21), W * 0.2); });
    var n = foes.length;
    foes.forEach(function (f, i) {
      if (f.def.boss) { f.hx = W * 0.3; f.hy = top + span * 0.92; f.size = Math.min(H * 0.48, W * 0.42); return; }
      var col = n === 1 ? 0 : i % 2, row = n === 1 ? 1 : (n === 2 ? i * 2 : i);
      f.hx = W * (narrow ? 0.27 : 0.28) - col * W * (narrow ? 0.12 : 0.1) + (n === 3 && i === 1 ? -W * (narrow ? 0 : 0.03) : 0);
      f.hy = top + span * (n === 1 ? 0.75 : [0.45, 0.72, 0.99][Math.min(row, 2)] - (n === 2 ? 0.08 : 0));
      if (narrow) { f.hy = H * (n === 1 ? 0.46 : [0.3, 0.41, 0.51][Math.min(row, 2)]); f.hx = W * (0.32 - col * 0.1); }
      f.size = Math.min(H * 0.2, W * 0.2) * f.def.h;
    });
  }

  /* ---------- setup ---------- */
  function start(keys, o) {
    opts = o || {}; ended = false; fx = []; queue = []; ready = []; running = false; menu = null; time = 0; introT = 0; turnCount = 0;
    cv = $('bcv'); x = cv.getContext('2d');
    bg = IMG[opts.bg || 'bg_field'];
    party = Game.party.map(function (m) { return { m: m, side: 'p', atb: Math.random() * 40 + (m.hp > 0 ? 20 : 0), st: {}, ax: 0, ay: 0, pose: null, poseT: 0, flash: 0, alpha: 1, slide: 1 }; });
    foes = keys.map(function (k, i) {
      var d = ENEMIES[k];
      return { key: k, def: d, name: d.name + (keys.filter(function (q) { return q === k; }).length > 1 ? ' ' + 'ABC'[keys.slice(0, i).filter(function (q) { return q === k; }).length] : ''), hp: d.hp, max: d.hp,
        side: 'e', atb: Math.random() * 50, st: {}, ax: 0, ay: 0, pose: null, poseT: 0, flash: 0, alpha: 1, slide: 1, dead: false, phase: 1, acts: d.acts.slice(), next: null };
    });
    boss = foes.filter(function (f) { return f.def.boss; })[0] || null;
    $('battle').hidden = false; $('bres').hidden = true; $('bcmd').hidden = true; document.body.classList.add('inbattle');
    renderParty(); resize(); window.addEventListener('resize', resize);
    $('bwait').textContent = waitMode ? '대기 모드' : '액티브 모드';
    say(opts.intro || (foes.length > 1 ? foes[0].def.name + ' 무리가 나타났다!' : foes[0].def.name + '(이)가 나타났다!'), 1.8);
    Sound.music(boss ? 'boss' : 'battle'); flash('#fff', 0.35);
    return new Promise(function (r) { resolveFn = r; });
  }
  function alive(list) { return list.filter(function (u) { return u.side === 'p' ? u.m.hp > 0 : !u.dead; }); }
  function stat(u, k) { if (u.side === 'p') return Game.stat(u.m, k); var v = u.def[k]; if (u.phase === 2 && k === 'spd') v += 5; if (u.phase === 2 && (k === 'atk' || k === 'mag')) v = Math.round(v * 1.12); return v; }

  /* ---------- HUD ---------- */
  function renderParty() {
    $('bparty').innerHTML = party.map(function (p, i) {
      var f = FACES[p.m.id];
      return '<div class="bp" id="bp' + i + '"><span class="fc" style="background-position:' + (f % 3) * 50 + '% ' + Math.floor(f / 3) * 100 + '%"></span>' +
        '<span><b>' + p.m.name + '</b><span class="st" id="bst' + i + '"></span></span>' +
        '<span class="v"><span><i>HP</i><b id="bhp' + i + '"></b></span><span class="bar"><i id="bhb' + i + '"></i></span><span style="color:var(--mp)"><i>MP</i><b id="bmp' + i + '"></b></span></span>' +
        '<span class="atb" id="batb' + i + '"><i></i></span></div>';
    }).join('');
  }
  function updateHud() {
    party.forEach(function (p, i) {
      var m = p.m, mx = Game.stat(m, 'hp'), row = $('bp' + i); if (!row) return;
      $('bhp' + i).textContent = m.hp + '/' + mx; $('bmp' + i).textContent = m.mp;
      $('bhb' + i).style.width = (100 * m.hp / mx) + '%';
      var a = $('batb' + i); a.firstChild.style.width = Math.min(100, p.atb) + '%'; a.classList.toggle('full', p.atb >= 100 && m.hp > 0);
      row.classList.toggle('ready', !!(menu && menu.u === p)); row.classList.toggle('ko', m.hp <= 0);
      $('bst' + i).textContent = (p.st.poison ? '독 ' : '') + (p.st.sleep ? '잠 ' : '') + (p.st.guard ? '방어' : '');
    });
  }
  function say(t, dur) { var e = $('bmsg'); e.textContent = t; e.hidden = false; msgT = dur || 1.4; }

  /* ---------- command menu ---------- */
  function openMenu(u) {
    menu = { u: u, level: 'root', sel: 0, items: [] };
    Sound.play('ready'); buildMenu();
  }
  function rootItems(u) {
    var it = [{ t: '공격', a: 'attack' }, { t: '기술', a: 'skills' }, { t: '아이템', a: 'items' }, { t: '방어', a: 'guard' }];
    if (!opts.noFlee) it.push({ t: '도망', a: 'flee' });
    return it;
  }
  function buildMenu() {
    var u = menu.u, el = $('bcmd'), list = [];
    if (menu.level === 'root') list = rootItems(u);
    else if (menu.level === 'skills') list = u.m.skills.map(function (k) { var s = SKILLS[k]; return { t: s.name, sm: s.mp + ' MP', icon: s.icon, a: 'skill', k: k, off: u.m.mp < s.mp }; });
    else if (menu.level === 'items') list = Object.keys(Game.inv).filter(function (k) { return Game.inv[k] > 0 && ITEMS[k].kind; }).map(function (k) { return { t: ITEMS[k].name, sm: '×' + Game.inv[k], icon: ITEMS[k].icon, a: 'item', k: k }; });
    else if (menu.level === 'target') list = menu.targets.map(function (t) { return { t: t.side === 'p' ? t.m.name : t.name, a: 'target', tg: t, sm: t.side === 'p' ? t.m.hp + '/' + Game.stat(t.m, 'hp') : '' }; });
    if (!list.length) list = [{ t: menu.level === 'items' ? '쓸 수 있는 아이템이 없다' : '없음', off: true }];
    menu.items = list; menu.sel = Math.min(menu.sel, list.length - 1);
    while (list[menu.sel] && list[menu.sel].off && menu.sel < list.length - 1) menu.sel++;
    el.innerHTML = '<h3>' + u.m.name + (menu.level === 'target' ? ' · 대상' : menu.level === 'skills' ? ' · 기술' : menu.level === 'items' ? ' · 아이템' : '') + '</h3>' +
      list.map(function (o, i) { return '<button type="button" class="opt' + (i === menu.sel ? ' sel' : '') + '" data-i="' + i + '"' + (o.off ? ' disabled' : '') + '>' + (o.icon !== undefined ? iconSpan(o.icon) : '') + '<span>' + o.t + '</span>' + (o.sm ? '<small>' + o.sm + '</small>' : '') + '</button>'; }).join('');
    el.hidden = false;
    Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (b) {
      b.addEventListener('click', function () { menu.sel = +b.dataset.i; choose(); });
      b.addEventListener('mouseenter', function () { if (menu.sel !== +b.dataset.i) { menu.sel = +b.dataset.i; highlight(); } });
    });
  }
  function iconSpan(i) { var f = ATLAS.icons[i], s = 28 / Math.max(f[2], f[3]); return '<span class="ico" style="background-size:' + (1324 * s) + 'px ' + (96 * s) + 'px;background-position:' + (-f[0] * s + (28 - f[2] * s) / 2) + 'px ' + ((28 - f[3] * s) / 2) + 'px"></span>'; }
  function highlight() { Array.prototype.forEach.call($('bcmd').querySelectorAll('.opt'), function (b, i) { b.classList.toggle('sel', i === menu.sel); }); }
  function pickTargets(kind, u) {
    if (kind === 'one') return alive(foes);
    if (kind === 'ally') return alive(party);
    if (kind === 'dead') return party.filter(function (p) { return p.m.hp <= 0; });
    return null;
  }
  function choose() {
    var o = menu.items[menu.sel]; if (!o || o.off) return; var u = menu.u;
    Sound.play('ok');
    if (o.a === 'skills' || o.a === 'items') { menu.level = o.a; menu.sel = 0; buildMenu(); return; }
    if (o.a === 'guard') { commit({ u: u, type: 'guard' }); return; }
    if (o.a === 'flee') { commit({ u: u, type: 'flee' }); return; }
    var spec = null;
    if (o.a === 'attack') spec = { type: 'attack', tgt: 'one' };
    if (o.a === 'skill') spec = { type: 'skill', k: o.k, tgt: SKILLS[o.k].tgt };
    if (o.a === 'item') spec = { type: 'item', k: o.k, tgt: ITEMS[o.k].tgt };
    if (o.a === 'target') { var s = menu.spec; s.target = o.tg; s.u = u; commit(s); return; }
    if (spec) {
      if (spec.tgt === 'all' || spec.tgt === 'allies') { spec.u = u; commit(spec); return; }
      var t = pickTargets(spec.tgt, u);
      if (!t.length) { say('대상이 없다', 1); return; }
      menu.spec = spec; menu.back = menu.level; menu.level = 'target'; menu.targets = t; menu.sel = spec.tgt === 'ally' ? t.indexOf(u) : 0; if (menu.sel < 0) menu.sel = 0; buildMenu();
    }
  }
  function back() {
    if (!menu) return;
    Sound.play('cancel');
    if (menu.level === 'target') { menu.level = menu.back || 'root'; menu.sel = 0; buildMenu(); return; }
    if (menu.level !== 'root') { menu.level = 'root'; menu.sel = 0; buildMenu(); return; }
    // rotate to the next ready member
    if (ready.length > 1) { ready.push(ready.shift()); openMenu(ready[0]); }
  }
  function commit(action) {
    ready.shift(); menu = null; $('bcmd').hidden = true; action.u.st.guard = false;
    action.u.atb = 0; queue.push(action); action.u.queued = true;
  }
  function key(k) {
    if (ended) { if (k === 'ok') { var b = $('bres').querySelector('button'); if (b) b.click(); } return; }
    if (!menu) return;
    var n = menu.items.length;
    if (k === 'up' || k === 'left') { do { menu.sel = (menu.sel - 1 + n) % n; } while (menu.items[menu.sel].off && n > 1 && menu.items.some(function (i) { return !i.off; })); highlight(); Sound.play('cursor'); }
    if (k === 'down' || k === 'right') { do { menu.sel = (menu.sel + 1) % n; } while (menu.items[menu.sel].off && n > 1 && menu.items.some(function (i) { return !i.off; })); highlight(); Sound.play('cursor'); }
    if (k === 'ok') choose();
    if (k === 'cancel') back();
  }
  function clickCanvas(ev) {
    if (!menu || menu.level !== 'target') return;
    var r = cv.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    for (var i = 0; i < menu.targets.length; i++) { var t = menu.targets[i]; if (Math.abs(px - t.hx) < t.size * 0.45 && py < t.hy + 10 && py > t.hy - t.size) { menu.sel = i; choose(); return; } }
  }

  /* ---------- the ATB clock ---------- */
  function update(dt) {
    if (!active) return;
    time += dt; introT += dt;
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('bmsg').hidden = true; }
    if (shakeT > 0) shakeT -= dt; if (flashT > 0) flashT -= dt;
    [].concat(party, foes).forEach(function (u) { if (u.poseT > 0) { u.poseT -= dt; if (u.poseT <= 0) u.pose = null; } if (u.flash > 0) u.flash -= dt; if (u.dead && u.alpha > 0) u.alpha = Math.max(0, u.alpha - dt * 1.6); });
    fx = fx.filter(function (f) { f.t += dt; return f.t < f.dur; });
    if (!ended && introT > 1.0) {
      var frozen = running || (waitMode && menu);
      if (!frozen) {
        [].concat(party, foes).forEach(function (u) {
          var dead = u.side === 'p' ? u.m.hp <= 0 : u.dead; if (dead || u.queued) return;
          if (u.st.sleep) { u.st.sleep -= dt; if (u.st.sleep <= 0) { u.st.sleep = 0; pop(u, '깨어났다', '#cfe'); } return; }
          if (u.atb < 100) {
            u.atb += dt * (stat(u, 'spd') + 22) * 1.35;
            if (u.atb >= 100) {
              u.atb = 100;
              if (u.st.poison) { u.st.poison--; var pd = Math.max(1, Math.round(maxHp(u) * 0.08)); hurt(u, pd, '#b6f'); if (isDead(u)) return; }
              if (u.side === 'p') { if (ready.indexOf(u) < 0) ready.push(u); } else { queue.push(enemyAction(u)); u.queued = true; }
            }
          }
        });
      }
      if (!menu && ready.length && !running) { ready = ready.filter(function (u) { return u.m.hp > 0; }); if (ready.length) openMenu(ready[0]); }
      if (!running && queue.length) runNext();
    }
    updateHud(); draw();
  }
  function maxHp(u) { return u.side === 'p' ? Game.stat(u.m, 'hp') : u.max; }
  function isDead(u) { return u.side === 'p' ? u.m.hp <= 0 : u.dead; }

  /* ---------- enemy AI ---------- */
  function enemyAction(u) {
    var k;
    if (u.next) { k = u.next; u.next = null; }
    else {
      var tot = u.acts.reduce(function (s, a) { return s + a[1]; }, 0), r = Math.random() * tot;
      for (var i = 0; i < u.acts.length; i++) { r -= u.acts[i][1]; if (r <= 0) { k = u.acts[i][0]; break; } }
    }
    var t = ETECH[k], tg = alive(party);
    var target = tg.sort(function (a, b) { return (a.m.hp / Game.stat(a.m, 'hp')) - (b.m.hp / Game.stat(b.m, 'hp')); })[Math.random() < 0.45 ? 0 : Math.floor(Math.random() * tg.length)];
    return { u: u, type: 'etech', k: k, target: target };
  }

  /* ---------- running actions ---------- */
  function wait(s) { return new Promise(function (r) { setTimeout(r, s * 1000); }); }
  function runNext() {
    var a = queue.shift(); if (!a) return;
    a.u.queued = false;
    if (isDead(a.u) || ended) { a.u.atb = 0; return; }
    running = true;
    perform(a).then(function () { a.u.atb = 0; running = false; checkEnd(); }, function (e) { running = false; console.error(e); });
  }
  function retarget(a, list) { if (a.target && !isDead(a.target)) return a.target; var al = alive(list); return al[Math.floor(Math.random() * al.length)]; }
  function perform(a) {
    var u = a.u;
    if (a.type === 'guard') { u.st.guard = true; say(u.m.name + ' 방어 자세', 1); fx.push({ k: 'guard', u: u, t: 0, dur: 0.6 }); Sound.play('ok'); return wait(0.5); }
    if (a.type === 'flee') {
      say('도망칠 길을 찾는다…', 1); Sound.play('cancel');
      return wait(0.7).then(function () {
        if (Math.random() < 0.65) { ended = true; say('무사히 도망쳤다!', 1.2); party.forEach(function (p) { p.slideOut = true; }); return wait(0.9).then(function () { finish('flee'); }); }
        say('도망치지 못했다!', 1.2); return wait(0.4);
      });
    }
    if (a.type === 'attack') { var t = retarget(a, foes); return strike(u, t, { kind: 'phys', pow: 1, el: null, fx: 'slash' }, null); }
    if (a.type === 'skill') {
      var s = SKILLS[a.k]; if (u.m.mp < s.mp) { say('MP가 모자라다', 1); return wait(0.6); }
      u.m.mp -= s.mp;
      if (s.kind === 'phys' || s.kind === 'mag') {
        if (s.tgt === 'all') return multi(u, alive(foes), s);
        return strike(u, retarget(a, foes), s, s.name);
      }
      return support(u, s, a.target, s.name);
    }
    if (a.type === 'item') {
      var it = ITEMS[a.k]; if (!Game.inv[a.k]) { say('아이템이 없다', 1); return wait(0.5); }
      Game.inv[a.k]--; return support(u, it, a.target, it.name);
    }
    if (a.type === 'etech') return enemyTech(a);
    return wait(0.1);
  }
  function damage(src, tgt, spec) {
    var mult = 1, label = null, crit = false;
    if (spec.kind === 'phys' && spec.miss !== false && Math.random() < 0.04) return { miss: true };
    var base = spec.kind === 'mag' ? stat(src, 'mag') * spec.pow * 1.5 - stat(tgt, 'mdef') * 0.6 : stat(src, 'atk') * spec.pow * 1.6 - stat(tgt, 'def') * 0.8;
    if (spec.el && tgt.side === 'e' && tgt.def.el && tgt.def.el[spec.el]) { mult = tgt.def.el[spec.el]; label = mult > 1 ? '약점!' : '내성'; }
    if (spec.kind === 'phys' && Math.random() < 0.07) { crit = true; mult *= 1.6; }
    if (tgt.st.guard) mult *= 0.5;
    var d = Math.max(1, Math.round(Math.max(base, stat(src, spec.kind === 'mag' ? 'mag' : 'atk') * 0.3) * mult * (0.9 + Math.random() * 0.2)));
    return { d: d, label: label, crit: crit };
  }
  function strike(u, t, spec, title) {
    if (!t) return wait(0.1);
    if (title) say(title, 1.1);
    var isP = u.side === 'p';
    var melee = spec.kind === 'phys';
    u.pose = melee ? 'attack' : 'cast'; u.poseT = 0.9;
    var go = melee ? lunge(u, t) : wait(0.35);
    if (!melee) fx.push({ k: 'charge', u: u, t: 0, dur: 0.45, col: spec.el === 'ice' ? '#9fe0ff' : spec.el === 'thunder' ? '#fff27a' : '#ffb35a' });
    return go.then(function () {
      var r = damage(u, t, spec);
      playFx(spec.fx || 'slash', t, spec);
      if (r.miss) { pop(t, 'MISS', '#ddd'); Sound.play('miss'); return wait(0.45); }
      Sound.play(r.crit ? 'crit' : spec.fx === 'fire' || spec.fx === 'blackfire' ? 'fire' : spec.fx === 'ice' ? 'ice' : spec.fx === 'bolt' ? 'bolt' : 'hit');
      if (r.label) pop(t, r.label, r.label === '약점!' ? '#ffe066' : '#aab', -0.5, 0.9);
      if (r.crit) { pop(t, '치명타!', '#ff9', -0.75, 0.9); shakeT = 0.35; }
      hurt(t, r.d, null, r.crit);
      if (spec.drain && isP === false) { u.hp = Math.min(u.max, u.hp + Math.round(r.d * 0.5)); pop(u, '+' + Math.round(r.d * 0.5), '#8f8'); }
      return wait(0.55);
    }).then(function () { return melee ? retreat(u) : wait(0.1); });
  }
  function multi(u, list, spec) {
    say(spec.name, 1.1); u.pose = spec.kind === 'phys' ? 'attack' : 'cast'; u.poseT = 1.2;
    fx.push({ k: 'charge', u: u, t: 0, dur: 0.5, col: '#ffb35a' });
    return wait(0.45).then(function () {
      Sound.play(spec.fx === 'fire' ? 'fire' : 'slash'); shakeT = 0.3;
      list.forEach(function (t, i) { setTimeout(function () { if (isDead(t)) return; playFx(spec.fx === 'spin' ? 'slash' : spec.fx, t, spec); var r = damage(u, t, spec); if (r.miss) { pop(t, 'MISS', '#ddd'); return; } if (r.label) pop(t, r.label, r.label === '약점!' ? '#ffe066' : '#aab', -0.5, 0.9); hurt(t, r.d, null, r.crit); }, i * 140); });
      return wait(0.6 + list.length * 0.14);
    });
  }
  function support(u, s, target, title) {
    say(title, 1.1); u.pose = 'cast'; u.poseT = 1.0;
    var targets = s.tgt === 'allies' ? alive(party) : [target || u];
    if (s.kind === 'revive' && target && target.m.hp > 0) { return wait(0.3).then(function () { pop(target, '효과 없음', '#ccc'); return wait(0.4); }); }
    if (s.tgt !== 'dead') targets = targets.filter(function (t) { return t.m.hp > 0; });
    return wait(0.35).then(function () {
      Sound.play('heal');
      targets.forEach(function (t) {
        playFx('heal', t);
        if (s.kind === 'heal') { var amt = s.hp ? s.hp : Math.round(stat(u, 'mag') * s.pow * 1.4 + 15); amt = Math.min(amt, Game.stat(t.m, 'hp') - t.m.hp); t.m.hp += amt; pop(t, '+' + amt, '#8ff0a8'); }
        if (s.kind === 'mp') { var mm = Math.min(s.mp, Game.stat(t.m, 'mp') - t.m.mp); t.m.mp += mm; pop(t, '+' + mm + ' MP', '#9cf'); }
        if (s.kind === 'cure') { t.st.poison = 0; t.st.sleep = 0; pop(t, '회복', '#cfe'); }
        if (s.kind === 'revive') { if (t.m.hp <= 0) { t.m.hp = Math.round(Game.stat(t.m, 'hp') * (s.pow || 0.5)); t.st = {}; t.atb = 30; pop(t, '부활!', '#ffe9a6'); } }
      });
      return wait(0.7);
    });
  }
  function enemyTech(a) {
    var u = a.u, t = ETECH[a.k];
    if (t.kind === 'charge') {
      say(u.def.name + '(이)가 ' + t.name + '… 방어하면 피해를 줄일 수 있다', 2.2); u.next = 'sootstorm';
      fx.push({ k: 'inhale', u: u, t: 0, dur: 1.4 }); Sound.play('roar'); return wait(1.3);
    }
    var target = retarget(a, party); if (!target) return wait(0.1);
    if (t.name) say(t.name, 1.1);
    if (t.kind === 'status') {
      u.pose = 'attack'; u.poseT = 0.7;
      return lunge(u, target, 0.5).then(function () {
        playFx(t.fx, target);
        if (Math.random() < t.chance && !target.st.sleep) { target.st.sleep = 6; pop(target, '잠들었다', '#c9b6ff'); } else pop(target, 'MISS', '#ddd');
        return wait(0.5);
      }).then(function () { return retreat(u); });
    }
    if (t.tgt === 'all') {
      u.pose = 'attack'; u.poseT = 1.0;
      return wait(0.35).then(function () {
        Sound.play(t.kind === 'mag' ? 'fire' : 'hit'); shakeT = 0.45; flash(t.fx === 'blackfire' ? '#ff6a2a' : '#fff', 0.25);
        alive(party).forEach(function (p, i) { setTimeout(function () { playFx(t.fx || 'claw', p); var r = damage(u, p, t); if (r.miss) { pop(p, 'MISS', '#ddd'); return; } hurt(p, r.d); if (t.st && Math.random() < t.chance && p.m.hp > 0) { p.st.poison = 4; pop(p, '독', '#c8f', -0.5); } }, i * 120); });
        return wait(1.0);
      });
    }
    return strike(u, target, { kind: t.kind, pow: t.pow, el: null, fx: t.fx || 'claw', drain: t.drain }, null).then(function () {
      if (t.st === 'poison' && target.m.hp > 0 && Math.random() < t.chance) { target.st.poison = 4; pop(target, '독', '#c8f', -0.5); }
    });
  }
  function hurt(t, d, col, crit) {
    if (t.side === 'p') { t.m.hp = Math.max(0, t.m.hp - d); if (t.m.hp <= 0) { t.st = {}; t.atb = 0; ready = ready.filter(function (q) { return q !== t; }); if (menu && menu.u === t) { menu = null; $('bcmd').hidden = true; } } }
    else { t.hp = Math.max(0, t.hp - d); if (t.hp <= 0 && !t.dead) { t.dead = true; Sound.play('miss'); } }
    if (t.st.sleep && d > 0) { t.st.sleep = 0; }
    t.flash = 0.18; t.pose = 'hurt'; t.poseT = 0.45; t.kick = 1;
    pop(t, String(d), col || (t.side === 'p' ? '#ffb3a6' : '#fff'), 0, crit ? 1.45 : 1);
    if (boss && t === boss && boss.phase === 1 && boss.hp > 0 && boss.hp < boss.max * 0.5) phase2();
  }
  function phase2() {
    boss.phase = 2; boss.acts = [['attack', 2], ['flametail', 2], ['blackfire', 2], ['inhale', 1]];
    queue.unshift({ u: boss, type: 'phase' });
    setTimeout(function () { flash('#ff8a3a', 0.6); shakeT = 0.8; Sound.play('roar'); say('심지삼킴이가 훔친 심지의 불길에 휩싸였다!', 2.4); fx.push({ k: 'burst', u: boss, t: 0, dur: 1.2 }); }, 400);
  }
  function lunge(u, t, k) {
    k = k || 1;
    var dx = (t.hx - u.hx), dist = u.side === 'p' ? Math.min(-40, dx * 0.55 * k) : Math.max(40, dx * 0.45 * k);
    return tween(u, 'ax', 0, dist, 0.22);
  }
  function retreat(u) { return tween(u, 'ax', u.ax, 0, 0.22); }
  function tween(o, key, a, b, dur) {
    return new Promise(function (r) {
      var t0 = performance.now();
      (function step() { var t = Math.min(1, (performance.now() - t0) / 1000 / dur), e = 1 - Math.pow(1 - t, 3); o[key] = a + (b - a) * e; if (t < 1) requestAnimationFrame(step); else r(); })();
    });
  }
  function pop(u, text, col, dy, scale) { fx.push({ k: 'num', u: u, text: text, col: col, t: 0, dur: 1.1, dy: dy || 0, s: scale || 1 }); }
  function flash(c, d) { flashCol = c; flashT = d; }
  function playFx(kind, t, spec) { fx.push({ k: kind || 'slash', u: t, t: 0, dur: kind === 'bolt' ? 0.5 : 0.65, seed: Math.random() * 100 }); if (kind === 'bolt') flash('#fffbe0', 0.12); }

  /* ---------- end of battle ---------- */
  function checkEnd() {
    if (ended) return;
    if (!alive(foes).length) { ended = true; setTimeout(victory, 700); }
    else if (!alive(party).length) { ended = true; setTimeout(defeat, 900); }
  }
  function victory() {
    menu = null; $('bcmd').hidden = true; Sound.music('victory'); Sound.play('win');
    party.forEach(function (p) { if (p.m.hp > 0) { p.pose = 'win'; p.poseT = 99; } });
    var exp = foes.reduce(function (s, f) { return s + f.def.exp; }, 0), gold = foes.reduce(function (s, f) { return s + f.def.gold; }, 0);
    Game.gold += gold; Game.stats.wins++;
    var lines = ['<p>경험치 <b>' + exp + '</b> · <b>' + gold + '</b>냥을 얻었다</p>'];
    Game.party.forEach(function (m) { if (m.hp <= 0) return; var res = Game.gainExp(m, exp); res.forEach(function (l) { lines.push('<p style="color:var(--gold)">' + l + '</p>'); }); });
    if (lines.length > 1) Sound.play('lvl');
    var e = $('bres'); e.innerHTML = '<h2>승리</h2>' + lines.join('') + '<div class="row" style="justify-content:center"><button type="button" class="btn go">계속</button></div>';
    e.hidden = false; e.querySelector('button').addEventListener('click', function () { finish('win'); });
  }
  function defeat() {
    menu = null; $('bcmd').hidden = true;
    var e = $('bres'); e.innerHTML = '<h2>전멸</h2><p>등불이 꺼졌다… 마지막으로 기록한 곳에서 다시 시작한다.</p><div class="row" style="justify-content:center"><button type="button" class="btn go">다시 하기</button></div>';
    e.hidden = false; e.querySelector('button').addEventListener('click', function () { finish('lose'); });
  }
  function finish(r) {
    active = false; $('battle').hidden = true; $('bres').hidden = true; $('bmsg').hidden = true; document.body.classList.remove('inbattle');
    window.removeEventListener('resize', resize);
    party.forEach(function (p) { if (p.m.hp <= 0 && r !== 'lose') p.m.hp = 1; });
    var f = resolveFn; resolveFn = null; if (f) f(r);
  }

  /* ---------- drawing ---------- */
  function frameFor(u) {
    if (u.side === 'p') {
      if (u.m.hp <= 0) return PF.ko;
      if (u.pose) return PF[u.pose];
      if (u.st.sleep) return PF.hurt;
      return PF.ready;
    }
    var base = u.def.f;
    if (u.def.boss) { if (u.pose === 'hurt') return 2; if (u.pose === 'attack') return u.phase === 2 ? 3 : 1; return u.phase === 2 ? 3 : 0; }
    if (u.pose === 'attack') return base + 1; if (u.pose === 'hurt') return base + 2; return base;
  }
  function drawUnit(u) {
    var atlas = u.side === 'p' ? SPRITES[u.m.id].atlas : u.def.a, img = IMG[atlas]; if (!img) return;
    var fi = frameFor(u), f = ATLAS[atlas][fi], maxH = Math.max.apply(null, ATLAS[atlas].map(function (q) { return q[3]; }));
    var s = u.size / maxH * (u.side === 'p' ? 1 : (u.def.boss ? 1 : 1.25)), w = f[2] * s, h = f[3] * s;
    var flip = false;
    if (u.side === 'p') flip = SPRITES[u.m.id].face[fi] === 'R';
    var breath = (u.side === 'p' ? 1 : 1.5) * Math.sin(time * 2.6 + u.hx * 0.01) * 0.012;
    var hover = u.side === 'e' && u.def.fly ? Math.sin(time * 3 + u.hx) * 8 - u.size * 0.18 : 0;
    var px = u.hx + u.ax + (u.kick ? (u.side === 'p' ? 10 : -10) * u.kick : 0), py = u.hy + hover;
    if (u.kick) u.kick = Math.max(0, u.kick - 0.08);
    if (introT < 0.8) px += (u.side === 'p' ? 1 : -1) * (1 - introT / 0.8) * W * 0.5;
    if (u.slideOut) px += (time % 100) * 0;
    // ground shadow
    x.save(); x.globalAlpha = 0.35 * u.alpha; x.fillStyle = '#000'; x.beginPath(); x.ellipse(px, u.hy + 2, Math.max(w, u.size * 0.5) * 0.38, u.size * 0.06, 0, 0, 7); x.fill(); x.restore();
    x.save(); x.globalAlpha = u.alpha; x.translate(px, py);
    if (u.dead) x.globalCompositeOperation = 'lighter';
    x.scale(flip ? -1 : 1, 1 + breath);
    x.drawImage(img, f[0], f[1], f[2], f[3], -w / 2, -h, w, h);
    if (u.flash > 0 || (u.side === 'p' && u.m.hp > 0 && u.m.hp < Game.stat(u.m, 'hp') * 0.25)) {
      x.globalCompositeOperation = 'source-atop';
      var low = !(u.flash > 0);
      x.globalAlpha = low ? 0.18 + Math.sin(time * 6) * 0.1 : 0.85;
      x.fillStyle = low ? '#ff3020' : '#fff'; x.fillRect(-w / 2, -h, w, h);
    }
    x.restore();
    if (u.side === 'e' && u.def.boss && u.phase === 2) {
      x.save(); x.globalCompositeOperation = 'lighter'; var g = x.createRadialGradient(px, py - h * 0.5, 0, px, py - h * 0.5, w * 0.6);
      g.addColorStop(0, 'rgba(255,140,50,' + (0.18 + Math.sin(time * 5) * 0.06) + ')'); g.addColorStop(1, 'rgba(255,80,20,0)'); x.fillStyle = g; x.fillRect(px - w, py - h * 1.2, w * 2, h * 1.4); x.restore();
    }
    if (u.st.sleep && !isDead(u)) { x.save(); x.fillStyle = '#d8ccff'; x.font = '700 ' + Math.round(u.size * 0.12) + 'px Gowun Batang,serif'; x.globalAlpha = 0.6 + Math.sin(time * 3) * 0.3; x.fillText('Z z', px + w * 0.2, py - h - 4 - Math.sin(time * 2) * 4); x.restore(); }
    if (u.st.guard) { x.save(); x.strokeStyle = 'rgba(140,200,255,.55)'; x.lineWidth = 3; x.beginPath(); x.ellipse(px, py - h * 0.5, w * 0.6, h * 0.58, 0, 0, 7); x.stroke(); x.restore(); }
    u.drawW = w; u.drawH = h; u.dx = px; u.dy = py;
  }
  function drawEnemyBars() {
    foes.forEach(function (f) {
      if (f.dead && f.alpha <= 0) return;
      var bw = Math.max(60, Math.min(f.drawW || 80, f.def.boss ? 260 : 110)), x0 = (f.dx || f.hx) - bw / 2, y0 = f.hy + 12;
      x.save(); x.globalAlpha = f.alpha;
      x.fillStyle = 'rgba(5,10,18,.8)'; rr(x0 - 2, y0 - 2, bw + 4, 10, 4); x.fill();
      x.fillStyle = f.def.boss && f.phase === 2 ? '#ff7a3c' : '#e8543c'; rr(x0, y0, bw * f.hp / f.max, 6, 3); x.fill();
      x.font = '600 12px Pretendard,system-ui,sans-serif'; x.fillStyle = '#f5efe2'; x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 4;
      x.fillText(f.name + (f.st.poison ? ' · 독' : '') + (f.st.sleep ? ' · 잠' : ''), x0 + bw / 2, y0 + 22);
      x.restore();
    });
  }
  function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function center(u) { return [u.dx || u.hx, (u.dy || u.hy) - (u.drawH || u.size) * 0.5]; }
  function drawFx(f) {
    var p = f.u ? center(f.u) : [W / 2, H / 2], t = f.t / f.dur, cx = p[0], cy = p[1], sz = f.u ? f.u.size : 100;
    x.save();
    if (f.k === 'num') {
      var rise = Math.min(1, f.t / 0.25), yy = cy - sz * 0.35 - rise * 26 - f.t * 18 + (f.dy || 0) * 30;
      x.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
      var fs = Math.round((f.text.length > 4 ? 18 : 28) * f.s * (t < 0.12 ? 1 + (0.12 - t) * 4 : 1));
      x.font = '700 ' + fs + 'px Gowun Batang,serif'; x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = '#120a06'; x.strokeText(f.text, cx, yy); x.fillStyle = f.col; x.fillText(f.text, cx, yy);
    } else if (f.k === 'slash' || f.k === 'claw' || f.k === 'light') {
      x.globalCompositeOperation = 'lighter'; x.translate(cx, cy); x.rotate(f.k === 'claw' ? 0.9 : -0.7);
      var col = f.k === 'light' ? '255,214,120' : f.k === 'claw' ? '255,170,160' : '255,250,235';
      for (var i = 0; i < (f.k === 'claw' ? 3 : 1); i++) {
        x.beginPath(); x.lineCap = 'round'; x.lineWidth = (1 - t) * 10 + 2; x.strokeStyle = 'rgba(' + col + ',' + (1 - t) + ')'; x.shadowColor = 'rgb(' + col + ')'; x.shadowBlur = 18;
        var a0 = -1.2 + t * 0.4, off = (i - 1) * 14; x.arc(off, 0, sz * 0.38, a0, a0 + Math.min(1, t * 3) * 2.2); x.stroke();
      }
      if (f.k === 'light') { var g = x.createRadialGradient(0, 0, 0, 0, 0, sz * 0.6 * (0.5 + t)); g.addColorStop(0, 'rgba(255,230,150,' + (0.8 * (1 - t)) + ')'); g.addColorStop(1, 'rgba(255,180,60,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, sz * 0.6 * (0.5 + t), 0, 7); x.fill(); }
    } else if (f.k === 'fire' || f.k === 'blackfire') {
      x.globalCompositeOperation = f.k === 'blackfire' ? 'source-over' : 'lighter';
      for (var j = 0; j < 26; j++) {
        var r1 = (Math.sin(f.seed + j * 12.9) * 0.5 + 0.5), r2 = (Math.sin(f.seed * 2 + j * 7.3) * 0.5 + 0.5);
        var px = cx + (r1 - 0.5) * sz * 0.8, py = cy + sz * 0.3 - t * sz * (0.5 + r2) , rad = sz * (0.08 + r2 * 0.1) * (1 - t * 0.6);
        var g2 = x.createRadialGradient(px, py, 0, px, py, rad);
        if (f.k === 'fire') { g2.addColorStop(0, 'rgba(255,240,180,' + (1 - t) + ')'); g2.addColorStop(0.4, 'rgba(255,140,40,' + (0.8 * (1 - t)) + ')'); g2.addColorStop(1, 'rgba(200,40,10,0)'); }
        else { g2.addColorStop(0, 'rgba(255,120,40,' + (0.9 * (1 - t)) + ')'); g2.addColorStop(0.5, 'rgba(40,10,30,' + (0.8 * (1 - t)) + ')'); g2.addColorStop(1, 'rgba(10,0,10,0)'); }
        x.fillStyle = g2; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
      }
    } else if (f.k === 'ice') {
      x.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 9; k++) {
        var ang = k / 9 * 6.28 + f.seed, d = sz * 0.6 * (1 - Math.min(1, t * 2.2)), sx = cx + Math.cos(ang) * d, sy = cy + Math.sin(ang) * d;
        x.save(); x.translate(sx, sy); x.rotate(ang + 1.57); x.fillStyle = 'rgba(190,235,255,' + (1 - t) + ')'; x.shadowColor = '#9be'; x.shadowBlur = 12;
        x.beginPath(); x.moveTo(0, -sz * 0.14); x.lineTo(sz * 0.04, 0); x.lineTo(0, sz * 0.14); x.lineTo(-sz * 0.04, 0); x.closePath(); x.fill(); x.restore();
      }
      if (t > 0.4) { var g3 = x.createRadialGradient(cx, cy, 0, cx, cy, sz * 0.5); g3.addColorStop(0, 'rgba(230,250,255,' + (1 - t) + ')'); g3.addColorStop(1, 'rgba(120,200,255,0)'); x.fillStyle = g3; x.beginPath(); x.arc(cx, cy, sz * 0.5, 0, 7); x.fill(); }
    } else if (f.k === 'bolt') {
      x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(255,250,200,' + (1 - t) + ')'; x.shadowColor = '#ffe96a'; x.shadowBlur = 22; x.lineJoin = 'round';
      for (var b = 0; b < 2; b++) { x.lineWidth = b ? 2 : 6; x.beginPath(); var bx = cx; x.moveTo(bx, 0); for (var yy2 = 0; yy2 < cy; yy2 += 26) { bx = cx + Math.sin(f.seed + yy2 * 0.3 + b) * 22; x.lineTo(bx, yy2); } x.lineTo(cx, cy); x.stroke(); }
    } else if (f.k === 'heal') {
      x.globalCompositeOperation = 'lighter';
      for (var h2 = 0; h2 < 14; h2++) { var a2 = h2 / 14 * 6.28 + f.seed, rr2 = sz * 0.3, hx2 = cx + Math.cos(a2 + t * 3) * rr2, hy2 = cy + sz * 0.3 - t * sz * 0.9 - (h2 % 3) * 10;
        x.fillStyle = 'rgba(170,255,190,' + (1 - t) + ')'; x.shadowColor = '#8f8'; x.shadowBlur = 10; x.beginPath(); x.arc(hx2, hy2, 3 + (h2 % 3), 0, 7); x.fill(); }
      x.strokeStyle = 'rgba(180,255,200,' + (1 - t) + ')'; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy + sz * 0.45, sz * 0.4 * (0.5 + t), sz * 0.09 * (0.5 + t), 0, 0, 7); x.stroke();
    } else if (f.k === 'dust' || f.k === 'spore') {
      for (var q = 0; q < 18; q++) { var a3 = q * 2.4 + f.seed, d3 = sz * 0.5 * t; x.fillStyle = (f.k === 'dust' ? 'rgba(210,190,255,' : 'rgba(190,230,90,') + (1 - t) * 0.8 + ')'; x.beginPath(); x.arc(cx + Math.cos(a3) * d3, cy + Math.sin(a3) * d3 * 0.7, 4, 0, 7); x.fill(); }
    } else if (f.k === 'charge') {
      x.globalCompositeOperation = 'lighter'; var cc = center(f.u), g4 = x.createRadialGradient(cc[0], cc[1], 0, cc[0], cc[1], sz * 0.7);
      g4.addColorStop(0, f.col.replace(')', '').replace('#', '') && 'rgba(255,220,150,' + (0.7 * Math.sin(t * 3.14)) + ')'); g4.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = g4; x.beginPath(); x.arc(cc[0], cc[1], sz * 0.7, 0, 7); x.fill();
    } else if (f.k === 'guard') {
      x.strokeStyle = 'rgba(150,210,255,' + (1 - t) + ')'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, sz * 0.4 * (0.6 + t * 0.6), 0, 7); x.stroke();
    } else if (f.k === 'inhale' || f.k === 'burst') {
      x.globalCompositeOperation = 'lighter';
      for (var z = 0; z < 20; z++) { var a4 = z / 20 * 6.28 + f.seed, d4 = sz * (f.k === 'inhale' ? 0.9 * (1 - t) : 0.2 + t * 0.9); x.fillStyle = 'rgba(255,150,60,' + (1 - t) + ')'; x.beginPath(); x.arc(cx + Math.cos(a4) * d4, cy + Math.sin(a4) * d4 * 0.6, 5, 0, 7); x.fill(); }
    }
    x.restore();
  }
  function draw() {
    if (!x) return;
    x.save();
    if (shakeT > 0) x.translate((Math.random() - .5) * 14 * shakeT, (Math.random() - .5) * 10 * shakeT);
    if (bg) { var s = Math.max(W / bg.width, H / bg.height) * 1.04, bw = bg.width * s, bh = bg.height * s; x.drawImage(bg, (W - bw) / 2 + Math.sin(time * 0.2) * 6, (H - bh) / 2 + (W < 640 ? -H * 0.06 : 0), bw, bh); }
    else { x.fillStyle = '#123'; x.fillRect(0, 0, W, H); }
    var vg = x.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(5,8,20,.25)'); vg.addColorStop(0.6, 'rgba(5,8,20,0)'); vg.addColorStop(1, 'rgba(5,8,20,.45)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
    var units = [].concat(foes, party).sort(function (a, b) { return a.hy - b.hy; });
    units.forEach(drawUnit);
    drawEnemyBars();
    if (menu && menu.level === 'target') {
      var tg = menu.targets[menu.sel]; if (tg) { var c = center(tg), ay = (tg.dy || tg.hy) - (tg.drawH || tg.size) - 14 + Math.sin(time * 8) * 4;
        x.fillStyle = '#f2c46d'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.moveTo(c[0] - 11, ay - 14); x.lineTo(c[0] + 11, ay - 14); x.lineTo(c[0], ay); x.closePath(); x.fill(); x.stroke(); }
    }
    if (menu && menu.level !== 'target') { var u = menu.u, c2 = center(u); x.fillStyle = '#f2c46d'; x.beginPath(); var ay2 = (u.dy || u.hy) - (u.drawH || u.size) - 8 + Math.sin(time * 8) * 3; x.moveTo(c2[0] - 8, ay2 - 10); x.lineTo(c2[0] + 8, ay2 - 10); x.lineTo(c2[0], ay2); x.fill(); }
    fx.forEach(drawFx);
    x.restore();
    if (flashT > 0) { x.save(); x.globalAlpha = Math.min(1, flashT * 3); x.fillStyle = flashCol; x.fillRect(0, 0, W, H); x.restore(); }
  }

  function init() {
    $('bcv').addEventListener('click', clickCanvas);
    $('bwait').addEventListener('click', function () { waitMode = !waitMode; this.textContent = waitMode ? '대기 모드' : '액티브 모드'; Sound.play('ok'); });
    return preload();
  }
  return {
    init: init, start: function (k, o) { active = true; return start(k, o); }, update: update, key: key,
    get active() { return active; }, get waitMode() { return waitMode; }, set waitMode(v) { waitMode = v; }
  };
})();
