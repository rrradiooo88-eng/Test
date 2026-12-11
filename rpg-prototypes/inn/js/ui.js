// 갈림길 여관 — HUD, dialogue, dice, panels, combat bars.
'use strict';
var UI = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var floats = [], marks = [], panel = null, dlg = null, diceOpen = false, overlay = null, combatOn = false, hbUnit = null, logLines = [];
  var touch = matchMedia('(pointer: coarse)').matches;

  /* ---------- small helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function face(i, cls) { if (i < 0) return '<i class="face none ' + (cls || '') + '"></i>'; return '<i class="face ' + (cls || '') + '" style="background-position:' + (i % 6) * 20 + '% ' + Math.floor(i / 6) * 100 + '%"></i>'; }
  var iconCache = {};
  // crop one atlas frame into a square data URL
  function spriteIcon(atlas, frame, size) {
    var k = atlas + frame + '_' + size; if (iconCache[k]) return iconCache[k];
    var img = World.TEX[atlas] && World.TEX[atlas].image, f = ATLAS[atlas][frame]; if (!img) return '';
    var c = document.createElement('canvas'); c.width = c.height = size; var x = c.getContext('2d');
    var s = Math.min(size / f[2], size / f[3]) * 0.94; x.drawImage(img, f[0], f[1], f[2], f[3], (size - f[2] * s) / 2, (size - f[3] * s) / 2, f[2] * s, f[3] * s);
    return (iconCache[k] = c.toDataURL());
  }
  // a portrait for any unit: party/NPC faces, monster sprites
  function unitFace(u, cls) {
    if (u.hero) return face(u.d.face, cls);
    if (u.key === 'cultist') return face(11, cls);
    if (u.key === 'wyrm') return face(5, cls);
    return '<i class="face spr ' + (cls || '') + '" style="background-image:url(' + spriteIcon(u.d.a, u.d.fr[0], 96) + ')"></i>';
  }
  var G = {
    'g-shove': '<path d="M5 18l6-6 3 3 5-8M15 7h4v4"/><circle cx="7" cy="7" r="2.5"/>',
    'g-wind': '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/>',
    'g-surge': '<path d="M13 2L5 13h6l-2 9 9-12h-6z"/>',
    'g-dash': '<path d="M4 12h12M11 6l6 6-6 6M3 7h5M3 17h5"/>',
    'g-help': '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10zM12 9v6M9 12h6"/>',
    'g-fire': '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-2 4-2 5-1-1-3-3-3-6-3 3-5 7-5 11 0 4 3 7 7 7z"/><path d="M12 22c-2 0-3-1.5-3-3.5S11 15 12 13c1 2 3 3.5 3 5.5S14 22 12 22z"/>',
    'g-missile': '<path d="M3 21l7-7M7 21l9-9M3 17l9-9M15 3l6 6-3 1-4-4z"/>',
    'g-hands': '<path d="M4 20l5-5M9 15c3-2 9-9 11-11-1 4-3 9-5 11M9 15c2-1 6-2 10-2M9 15c1-3 1-7 3-11"/>',
    'g-sleep': '<path d="M14 4h6l-6 7h6M5 11h5l-5 6h5M11 18h3l-3 3h3"/>',
    'g-ray': '<path d="M3 12h18M3 7l18 3M3 17l18-3"/><circle cx="3" cy="12" r="2"/>',
    'g-flame': '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
    'g-heal': '<path d="M8 3h8v5h5v8h-5v5H8v-5H3V8h5z"/>',
    'g-cure': '<path d="M7 11V5a1.5 1.5 0 0 1 3 0v5M10 10V3.5a1.5 1.5 0 0 1 3 0V10M13 10V5a1.5 1.5 0 0 1 3 0v7c0 5-3 9-7 9-3 0-5-3-6-6l-1-3a1.5 1.5 0 0 1 3-1l1 2"/>',
    'g-bless': '<path d="M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z"/>',
    'g-dawn': '<path d="M2 18h20M5 18a7 7 0 0 1 14 0M12 3v4M4 8l3 3M20 8l-3 3"/>'
  };
  function icon(id, size) {
    if (id.charAt(0) === 'i') return '<img src="' + spriteIcon('icons', +id.slice(1), size || 72) + '" alt="">';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + G[id] + '</svg>';
  }

  /* ---------- boot screens ---------- */
  function init() {
    $('app').addEventListener('click', function (e) {
      var b = e.target.closest('[data-do]'); if (!b) return; e.stopPropagation();
      var d = b.getAttribute('data-do'), arg = b.getAttribute('data-arg');
      Sound.resume(); Sound.play('cursor');
      if (d === 'panel') toggle(arg); else if (d === 'close') close();
      else if (d === 'act') Game.chooseAct(arg); else if (d === 'end') Game.endTurn();
      else if (d === 'cancelAim') Game.chooseAct(Game.aim);
      else if (d === 'leader') { if (Game.mode === 'explore') Game.setLeader(arg); else { var u = Game.heroes().filter(function (h) { return h.key === arg; })[0]; if (u) { World.cam.free = true; World.cam.tx = u.x; World.cam.tz = u.y; } } }
      else if (d === 'sound') { Sound.setOn(!Sound.isOn()); b.textContent = Sound.isOn() ? '소리 켬' : '소리 끔'; }
      else if (d === 'quaff') quaff(arg);
      else if (d === 'tab') { charTab = arg; renderPanel(); }
      else if (d === 'log') $('log').classList.toggle('open');
      else if (d === 'restart') { if (confirm('저장을 지우고 처음부터 시작할까요?')) { try { localStorage.removeItem('inn-crossroads-v1'); } catch (e2) {} location.reload(); } }
      else if (d === 'center') { World.cam.free = false; }
    });
    $('dlg').addEventListener('click', function (e) { if (e.target.closest('.choice')) return; advance(); });
    $('dice').addEventListener('click', function () { if (diceDone) diceFinish(); });
    $('tip').addEventListener('click', function () { hideTip(); });
  }
  function loading(p) { $('loadbar').style.width = Math.round(p * 100) + '%'; if (p >= 1) { $('goldicon').src = spriteIcon('icons', 5, 64); $('poticon').src = spriteIcon('icons', 0, 64); setTimeout(function () { $('loading').hidden = true; }, 200); } }
  function title(hasSave) {
    var t = $('title'); t.hidden = false;
    $('tcont').hidden = !hasSave;
    $('tnew').onclick = function () { begin(false); };
    $('tcont').onclick = function () { begin(true); };
    Sound.music('title');
    function begin(cont) {
      if (!cont && hasSave && !confirm('이전 저장을 지우고 새로 시작할까요?')) return;
      Sound.resume(); Sound.play('ok'); t.classList.add('out');
      setTimeout(function () { t.hidden = true; $('hud').hidden = false; Game.start(cont); }, 700);
    }
  }

  /* ---------- party frame ---------- */
  function party() {
    if (!Game.S) return;
    var hs = Game.heroes(); if (!hs.length) return;
    var lead = Game.leader, html = '';
    hs.forEach(function (u) {
      var st = Game.S.party[u.key], pct = Math.max(0, u.hp) / u.maxHp, slots = '';
      Object.keys(u.d.slots).forEach(function (lv) { for (var i = 0; i < u.d.slots[lv]; i++) slots += '<i class="pip' + (i < st.slots[lv] ? ' on' : '') + (lv === '2' ? ' l2' : '') + '"></i>'; });
      var cond = Object.keys(u.cond).filter(function (k) { return u.cond[k]; }).map(function (k) { return '<em style="color:' + COND[k].col + '">' + COND[k].name + '</em>'; }).join('');
      var cur = Game.C && Game.C.cur === u;
      html += '<button class="pm' + (u === lead && Game.mode === 'explore' ? ' lead' : '') + (cur ? ' cur' : '') + (u.cond.down ? ' down' : '') + '" data-do="leader" data-arg="' + u.key + '">' +
        face(u.d.face) + '<span class="pinfo"><b>' + u.name + '</b><span class="hpbar"><i style="width:' + pct * 100 + '%;background:' + (pct > .5 ? '#5fbf6a' : pct > .25 ? '#e0a83a' : '#d8453a') + '"></i></span>' +
        '<small>' + Math.max(0, u.hp) + '/' + u.maxHp + ' · AC ' + u.ac + '</small>' + (slots ? '<span class="pips">' + slots + '</span>' : '') + (cond ? '<span class="conds">' + cond + '</span>' : '') + '</span></button>';
    });
    $('party').innerHTML = html;
    $('gold').textContent = Game.S.gold;
    var pc = Game.S.inv.potion || 0; $('potc').textContent = pc;
    if (panel) renderPanel();
  }

  /* ---------- messages ---------- */
  function toast(html, cls) {
    var d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.innerHTML = html; $('toasts').appendChild(d);
    setTimeout(function () { d.classList.add('out'); }, 3600); setTimeout(function () { d.remove(); }, 4200);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  }
  function place(name, sub) { var p = $('place'); p.innerHTML = '<b><small>' + esc(sub) + '</small>' + esc(name) + '</b>'; p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); setTimeout(function () { p.classList.remove('on'); }, 2600); }
  function banner(t, s) { var b = $('banner'); b.innerHTML = '<b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : ''); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
  function fade(cb) { var f = $('fade'); f.classList.add('on'); setTimeout(function () { cb(); setTimeout(function () { f.classList.remove('on'); }, 120); }, 400); }
  function log(html) {
    logLines.push(html); if (logLines.length > 120) logLines.shift();
    var l = $('logbody'), d = document.createElement('div'); d.innerHTML = html; l.appendChild(d); while (l.children.length > 120) l.firstChild.remove(); l.scrollTop = l.scrollHeight;
    $('loglast').innerHTML = html;
  }

  /* ---------- world-anchored labels ---------- */
  function float(u, text, cls) {
    var d = document.createElement('div'); d.className = 'float ' + (cls || ''); d.textContent = text; $('floats').appendChild(d);
    var n = floats.filter(function (f) { return f.u === u && f.t < 0.4; }).length;
    floats.push({ el: d, u: u, t: 0, life: 1.4, dy: n * 22 });
  }
  function callout(u, text) {
    var d = document.createElement('div'); d.className = 'callout' + (u.hero ? '' : ' foe'); d.textContent = text; $('floats').appendChild(d);
    floats.push({ el: d, u: u, t: 0, life: 1.5, dy: -30, still: 1 });
  }
  function mark(x, y) { clearMarks(); var d = document.createElement('div'); d.className = 'mark'; $('floats').appendChild(d); marks.push({ el: d, x: x, y: y }); }
  function clearMarks() { marks.forEach(function (m) { m.el.remove(); }); marks = []; }
  var bars = {};
  function frame(dt) {
    dt = dt || 1 / 60;
    floats = floats.filter(function (f) {
      f.t += dt; if (f.t > f.life) { f.el.remove(); return false; }
      var u = f.u, h = (u.d.h || 1.5) + World.hAt(u.x, u.y) + (u.d.fly || 0), p = World.project(u.x, h, u.y);
      var rise = f.still ? 0 : f.t * 40;
      f.el.style.transform = 'translate(' + p.x + 'px,' + (p.y - 8 - rise - f.dy) + 'px) translate(-50%,-100%)';
      f.el.style.opacity = f.t > f.life - 0.35 ? (f.life - f.t) / 0.35 : 1;
      return true;
    });
    marks.forEach(function (m) { var p = World.project(m.x, World.hAt(m.x, m.y), m.y); m.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-50%)'; });
    // overhead bars in combat, name tags near the leader while exploring
    var seen = {};
    if (combatOn && Game.C) {
      Game.C.units.forEach(function (u) {
        if (u.dead || u.gone) return; var k = u.key + '_' + (u.id || (u.id = Math.random().toString(36).slice(2)));
        seen[k] = 1; var b = bars[k];
        if (!b) { b = bars[k] = document.createElement('div'); b.className = 'obar' + (u.hero ? ' ally' : ''); b.innerHTML = '<i></i><span></span>'; $('floats').appendChild(b); }
        var h = (u.d.h || 1.5) * (u.d.boss ? 0.78 : 1) + World.hAt(u.x, u.y) + (u.d.fly || 0), p = World.project(u.x, h, u.y);
        b.style.transform = 'translate(' + p.x + 'px,' + (p.y - 6) + 'px) translate(-50%,-100%)';
        b.firstChild.style.width = Math.max(0, u.hp) / u.maxHp * 100 + '%';
        var c = []; if (u.cond.prone) c.push('넘어짐'); if (u.cond.asleep) c.push('잠듦'); if (u.cond.blessed) c.push('축복'); if (u.cond.down) c.push('쓰러짐');
        b.lastChild.textContent = c.join(' ');
        b.classList.toggle('cur', Game.C.cur === u);
      });
    } else if (Game.mode === 'explore' && Game.leader) {
      Game.npcs.forEach(function (n) {
        var k = 'npc_' + n.key; if (Math.hypot(n.x - Game.leader.x, n.y - Game.leader.y) > 6.5) return; seen[k] = 1;
        var b = bars[k]; if (!b) { b = bars[k] = document.createElement('div'); b.className = 'ntag'; b.textContent = WHO[n.key].name; $('floats').appendChild(b); }
        var p = World.project(n.x, World.hAt(n.x, n.y) + (n.key === 'toby' || n.key === 'miu' ? 1.25 : 1.75), n.y);
        b.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-100%)';
      });
    }
    for (var k in bars) if (!seen[k]) { bars[k].remove(); delete bars[k]; }
    if (combatOn && hbUnit) resources(hbUnit);
  }

  /* ---------- tooltip ---------- */
  function tip(html, x, y) {
    var t = $('tip'); if (t.innerHTML !== html) t.innerHTML = html; t.hidden = false;
    var w = t.offsetWidth, h = t.offsetHeight, W = window.innerWidth, H = window.innerHeight;
    var px = Math.min(W - w - 8, Math.max(8, x + 18)), py = y - h - 18; if (py < 60) py = y + 26; if (py + h > H - 8) py = H - h - 8;
    t.style.transform = 'translate(' + px + 'px,' + py + 'px)';
  }
  function hideTip() { $('tip').hidden = true; }

  /* ---------- dialogue ---------- */
  // lines: [[who, text]...]; choices: [{t, check, end, once, passF, failF, go}]; after(): called when lines end, true if it took over
  function dialogue(lines, choices, bg, after) {
    hideTip();
    dlg = { lines: lines, i: 0, choices: choices, after: after, typing: false };
    $('dlg').hidden = false; $('dlg').classList.toggle('inside', bg === 'interior');
    $('dchoices').innerHTML = ''; showLine();
  }
  var typeT = null;
  function showLine() {
    var l = dlg.lines[dlg.i]; if (!l) return endLines();
    var w = WHO[l[0]] || { name: '', face: -1 };
    $('dface').innerHTML = w.face >= 0 ? face(w.face, 'big') : (l[0] === 'miu' ? '<i class="face big spr" style="background-image:url(' + spriteIcon('npc', 7, 160) + ')"></i>' : '');
    $('dface').hidden = w.face < 0 && l[0] !== 'miu';
    $('dname').textContent = w.name; $('dname').hidden = !w.name;
    $('dbox').classList.toggle('narr', l[0] === 'sys');
    var txt = l[1], el = $('dtext'), n = 0; el.textContent = ''; dlg.typing = true; clearInterval(typeT);
    Sound.play('talk');
    typeT = setInterval(function () { n += 2; el.textContent = txt.slice(0, n); if (n >= txt.length) { clearInterval(typeT); dlg.typing = false; } }, 22);
    dlg.full = txt;
    $('dnext').hidden = false;
  }
  function advance() {
    if (!dlg || diceOpen) return;
    if (dlg.typing) { clearInterval(typeT); $('dtext').textContent = dlg.full; dlg.typing = false; return; }
    if (dlg.i >= dlg.lines.length) return;
    dlg.i++;
    if (dlg.i < dlg.lines.length) showLine(); else endLines();
  }
  function endLines() {
    var d = dlg; $('dnext').hidden = true;
    if (d.after && d.after()) return;
    if (dlg !== d) return; // something else opened a dialogue
    if (d.choices && d.choices.length) renderChoices(d.choices);
    else closeDialogue();
  }
  function renderChoices(list) {
    var html = '';
    list.forEach(function (c, i) {
      var tag = '';
      if (c.check) {
        var ci = Game.checkInfo(c.check);
        tag = '<span class="ctag">' + face(ci.who.d.face, 'tiny') + c.check.skill + ' ' + Rules.sign(ci.bonus) + ' · DC ' + c.check.dc + ' · <b>' + Math.round(ci.p * 100) + '%</b>' + (ci.adv ? ' · 이점' : '') + '</span>';
      }
      var t = c.t.replace(/^\[([^\]]+)\]\s*/, '<span class="skill">$1</span> ');
      html += '<button class="choice' + (c.check ? ' chk' : '') + (c.end ? ' leave' : '') + '" data-i="' + i + '"><kbd>' + (i + 1) + '</kbd><span>' + t + tag + '</span></button>';
    });
    var box = $('dchoices'); box.innerHTML = html;
    Array.prototype.forEach.call(box.children, function (b) { b.onclick = function (e) { e.stopPropagation(); pickChoice(+b.getAttribute('data-i')); }; });
  }
  function pickChoice(i) {
    var c = dlg && dlg.choices && dlg.choices[i]; if (!c || diceOpen || !$('dchoices').children.length) return;
    Sound.play('ok');
    if (c.check) { $('dchoices').innerHTML = ''; Game.check(c, function (ok) { closeDialogue(); if (ok) c.passF(); else c.failF(); }); return; }
    closeDialogue();
    if (c.end) return;
    if (c.passF && !c.go) c.passF(); else c.go();
  }
  function closeDialogue() { clearInterval(typeT); dlg = null; $('dlg').hidden = true; }

  /* ---------- dice ---------- */
  var diceDone = false, diceCb = null;
  function dice(info, cb) {
    diceOpen = true; diceDone = false; diceCb = cb;
    var D = $('dice'); D.hidden = false; D.className = 'rolling';
    $('dwho').innerHTML = face(info.who.d.face) + '<b>' + info.who.name + '</b> · ' + info.skill + ' 판정';
    $('ddc').innerHTML = '목표 <b>DC ' + info.dc + '</b>';
    var rolls = info.roll.rolls, dies = $('ddies');
    dies.innerHTML = rolls.map(function () { return '<div class="d20"><svg viewBox="0 0 100 100"><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" /><polygon class="in" points="50,20 78,66 22,66"/><path d="M50 3L50 20M93 27L78 66M93 73L78 66M50 97L50 80M7 73L22 66M7 27L22 66M50 20L22 66M50 20L78 66" /></svg><span>?</span></div>'; }).join('');
    $('dsum').innerHTML = ''; $('dres').textContent = ''; $('dhint').textContent = info.adv ? (info.adv > 0 ? '이점: 두 번 굴려 높은 쪽' : '불리: 두 번 굴려 낮은 쪽') : '';
    Sound.play('dice');
    var spans = dies.querySelectorAll('span'), n = 0;
    var spin = setInterval(function () {
      n++; spans.forEach(function (s) { s.textContent = 1 + Math.floor(Math.random() * 20); });
      if (n > 14) {
        clearInterval(spin);
        spans.forEach(function (s, i) { s.textContent = rolls[i]; if (rolls.length > 1 && rolls[i] !== info.roll.r) s.parentNode.classList.add('drop'); if (rolls[i] === 20) s.parentNode.classList.add('nat20'); if (rolls[i] === 1) s.parentNode.classList.add('nat1'); });
        $('dsum').innerHTML = info.roll.r + ' <small>' + Rules.sign(info.bonus) + ' ' + info.skill + '</small> = <b>' + info.total + '</b>';
        setTimeout(function () {
          D.className = info.ok ? 'pass' : 'fail';
          $('dres').textContent = info.roll.r === 20 ? '대성공!' : info.roll.r === 1 ? '대실패…' : info.ok ? '성공' : '실패';
          Sound.play(info.ok ? 'lvl' : 'miss'); diceDone = true;
          setTimeout(function () { if (diceOpen && diceDone) diceFinish(); }, 1700);
        }, 380);
      }
    }, 55);
  }
  function diceFinish() { if (!diceOpen) return; diceOpen = false; $('dice').hidden = true; var cb = diceCb; diceCb = null; cb && cb(); }

  /* ---------- combat HUD ---------- */
  function combat(on) {
    combatOn = on; document.body.classList.toggle('incombat', on);
    $('init').hidden = !on; $('hotbar').hidden = true; $('log').hidden = !on; $('tools').hidden = on;
    if (!on) { $('logbody').innerHTML = ''; $('loglast').innerHTML = ''; hbUnit = null; for (var k in bars) { bars[k].remove(); delete bars[k]; } }
    party();
  }
  function turn(order, cur) {
    var html = '', C = Game.C;
    order.forEach(function (u) {
      if (u.dead || u.gone) return;
      html += '<div class="ini' + (u === cur ? ' cur' : '') + (u.hero ? ' ally' : ' foe') + (u.cond.down ? ' down' : '') + '">' + unitFace(u) + '<i class="ihp" style="width:' + Math.max(0, u.hp) / u.maxHp * 100 + '%"></i></div>';
    });
    $('initlist').innerHTML = html; $('round').textContent = C.round + '라운드';
    $('turnname').innerHTML = '<b style="color:' + (cur.hero ? cur.d.col : '#ff8a7a') + '">' + cur.name + '</b>의 차례';
    party();
  }
  function hotbar(u) {
    hbUnit = u; var hb = $('hotbar');
    if (!u) { hb.hidden = true; return; }
    hb.hidden = false;
    var html = '';
    u.d.acts.forEach(function (id, i) {
      var a = ACTS[id], why = Game.canUse(u, id), slot = a.slot ? Game.slotFor(u, a.slot) : 0;
      var cnt = a.item ? (Game.S.inv[a.item] || 0) : a.uses ? (Game.S.party[u.key].uses[id] ? 1 : 0) : null;
      html += '<button class="hb' + (why ? ' off' : '') + (Game.aim === id ? ' on' : '') + '" data-do="act" data-arg="' + id + '" data-tip="' + id + '">' +
        icon(a.icon, 72) + '<kbd>' + (i + 1) + '</kbd><i class="cost ' + a.cost + '"></i>' + (a.slot ? '<em class="lv">' + (slot || a.slot) + '</em>' : '') + (cnt !== null ? '<em class="cnt">' + cnt + '</em>' : '') + '</button>';
    });
    $('hbacts').innerHTML = html;
    Array.prototype.forEach.call($('hbacts').children, function (b) {
      var id = b.getAttribute('data-tip');
      b.onmouseenter = function () { var a = ACTS[id], why = Game.canUse(u, id), r = b.getBoundingClientRect(); tip('<b>' + a.name + '</b> <span class="costname ' + a.cost + '">' + { action: '행동', bonus: '보조 행동', free: '무료' }[a.cost] + '</span><br>' + a.desc + (why ? '<br><span class="bad">' + why + '</span>' : ''), r.left, r.top); };
      b.onmouseleave = hideTip;
    });
    resources(u);
  }
  var lastRes = '';
  function resources(u) {
    var s = '<span class="res action' + (u.act ? ' on' : '') + '">행동' + (u.act > 1 ? ' ×' + u.act : '') + '</span><span class="res bonus' + (u.bonus ? ' on' : '') + '">보조</span><span class="res move">이동 <b>' + Math.max(0, u.move - (u.cond.prone ? Math.ceil(u.spd / 2) : 0)) + '</b>/' + u.spd + '</span>';
    if (s !== lastRes) { $('hbres').innerHTML = s; lastRes = s; }
  }
  function aim(id) {
    var a = id && ACTS[id];
    $('aimhint').hidden = !id;
    if (id) $('aimtext').innerHTML = '<b>' + a.name + '</b> · ' + (a.target === 'point' || a.target === 'cone' ? '방향이나 지점을 고르세요' : a.target === 'aura' || a.target === 'allies' ? '아무 곳이나 눌러 시전' : '대상을 고르세요') + (touch ? ' · 두 번 눌러 확정' : ' · 우클릭 취소');
    if (hbUnit) hotbar(hbUnit);
  }
  function defeat(cb) {
    var o = $('over'); o.hidden = false;
    o.innerHTML = '<div class="overbox"><h2>일행이 모두 쓰러졌다</h2><p>그을음이 눈앞을 덮는다…</p><button class="btn gold" id="retry">전투 직전으로 돌아가기</button></div>';
    $('retry').onclick = function () { o.hidden = true; cb(); };
  }
  function ending(kind, st) {
    var e = ENDINGS[kind], o = $('over'); o.hidden = false; o.className = 'end ' + kind;
    o.innerHTML = '<div class="endbg"></div><div class="overbox endbox"><small>엔딩</small><h2>' + e.title + '</h2><p>' + e.text + '</p>' +
      '<dl><dt>판정 성공</dt><dd>' + st.pass + '</dd><dt>판정 실패</dt><dd>' + st.fail + '</dd><dt>쓰러뜨린 적</dt><dd>' + st.kills + '</dd><dt>전투 라운드</dt><dd>' + st.rounds + '</dd><dt>플레이 시간</dt><dd>' + st.mins + '분</dd></dl>' +
      '<p class="other">엔딩은 셋입니다. 다른 선택을 하면 다른 밤이 옵니다.</p><button class="btn gold" onclick="location.reload()">처음으로</button></div>';
  }

  /* ---------- panels ---------- */
  var charTab = 'kai';
  function toggle(name) { if (panel === name) return close(); if (dlg || diceOpen) return; panel = name; $('panel').hidden = false; renderPanel(); Sound.play('ok'); }
  function close() { panel = null; $('panel').hidden = true; }
  function renderPanel() {
    var S = Game.S, b = $('pbody'), h = '';
    if (!S) return;
    if (panel === 'inv') {
      h = '<h3>소지품</h3><p class="goldline"><img src="' + spriteIcon('icons', 5, 64) + '" alt=""> 금화 <b>' + S.gold + '</b>냥</p><div class="items">';
      var any = false;
      Object.keys(S.inv).forEach(function (k) {
        if (!S.inv[k] || !ITEMS[k]) return; any = true; var it = ITEMS[k];
        h += '<div class="item"><img src="' + spriteIcon('icons', it.icon, 96) + '" alt=""><div><b>' + it.name + (S.inv[k] > 1 ? ' ×' + S.inv[k] : '') + '</b><p>' + it.desc + '</p>' + (k === 'potion' && Game.mode === 'explore' ? '<button class="btn sm" data-do="quaff">가장 다친 동료에게 먹이기</button>' : '') + '</div></div>';
      });
      if (!any) h += '<p class="dim">가진 것이 없다.</p>';
      h += '</div>';
    } else if (panel === 'journal') {
      h = '<h3>일지</h3><ul class="quests">';
      var q = S.quests, keys = Object.keys(q).sort(function (a, b2) { return (q[a].done ? 1 : 0) - (q[b2].done ? 1 : 0); });
      keys.forEach(function (k) { h += '<li class="' + (q[k].done ? 'done' : '') + '">' + q[k].t + '</li>'; });
      h += '</ul><h4>조작</h4><p class="dim">' + (touch ? '땅을 눌러 이동, 사람이나 물건을 눌러 대화·조사. 한 손가락으로 끌면 화면 이동, 두 손가락으로 확대. 전투에서는 한 번 눌러 미리 보고 한 번 더 눌러 확정.' :
        '클릭 또는 <kbd>WASD</kbd>로 이동, 사람·물건 클릭으로 대화·조사. <kbd>Tab</kbd> 앞장설 동료 바꾸기, <kbd>I</kbd> 소지품, <kbd>J</kbd> 일지, <kbd>C</kbd> 캐릭터, 휠 확대.<br>전투: 숫자키로 행동 고르기, 대상 클릭, <kbd>Space</kbd> 턴 종료, 우클릭/<kbd>Esc</kbd> 취소, <kbd>WASD</kbd> 화면 이동, <kbd>C</kbd> 화면 복귀.') + '</p>';
    } else if (panel === 'char') {
      var u = Game.heroes().filter(function (x) { return x.key === charTab; })[0] || Game.heroes()[0], d = u.d, st = S.party[u.key];
      h = '<div class="tabs">' + PARTY_ORDER.map(function (k) { return '<button class="tab' + (k === u.key ? ' on' : '') + '" data-do="tab" data-arg="' + k + '">' + face(HEROES[k].face, 'tiny') + HEROES[k].name + '</button>'; }).join('') + '</div>';
      h += '<div class="sheet"><div class="shead">' + face(d.face, 'big') + '<div><h3>' + d.name + ' <small>' + d.lv + '레벨 ' + d.cls + '</small></h3><p class="dim">' + d.bio + '</p>' +
        '<p class="core"><span>HP <b>' + Math.max(0, u.hp) + '/' + u.maxHp + '</b></span><span>AC <b>' + u.ac + '</b></span><span>이동 <b>' + u.spd + '칸</b></span><span>숙련 <b>+2</b></span>' + (d.spellAb ? '<span>주문 DC <b>' + Rules.spellDC(u) + '</b></span><span>주문 공격 <b>' + Rules.sign(Rules.spellAtk(u)) + '</b></span>' : '') + '</p></div></div>';
      h += '<div class="abils">' + Object.keys(ABIL).map(function (k) { return '<div class="ab' + (d.saves.indexOf(k) >= 0 ? ' sv' : '') + '"><small>' + ABIL[k] + '</small><b>' + Rules.sign(Rules.mod(d.st[k])) + '</b><i>' + d.st[k] + '</i></div>'; }).join('') + '</div>';
      h += '<div class="cols"><div><h4>기술</h4><ul class="skills">' + Object.keys(SKILL).map(function (s) { var p = d.prof.indexOf(s) >= 0; return '<li class="' + (p ? 'prof' : '') + '"><span>' + s + ' <small>' + ABIL[SKILL[s]] + '</small></span><b>' + Rules.sign(Rules.skillBonus(u, s)) + '</b></li>'; }).join('') + '</ul></div>';
      h += '<div><h4>무기</h4><p>' + d.weapon.name + ' · 명중 ' + Rules.sign(Rules.weaponAtk(u)) + ' · ' + Rules.weaponDmg(u) + ' ' + d.weapon.type + '</p>';
      if (Object.keys(d.slots).length) h += '<h4>주문 슬롯</h4><p>' + Object.keys(d.slots).map(function (lv) { return lv + '레벨 ' + st.slots[lv] + '/' + d.slots[lv]; }).join(' · ') + '</p>';
      h += '<h4>행동</h4><ul class="acts">' + d.acts.map(function (id) { var a = ACTS[id]; return '<li><i class="aic">' + icon(a.icon, 64) + '</i><div><b>' + a.name + '</b> <span class="costname ' + a.cost + '">' + { action: '행동', bonus: '보조 행동', free: '무료' }[a.cost] + '</span><p>' + a.desc + '</p></div></li>'; }).join('') + '</ul></div></div></div>';
    } else if (panel === 'menu') {
      h = '<h3>메뉴</h3><div class="menu"><button class="btn" data-do="sound">' + (Sound.isOn() ? '소리 켬' : '소리 끔') + '</button><button class="btn" data-do="panel" data-arg="journal">조작법과 일지</button><button class="btn" data-do="restart">처음부터 다시</button></div><p class="dim">진행은 이동할 때마다 이 브라우저에 자동 저장됩니다.</p>';
    }
    b.innerHTML = h + '<button class="x" data-do="close" aria-label="닫기">×</button>';
  }
  function quaff() {
    var hs = Game.heroes().filter(function (u) { return u.hp < u.maxHp; }).sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; });
    if (!hs.length) { toast('모두 멀쩡하다'); return; }
    var u = hs[0], r = Rules.roll('2d4+2'); u.hp = Math.min(u.maxHp, u.hp + r.total); u.cond.down = 0; Game.S.party[u.key].hp = u.hp;
    Game.give('potion', -1); float(u, '+' + r.total, 'heal'); Sound.play('potion'); toast(u.name + '이(가) 물약을 마셨다 (+' + r.total + ')'); Game.save(); party();
  }

  /* ---------- keyboard ---------- */
  function key(e) {
    if (diceOpen) { if (diceDone && (e.code === 'Space' || e.code === 'Enter')) diceFinish(); return true; }
    if (dlg) {
      if (e.code === 'Space' || e.code === 'Enter') { if ($('dchoices').children.length) return true; advance(); return true; }
      if (/^Digit[1-9]$/.test(e.code)) { pickChoice(+e.code.slice(5) - 1); return true; }
      return true;
    }
    if (panel) { if (e.code === 'Escape' || (e.code === 'KeyI' && panel === 'inv') || (e.code === 'KeyJ' && panel === 'journal') || ((e.code === 'KeyC' || e.code === 'KeyK') && panel === 'char')) { close(); return true; } return e.code !== 'KeyW' && e.code !== 'KeyA' && e.code !== 'KeyS' && e.code !== 'KeyD'; }
    if (!$('over').hidden || !$('title').hidden) return true;
    return false;
  }
  function blocking() { return !!dlg || diceOpen || !!panel || !$('over').hidden; }

  return { init: init, loading: loading, title: title, party: party, toast: toast, place: place, banner: banner, fade: fade, log: log, float: float, callout: callout,
    mark: mark, clearMarks: clearMarks, frame: frame, tip: tip, hideTip: hideTip, dialogue: dialogue, closeDialogue: closeDialogue, dice: dice,
    combat: combat, turn: turn, hotbar: hotbar, aim: aim, defeat: defeat, ending: ending, toggle: toggle, close: close, key: key, blocking: blocking, spriteIcon: spriteIcon };
})();
