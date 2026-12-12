// HUD, screens and floating numbers for 재의 기사.
'use strict';
var UIx = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var paused = false, screen = 'loading', deadCb = null, hpLag = 1, bLag = 1, bossDmgSum = 0, bossDmgT = 0, hurtT = 0, lastNear = null;
  function init() {
    if (touch) document.getElementById('app').classList.add('touch');
    $('startBtn').onclick = startGame;
    $('riseBtn').onclick = rise;
    $('againBtn').onclick = function () { location.reload(); };
    $('resumeBtn').onclick = function () { pause(false); };
    $('menuBtn').onclick = function () { pause(true); };
    $('soundBtn').onclick = function () { Sound.setOn(!Sound.isOn()); $('soundBtn').textContent = Sound.isOn() ? '소리 끄기' : '소리 켜기'; };
    $('prompt').onclick = function () { Game.__debug.interact(); };
    if (touch) { $('tKeys').hidden = true; $('tTouch').hidden = false; }
  }
  function loading(q) { $('loadbar').style.width = Math.round(q * 100) + '%'; if (q >= 1) setTimeout(function () { $('loading').hidden = true; }, 250); }
  function title() { screen = 'title'; $('title').hidden = false; Sound.music('title'); setTimeout(function () { $('startBtn').focus(); }, 50); }
  function startGame() {
    if (screen !== 'title') return;
    Sound.resume(); screen = 'play';
    $('title').classList.add('out'); setTimeout(function () { $('title').hidden = true; }, 800);
    $('hud').hidden = false; $('gl').focus(); Game.start();
  }
  function rise() { if (screen !== 'dead') return; screen = 'play'; $('dead').classList.remove('on'); setTimeout(function () { $('dead').hidden = true; }, 300); if (deadCb) deadCb(); }
  function key(e) {
    if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return true; }
    if (screen === 'dead' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE')) { rise(); return true; }
    if (screen === 'ending' && e.code === 'Enter') { location.reload(); return true; }
    if (paused && (e.code === 'Escape' || e.code === 'Enter')) { pause(false); return true; }
    return paused || screen === 'title' || screen === 'loading';
  }
  function pause(on) { if (screen !== 'play' && on) return; paused = on; $('pause').hidden = !on; if (on) $('resumeBtn').focus(); else $('gl').focus(); }
  function toast(t, life) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; d.style.setProperty('--life', (life || 3.6) + 's');
    var box = $('toasts'); box.appendChild(d); while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () { d.remove(); }, (life || 3.6) * 1000 + 700);
  }
  function banner(t) { var b = $('banner'); b.textContent = t; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
  function place(n, s) { var p = $('place'); p.querySelector('b').textContent = n; p.querySelector('small').textContent = s; p.classList.add('on'); setTimeout(function () { p.classList.remove('on'); }, 3200); }
  function float(u, txt, cls) {
    var h = u.spr ? (u === Game.b ? 3.6 + (u.h || 0) : 2.2) : 2;
    var q = World.project(u.x + (Math.random() - .5) * 0.6, h, u.y); if (!q.on) return;
    var d = document.createElement('div'); d.className = 'fl ' + (cls || ''); d.textContent = txt; d.style.left = q.x + 'px'; d.style.top = q.y + 'px';
    $('floats').appendChild(d); setTimeout(function () { d.remove(); }, 950);
  }
  function hurt() { var h = $('hurt'); h.classList.add('on'); hurtT = 0.12; }
  function bossDmg(n) { bossDmgSum += n; bossDmgT = 2.2; $('bossDmg').textContent = bossDmgSum; $('bossDmg').classList.add('on'); }
  function bossBar(on) { $('boss').classList.toggle('off', !on); if (on) { bLag = 1; bossDmgSum = 0; } }
  function dead(cb) { deadCb = cb; screen = 'dead'; var d = $('dead'); d.hidden = false; void d.offsetWidth; d.classList.add('on'); setTimeout(function () { $('riseBtn').focus(); }, 600); }
  function fade(mid) { var f = $('fade'); f.classList.add('on'); setTimeout(function () { mid(); setTimeout(function () { f.classList.remove('on'); }, 80); }, 480); }
  function won() { screen = 'won'; $('won').hidden = false; $('boss').classList.add('off'); }
  function ending(s) {
    screen = 'ending'; $('won').hidden = true; $('hud').hidden = true;
    $('eTime').textContent = s.mins + ':' + (s.secs < 10 ? '0' : '') + s.secs; $('eDeaths').textContent = s.deaths; $('eFlasks').textContent = s.flasks;
    var e = $('ending'); e.hidden = false; void e.offsetWidth; e.classList.add('on'); setTimeout(function () { $('againBtn').focus(); }, 800);
  }
  function frame(dt, p, b, locked, near, fight) {
    if (!p) return;
    var hp = Math.max(0, p.hp / Game.P_MAX.hp), st = Math.max(0, p.st / Game.P_MAX.st);
    hpLag = hpLag > hp ? Math.max(hp, hpLag - dt * 0.35) : hp;
    $('hpNow').style.width = hp * 100 + '%'; $('hpLag').style.width = hpLag * 100 + '%';
    $('stNow').style.width = st * 100 + '%'; $('stBar').classList.toggle('low', p.st < 15);
    $('flaskN').textContent = p.flasks; $('flask').classList.toggle('empty', p.flasks <= 0);
    if (hurtT > 0) { hurtT -= dt; if (hurtT <= 0) $('hurt').classList.remove('on'); }
    if (b) {
      var bh = Math.max(0, b.hp / Game.BOSS_HP); bLag = bLag > bh ? Math.max(bh, bLag - dt * 0.25) : bh;
      $('bNow').style.width = bh * 100 + '%'; $('bLag').style.width = bLag * 100 + '%';
      $('bPoise').style.width = (b.s === 'stagger' ? 0 : Math.max(0, b.poise / Game.POISE) * 100) + '%';
      if (bossDmgT > 0) { bossDmgT -= dt; if (bossDmgT <= 0) { bossDmgSum = 0; $('bossDmg').classList.remove('on'); } }
      var r = $('reticle');
      if (locked && b.s !== 'dying') { var q = World.project(b.x, 2.4 + (b.h || 0), b.y); r.style.display = q.on ? 'block' : 'none'; r.style.transform = 'translate(' + q.x + 'px,' + q.y + 'px)'; r.style.borderColor = b.s === 'stagger' ? '#ffd27a' : ''; }
      else r.style.display = 'none';
    }
    if (near !== lastNear) {
      lastNear = near; var pr = $('prompt'), ub = document.querySelector('[data-btn=use]');
      if (near) {
        var label = near === 'rest' ? '잿불 곁에서 쉬기' : '안개 속으로 들어가기';
        pr.innerHTML = (touch ? '' : '<kbd>E</kbd> ') + label; pr.hidden = false;
        ub.hidden = false; ub.textContent = near === 'rest' ? '쉬기' : '들어가기';
      } else { pr.hidden = true; ub.hidden = true; }
    }
  }
  return { init: init, loading: loading, title: title, key: key, pause: pause, paused: function () { return paused; }, toast: toast, banner: banner, place: place, float: float, hurt: hurt, bossDmg: bossDmg, bossBar: bossBar, dead: dead, fade: fade, won: won, ending: ending, frame: frame, touch: touch };
})();
