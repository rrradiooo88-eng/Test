// DOM interface: HUD, minimap, floating text, item labels, dialogue, inventory, shops, menus.
'use strict';
var UI = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var panel = null, dlg = null, floats = [], labels = [], explored = {}, mapBig = false, sel = { area: 'bag', i: 0 }, tipItem = null, tsel = 0;
  var SPEAK = { ian: ['이안', 0], elder: ['마루 할머니', 3], merchant: ['상인 브론', 4], boss: ['그을음 군주', 5], smith: ['대장장이 소라'], guard: ['파수꾼 덕배'], girl: ['꼬마 미미'],
    miner1: ['광부 할아버지'], miner2: ['견습 광부 토비'], lost1: ['쓰러진 광부'], lost2: ['갇힌 견습 광부'] };
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (b) { b.addEventListener('click', function () { Sound.resume(); Sound.play('ok'); toggle(b.dataset.open); }); });
    $('bt-map').addEventListener('click', function () { toggleMap(); });
    $('mm').addEventListener('click', function () { toggleMap(); });
    $('dlg').addEventListener('click', function () { advance(); });
    document.addEventListener('click', function (e) { var c = e.target.closest && e.target.closest('[data-act]'); if (c) { Sound.resume(); act(c.dataset.act, c); } });
    $('panel').addEventListener('click', function (e) { if (e.target === $('panel')) close(); });
  }
  function loading(p) { $('tload').firstChild.style.width = Math.round(p * 100) + '%'; }
  function title(has) {
    $('tload').hidden = true; var m = $('tmenu'); m.hidden = false;
    m.innerHTML = '<button type="button" class="opt sel" data-act="new">새 모험</button><button type="button" class="opt" data-act="cont"' + (has ? '' : ' disabled') + '>이어하기</button>';
    tsel = 0;
  }

  /* ---------- keys ---------- */
  function key(k) {
    if (!$('title').hidden) {
      var opts = Array.prototype.filter.call($('tmenu').children, function (b) { return !b.disabled; });
      if (k === 'up' || k === 'down') { tsel = (tsel + 1) % opts.length; opts.forEach(function (b, i) { b.classList.toggle('sel', i === tsel); }); Sound.play('cursor'); }
      if (k === 'atk' && opts[tsel]) opts[tsel].click();
      return true;
    }
    if (dlg) { if (k === 'atk' || k === 'esc') advance(); return true; }
    if (!$('dead').hidden) { if (k === 'atk') $('dead').querySelector('button').click(); return true; }
    if (!$('ending').hidden) return true;
    if (panel) {
      if (k === 'esc' || (k === 'inv' && panel === 'inv') || (k === 'char' && panel === 'char')) { if (tipItem) closeTip(); else close(); return true; }
      if (k === 'inv' || k === 'char') { open(k); return true; }
      if (panel === 'inv' || panel === 'shop') return navKey(k);
      if (panel === 'wp' || panel === 'menu' || panel === 'smith' || panel === 'char') return listKey(k);
      return true;
    }
    if (mapBig && (k === 'esc' || k === 'map')) { toggleMap(); return true; }
    return false;
  }
  function listKey(k) {
    var opts = Array.prototype.filter.call(document.querySelectorAll('#pbody .opt'), function (b) { return !b.disabled; });
    if (!opts.length) return true;
    var i = opts.indexOf(document.querySelector('#pbody .opt.sel')); if (i < 0) i = 0;
    if (k === 'up' || k === 'down') { opts.forEach(function (b) { b.classList.remove('sel'); }); i = (i + (k === 'up' ? -1 : 1) + opts.length) % opts.length; opts[i].classList.add('sel'); opts[i].scrollIntoView({ block: 'nearest' }); Sound.play('cursor'); }
    if (k === 'atk') { if (!document.querySelector('#pbody .opt.sel')) opts[0].classList.add('sel'); else opts[i].click(); }
    return true;
  }
  function navKey(k) {
    if (tipItem) { if (k === 'atk') { var b = $('tip').querySelector('.btn.go'); if (b) b.click(); } return true; }
    var cells = Array.prototype.slice.call(document.querySelectorAll('#pbody .cell[data-act]'));
    if (!cells.length) return true;
    var i = cells.indexOf(document.querySelector('#pbody .cell.sel')); if (i < 0) i = 0;
    var cols = 6, step = { left: -1, right: 1, up: -cols, down: cols }[k];
    if (step) { cells.forEach(function (c) { c.classList.remove('sel'); }); i = Math.max(0, Math.min(cells.length - 1, i + step)); cells[i].classList.add('sel'); Sound.play('cursor'); }
    if (k === 'atk') cells[i].click();
    return true;
  }

  /* ---------- panels ---------- */
  function blocking() { return !!panel || !!dlg || !$('dead').hidden || !$('ending').hidden || !$('title').hidden; }
  function paused() { return !!panel || !!dlg || !$('dead').hidden || !$('ending').hidden; }
  function toggle(name) { if (panel === name) close(); else open(name); }
  function open(name) {
    if (Game.mode !== 'play') return;
    panel = name; closeTip(); $('panel').hidden = false; $('panel').dataset.p = name; document.body.classList.add('inpanel'); render();
  }
  function close() { panel = null; closeTip(); $('panel').hidden = true; document.body.classList.remove('inpanel'); Sound.play('cancel'); Game.save(); }
  function render() {
    var S = Game.S, D = Game.D, h = '';
    if (panel === 'inv' || panel === 'shop' || panel === 'smith') {
      h += '<div class="cols">';
      if (panel === 'inv') h += '<section class="doll"><h2>장비</h2><div class="slots">' + ['wpn', 'off', 'body', 'cloak', 'neck', 'ring'].map(function (s) { var it = S.eq[s]; return cell(it, 'eq:' + s, SLOT_NAME[s]); }).join('') + '</div>' +
        '<div class="sum"><span>초당 피해 <b>' + D.dps + '</b></span><span>방어도 <b>' + D.armor + '</b></span><span>HP <b>' + Math.round(D.maxHp) + '</b></span><span>치명타 <b>' + D.crit.toFixed(1) + '%</b></span></div></section>';
      if (panel === 'shop') {
        h += '<section class="doll"><h2>상인 브론</h2><div class="rows">' + ['hp', 'mp', 'tp'].map(function (k) { var p = POTIONS[k]; return '<button type="button" class="opt" data-act="buyp:' + k + '"' + (S.gold < p.price || S.pot[k] >= 9 ? ' disabled' : '') + '>' + ico(p.icon) + '<span>' + p.name + '<small class="d">' + p.desc + '</small></span><small>' + p.price + '냥 · ' + S.pot[k] + '/9</small></button>'; }).join('') + '</div>' +
          '<h3>오늘의 물건</h3><div class="grid">' + Game.shopStock.map(function (it, i) { return cell(it, 'stock:' + i, null, Math.round(it.value * 2.5)); }).join('') + '</div></section>';
      }
      if (panel === 'smith') {
        var list = []; Object.keys(S.eq).forEach(function (k) { if (S.eq[k] && S.eq[k].rarity === 1 || S.eq[k] && S.eq[k].rarity === 2) list.push(['eq:' + k, S.eq[k]]); });
        S.inv.forEach(function (it, i) { if (it.rarity === 1 || it.rarity === 2) list.push(['bag:' + i, it]); });
        h += '<section class="doll"><h2>대장장이 소라 · 재련</h2><p class="note">마법(파랑)·희귀(노랑) 장비의 추가 능력을 새로 뽑는다. 이름도 바뀐다.</p><div class="rows">' +
          (list.length ? list.map(function (q) { var c = reforgeCost(q[1]); return '<button type="button" class="opt" data-act="forge:' + q[0] + '"' + (S.gold < c ? ' disabled' : '') + '>' + ico(q[1].icon) + '<span style="color:' + RARITY[q[1].rarity].col + '">' + esc(q[1].name) + '<small class="d">' + affText(q[1]).join(' · ') + '</small></span><small>' + c + '냥</small></button>'; }).join('') : '<p class="note">재련할 장비가 없다.</p>') + '</div></section>';
      }
      h += '<section class="bag"><h2>가방 <small>' + S.inv.length + '/30 · 금화 <b class="gold">' + S.gold + '</b>냥</small></h2><div class="grid">';
      for (var i = 0; i < 30; i++) h += cell(S.inv[i], S.inv[i] ? 'bag:' + i : null, null, panel === 'shop' && S.inv[i] ? S.inv[i].value : null);
      h += '</div><div class="pots">' + ['hp', 'mp', 'tp'].map(function (k) { return '<span>' + ico(POTIONS[k].icon) + POTIONS[k].name + ' <b>' + S.pot[k] + '</b></span>'; }).join('') + '</div>';
      if (panel === 'inv') h += '<p class="note">칸을 눌러 장착하거나 버린다. 방향키로 고르고 Z로 결정.</p>';
      if (panel === 'shop') h += '<p class="note">가방의 물건을 누르면 판다.</p>';
      h += '</section></div>';
    } else if (panel === 'char') {
      h = '<div class="cols"><section class="doll"><h2>이안 <small>등불지기 · 레벨 ' + S.lv + '</small></h2><div class="face"></div>' +
        '<div class="xp"><i style="width:' + (100 * S.exp / EXP_FOR(S.lv)) + '%"></i></div><p class="note">경험치 ' + S.exp + ' / ' + EXP_FOR(S.lv) + '</p>' +
        '<h3>능력치 <small>' + (S.pts ? '남은 점수 <b class="gold">' + S.pts + '</b>' : '') + '</small></h3>' +
        [['str', '힘', '공격력 +1.5%'], ['vit', '활력', '최대 HP +4'], ['dex', '민첩', '공격 속도, 치명타, 방어도']].map(function (a) { return '<div class="attr"><span>' + a[1] + ' <b>' + D[a[0]] + '</b><small>' + a[2] + '</small></span><button type="button" class="opt plus" data-act="pt:' + a[0] + '"' + (S.pts ? '' : ' disabled') + '>+</button></div>'; }).join('') +
        '</section><section class="bag"><h2>능력</h2><div class="stat">' +
        [['무기 피해', Math.round(D.dmg[0] * D.mult) + '–' + Math.round(D.dmg[1] * D.mult)], ['초당 피해', D.dps], ['공격 간격', D.atkTime.toFixed(2) + '초'], ['치명타 확률', D.crit.toFixed(1) + '%'], ['방어도', D.armor], ['막기', D.block + '%'], ['최대 HP', Math.round(D.maxHp)], ['최대 MP', Math.round(D.maxMp)], ['초당 회복', D.regen.toFixed(1)], ['이동 속도', Math.round(D.ms / 4.3 * 100) + '%'], ['HP 흡수', Math.round(D.leech * 100) + '%'], ['빛 반경', Math.round(D.light * 100) + '%'], ['불 피해', D.fire], ['금화 획득', '+' + D.goldPct + '%']]
          .map(function (r) { return '<span>' + r[0] + '<b>' + r[1] + '</b></span>'; }).join('') + '</div>' +
        '<h3>기술</h3>' + SKILLS.map(function (s) { var ok = S.lv >= s.lv; return '<div class="skill' + (ok ? '' : ' off') + '">' + ico(s.icon) + '<span><b>' + s.name + '</b> <kbd>' + s.key + '</kbd> <small>' + s.mp + ' MP · ' + s.cd + '초</small><small class="d">' + (ok ? s.desc : '레벨 ' + s.lv + '에 배운다') + '</small></span></div>'; }).join('') +
        '<p class="note">처치한 몬스터 ' + S.kills + ' · 가장 깊이 내려간 층 ' + S.deepest + '</p></section></div>';
    } else if (panel === 'wp') {
      h = '<div class="list"><h2>수정 등불 길</h2><p class="note">한 번 손을 댄 층으로 곧장 이동한다.</p>' + S.wps.map(function (f, i) {
        var nm = f === 0 ? '광부 야영지' : '지하 ' + f + '층 · ' + (f <= 5 ? FLOOR_NAMES[f - 1] : '끝없는 심연');
        var here = (f === 0 && Game.L.kind === 'camp') || Game.L.floor === f;
        return '<button type="button" class="opt' + (i === S.wps.length - 1 ? ' sel' : '') + '" data-act="wp:' + f + '"' + (here ? ' disabled' : '') + '>' + nm + (here ? '<small>지금 여기</small>' : '') + '</button>';
      }).join('') + '<button type="button" class="opt" data-act="close">그대로 있기</button></div>';
    } else if (panel === 'menu') {
      h = '<div class="list"><h2>잠시 멈춤</h2>' +
        '<button type="button" class="opt sel" data-act="close">계속하기</button>' +
        '<button type="button" class="opt" data-act="savegame">기록하기<small>야영지에 오면 저절로 기록된다</small></button>' +
        '<button type="button" class="opt" data-act="sound">소리<small>' + (Sound.isOn() ? '켬' : '끔') + '</small></button>' +
        '<button type="button" class="opt" data-act="title">표지로 돌아가기</button>' +
        '<div class="keys"><h3>조작</h3><p><kbd>WASD</kbd>/<kbd>방향키</kbd> 이동 · 마우스 누르고 있기 이동</p><p><kbd>Space</kbd>/<kbd>J</kbd>/왼쪽 클릭 공격 · <kbd>Shift</kbd>/<kbd>K</kbd> 구르기</p><p><kbd>Q</kbd> 회전 베기 (오른쪽 클릭) · <kbd>E</kbd> 등불 폭발 · <kbd>R</kbd> 돌진 베기</p><p><kbd>1</kbd> 회복약 · <kbd>2</kbd> 마나약 · <kbd>T</kbd> 귀환 깃털</p><p><kbd>I</kbd> 가방 · <kbd>C</kbd> 능력치 · <kbd>Tab</kbd> 지도 · <kbd>Esc</kbd> 메뉴</p></div></div>';
    }
    $('pbody').innerHTML = h;
    var first = document.querySelector('#pbody .cell[data-act]'); if (first && (panel === 'inv' || panel === 'shop')) first.classList.add('sel');
  }
  function ico(i, big) { var f = ATLAS.icons[i], s = (big || 28) / Math.max(f[2], f[3]), b = big || 28; return '<span class="ico" style="width:' + b + 'px;height:' + b + 'px;background-size:' + (1324 * s) + 'px ' + (96 * s) + 'px;background-position:' + (-f[0] * s + (b - f[2] * s) / 2) + 'px ' + ((b - f[3] * s) / 2) + 'px"></span>'; }
  function cell(it, act, empty, price) {
    if (!it) return '<div class="cell empty">' + (empty ? '<small>' + empty + '</small>' : '') + '</div>';
    return '<button type="button" class="cell ' + RARITY[it.rarity].cls + '" data-act="' + act + '" title="' + esc(it.name) + '">' + ico(it.icon, 40) + (price ? '<small class="pr">' + price + '</small>' : '') + '</button>';
  }
  function affText(it) {
    return Object.keys(it.aff).map(function (k) { var f = AFFIXES.filter(function (q) { return q.k === k; })[0]; return f.t.replace('{v}', it.aff[k]); });
  }
  function itemHTML(it, other) {
    var b = BASES.filter(function (q) { return q.id === it.base; })[0], r = RARITY[it.rarity];
    var h = '<h3 style="color:' + r.col + '">' + esc(it.name) + '</h3><p class="kind">' + r.name + ' ' + SLOT_NAME[it.slot] + (it.rarity ? ' · ' + b.name : '') + ' · 아이템 레벨 ' + it.ilvl + '</p>';
    var rows = [];
    if (it.dmg) rows.push('피해 <b>' + it.dmg[0] + '–' + it.dmg[1] + '</b>' + (other && other.dmg ? diff((it.dmg[0] + it.dmg[1]) - (other.dmg[0] + other.dmg[1])) : ''));
    if (it.spd) rows.push('공격 속도 ' + (it.spd > 1 ? '빠름' : '느림'));
    if (it.armor) rows.push('방어도 <b>' + it.armor + '</b>' + (other ? diff(it.armor - (other.armor || 0)) : ''));
    if (it.block) rows.push('막기 확률 <b>' + it.block + '%</b>');
    if (it.mp) rows.push('최대 MP <b>+' + it.mp + '</b>'); if (it.skill) rows.push('기술 피해 <b>+' + it.skill + '%</b>');
    h += '<p class="base">' + rows.join('<br>') + '</p>';
    var at = affText(it); if (at.length) h += '<p class="aff">' + at.join('<br>') + '</p>';
    if (it.lore) h += '<p class="lore">' + esc(it.lore) + '</p>';
    return h;
  }
  function diff(v) { return v > 0 ? ' <span class="up">▲' + v + '</span>' : v < 0 ? ' <span class="dn">▼' + (-v) + '</span>' : ''; }
  function showTip(it, buttons, compare) {
    tipItem = it;
    var t = $('tip'); t.hidden = false;
    t.innerHTML = '<div class="tipin">' + itemHTML(it, compare) + (compare ? '<div class="cmp"><small>지금 착용</small>' + itemHTML(compare) + '</div>' : '') + '</div><div class="row">' + buttons.map(function (b) { return '<button type="button" class="btn' + (b[2] ? ' go' : '') + '" data-act="' + b[1] + '">' + b[0] + '</button>'; }).join('') + '<button type="button" class="btn" data-act="tipclose">닫기</button></div>';
  }
  function closeTip() { tipItem = null; $('tip').hidden = true; }
  function reforgeCost(it) { return Math.round(it.value * 1.4 + 20); }

  function act(a, el) {
    var S = Game.S, p = a.split(':');
    if (a === 'new' || a === 'cont') { Sound.play('ok'); $('title').hidden = true; document.body.classList.remove('intitle'); $('hud').hidden = false; Game.start(a === 'cont'); return; }
    if (a === 'close') { close(); return; }
    if (a === 'tipclose') { closeTip(); return; }
    if (a === 'revive') { $('dead').hidden = true; Game.revive(); return; }
    if (a === 'title') { location.reload(); return; }
    if (a === 'again') { $('ending').hidden = true; Game.mode = 'play'; Sound.music('boss'); toast('끝없는 심연으로 더 내려갈 수 있다. 계단을 찾아라.'); return; }
    if (a === 'savegame') { Game.save(); toast('기록했다'); return; }
    if (a === 'sound') { Sound.setOn(!Sound.isOn()); render(); return; }
    if (p[0] === 'wp') { var f = +p[1]; close(); if (f === 0) Game.toCamp(false); else Game.toFloor(f); return; }
    if (p[0] === 'pt') { if (S.pts > 0) { S.pts--; S[p[1]]++; Game.recalc(); Sound.play('ok'); render(); } return; }
    if (p[0] === 'buyp') { var po = POTIONS[p[1]]; if (S.gold >= po.price && S.pot[p[1]] < 9) { S.gold -= po.price; S.pot[p[1]]++; Sound.play('gold'); render(); } return; }
    if (p[0] === 'stock') { var it = Game.shopStock[+p[1]], pr = Math.round(it.value * 2.5); showTip(it, [[pr + '냥에 사기', 'buy:' + p[1], S.gold >= pr && S.inv.length < 30]], S.eq[it.slot]); return; }
    if (p[0] === 'buy') { var it2 = Game.shopStock[+p[1]], pr2 = Math.round(it2.value * 2.5); if (S.gold < pr2 || S.inv.length >= 30) { Sound.play('miss'); return; } S.gold -= pr2; S.inv.push(it2); Game.shopStock.splice(+p[1], 1); Sound.play('gold'); closeTip(); render(); return; }
    if (p[0] === 'bag') {
      var bi = S.inv[+p[1]]; if (!bi) return;
      if (panel === 'shop') showTip(bi, [[bi.value + '냥에 팔기', 'sell:' + p[1], 1]], S.eq[bi.slot]);
      else if (panel === 'smith') return;
      else showTip(bi, [['장착', 'equip:' + p[1], 1], ['버리기', 'toss:' + p[1]]], S.eq[bi.slot]);
      return;
    }
    if (p[0] === 'eq') { var ei = S.eq[p[1]]; if (!ei) return; showTip(ei, [['벗기', 'unequip:' + p[1], 1]]); return; }
    if (p[0] === 'equip') { var ni = S.inv[+p[1]], old = S.eq[ni.slot]; S.eq[ni.slot] = ni; S.inv.splice(+p[1], 1); if (old) S.inv.push(old); Sound.play('equip'); Game.recalc(); closeTip(); render(); return; }
    if (p[0] === 'unequip') { if (S.inv.length >= 30) { toast('가방이 가득 찼다'); return; } S.inv.push(S.eq[p[1]]); S.eq[p[1]] = null; Sound.play('equip'); Game.recalc(); closeTip(); render(); return; }
    if (p[0] === 'toss') { var ti = S.inv.splice(+p[1], 1)[0]; Game.dropItem(ti); closeTip(); render(); return; }
    if (p[0] === 'sell') { var si = S.inv.splice(+p[1], 1)[0]; S.gold += si.value; Sound.play('gold'); closeTip(); render(); return; }
    if (p[0] === 'forge') {
      var fi = p[1] === 'eq' ? S.eq[p[2]] : S.inv[+p[2]], c = reforgeCost(fi); if (S.gold < c) return;
      S.gold -= c; Game.rollAffixes(fi); fi.name = Game.itemName(fi); fi.value = Math.round((8 + fi.ilvl * 5) * (1 + fi.rarity * 1.6) + Object.keys(fi.aff).length * 6);
      Game.recalc(); Sound.play('forge'); render(); showTip(fi, []); return;
    }
  }

  /* ---------- dialogue ---------- */
  function say(lines, cb) {
    dlg = { lines: lines, i: -1, cb: cb, typing: null }; $('dlg').hidden = false; document.body.classList.add('talking'); advance();
  }
  function advance() {
    if (!dlg) return;
    var el = $('dtext');
    if (dlg.typing) { clearInterval(dlg.typing); dlg.typing = null; el.textContent = dlg.cur; $('dnext').hidden = false; return; }
    dlg.i++;
    if (dlg.i >= dlg.lines.length) { var cb = dlg.cb; dlg = null; $('dlg').hidden = true; document.body.classList.remove('talking'); if (cb) cb(); return; }
    var L = dlg.lines[dlg.i], sp = SPEAK[L[0]] || [L[0]];
    $('dname').textContent = sp[0]; $('dlg').classList.toggle('noface', sp[1] === undefined);
    if (sp[1] !== undefined) $('dface').style.backgroundPosition = (sp[1] % 3) * 50 + '% ' + Math.floor(sp[1] / 3) * 100 + '%';
    dlg.cur = L[1]; el.textContent = ''; $('dnext').hidden = true; var i = 0, d = dlg;
    d.typing = setInterval(function () { i++; el.textContent = d.cur.slice(0, i); if (i % 3 === 0) Sound.play('talk'); if (i >= d.cur.length) { clearInterval(d.typing); d.typing = null; $('dnext').hidden = false; } }, 24);
  }

  /* ---------- small notices ---------- */
  var toastQ = [], toastT = 0;
  function toast(html) { toastQ.push(html); if (toastQ.length > 4) toastQ.shift(); drawToasts(); toastT = 3; }
  function drawToasts() { $('toasts').innerHTML = toastQ.map(function (t) { return '<div class="toast">' + t + '</div>'; }).join(''); }
  function banner(t, sub) { var b = $('banner'); b.innerHTML = '<b>' + t + '</b><small>' + sub + '</small>'; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
  function place(n, s) { var p = $('place'); $('place-name').textContent = n; $('place-sub').textContent = s; p.classList.add('on'); clearTimeout(place.t); place.t = setTimeout(function () { p.classList.remove('on'); }, 2400); $('area').innerHTML = '<b>' + n + '</b><small>' + s + '</small>'; }
  function fade(on) { $('fade').classList.toggle('on', on); }
  function hurtFlash() { var v = $('hurtv'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  function boss(m) { $('bossbar').hidden = !m; if (m) $('bossbar').querySelector('b').textContent = m.name; }
  function dead(lost) { $('dead').hidden = false; $('dead-sub').textContent = '야영지로 실려 왔다. 금화 ' + lost + '냥을 잃었다.'; Game.mode = 'dead'; }
  function ending() {
    var S = Game.S; Game.mode = 'ending'; Sound.music('title');
    $('end-list').innerHTML = [['레벨', S.lv], ['처치한 몬스터', S.kills], ['구한 광부', ((S.flags.miner1 ? 1 : 0) + (S.flags.miner2 ? 1 : 0)) + ' / 2'], ['모은 금화', S.gold + '냥'], ['플레이 시간', Math.floor(S.played / 60) + '분']].map(function (r) { return '<li>' + r[0] + ' <b>' + r[1] + '</b></li>'; }).join('');
    $('ending').hidden = false;
  }

  /* ---------- floating text & labels ---------- */
  function float(x, h, y, text, cls) {
    var el = document.createElement('div'); el.className = 'fl ' + cls; el.textContent = text; $('floats').appendChild(el);
    floats.push({ el: el, x: x + (Math.random() - .5) * 0.3, h: h, y: y, t: 0, d: cls === 'crit' ? 1.0 : 0.8 });
    if (floats.length > 40) { var o = floats.shift(); o.el.remove(); }
  }
  function label(text, col, npc) { var el = document.createElement('div'); el.className = 'lbl' + (npc ? ' npc' : ''); el.style.display = 'none'; el.style.color = col; el.textContent = text; $('labels').appendChild(el); var o = { el: el }; labels.push(o); return o; }
  function removeLabel(o) { if (!o) return; o.el.remove(); var i = labels.indexOf(o); if (i >= 0) labels.splice(i, 1); }
  function clearLabels() { labels.forEach(function (o) { o.el.remove(); }); labels = []; floats.forEach(function (f) { f.el.remove(); }); floats = []; }

  /* ---------- minimap ---------- */
  function resetMap(L) { explored = {}; mapLevel = L; }
  var mapLevel = null;
  function toggleMap() { mapBig = !mapBig; $('mm').classList.toggle('big', mapBig); Sound.play('cursor'); }
  function drawMap() {
    var L = Game.L, h = Game.hero, cv = $('mm'); if (!L || !h) return;
    var hx = Math.round(h.x), hy = Math.round(h.y), R = 7;
    for (var dy = -R; dy <= R; dy++) for (var dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) explored[(hx + dx) + ',' + (hy + dy)] = 1;
    var big = mapBig, Wd = big ? Math.min(window.innerWidth * 0.8, 560) : 150, s = big ? Math.floor(Wd / Math.max(L.g[0].length, L.g.length)) : 4;
    var w = big ? L.g[0].length * s : Wd, hh = big ? L.g.length * s : Wd;
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    var x = cv.getContext('2d'); x.clearRect(0, 0, w, hh);
    var ox = big ? 0 : w / 2 - h.x * s, oy = big ? 0 : hh / 2 - h.y * s;
    for (var y = 0; y < L.g.length; y++) for (var xx = 0; xx < L.g[0].length; xx++) {
      if (!explored[xx + ',' + y]) continue; var t = L.g[y][xx]; if (t === 'R' || t === '#') continue;
      x.fillStyle = L.kind === 'camp' ? 'rgba(160,180,140,.55)' : 'rgba(150,170,200,.5)'; x.fillRect(ox + xx * s - s / 2, oy + y * s - s / 2, s, s);
    }
    function dot(px, py, c, r) { x.fillStyle = c; x.beginPath(); x.arc(ox + px * s, oy + py * s, r, 0, 7); x.fill(); }
    if (L.stairs && explored[Math.round(L.stairs[0]) + ',' + Math.round(L.stairs[1])]) dot(L.stairs[0], L.stairs[1], '#9fd8ff', big ? 6 : 4);
    if (L.waypoint) dot(L.waypoint[0], L.waypoint[1], '#7cf0ff', big ? 5 : 3);
    if (L.entrance) dot(L.entrance[0], L.entrance[1], '#9fd8ff', big ? 6 : 4);
    if (Game.portal) dot(Game.portal.x, Game.portal.y, '#6fb8ff', big ? 6 : 4);
    Game.drops.forEach(function (d) { if (d.kind === 'item' && d.v.rarity > 0) dot(d.x, d.y, RARITY[d.v.rarity].col, 2.5); });
    Game.npcs.forEach(function (n) { dot(n.x, n.y, '#f2c46d', 3); });
    Game.mobs.forEach(function (m) { if (!m.dead && explored[Math.round(m.x) + ',' + Math.round(m.y)] && Math.hypot(m.x - h.x, m.y - h.y) < 11) dot(m.x, m.y, m.boss || m.champ ? '#ff9a3a' : '#ff5050', m.boss ? 5 : 2.2); });
    dot(h.x, h.y, '#ffffff', big ? 4.5 : 3.2);
  }

  /* ---------- per frame ---------- */
  var mapT = 0;
  function frame(dt) {
    var S = Game.S, D = Game.D, h = Game.hero; if (!h) return;
    $('orb-hp').style.setProperty('--f', (h.hp / D.maxHp * 100) + '%'); $('orb-hp').querySelector('b').textContent = Math.ceil(h.hp);
    $('orb-mp').style.setProperty('--f', (h.mp / D.maxMp * 100) + '%'); $('orb-mp').querySelector('b').textContent = Math.floor(h.mp);
    $('xpbar').style.width = (100 * S.exp / EXP_FOR(S.lv)) + '%'; $('lv').textContent = S.lv;
    $('gold').textContent = S.gold;
    ['hp', 'mp', 'tp'].forEach(function (k) { $('pc-' + k).textContent = S.pot[k]; });
    SKILLS.forEach(function (sk, i) {
      var b = $('sk' + i), cd = h.cd['s' + i] / sk.cd;
      b.style.setProperty('--cd', (cd * 360) + 'deg'); b.classList.toggle('locked', S.lv < sk.lv); b.classList.toggle('nomp', h.mp < sk.mp);
    });
    $('sk-dodge').style.setProperty('--cd', (h.cd.dodge / 0.75 * 360) + 'deg');
    $('ptbadge').hidden = !S.pts; $('ptbadge').textContent = S.pts;
    // boss and target bars
    var b = Game.boss; if (b && b.awake && !b.dead) { $('bossbar').hidden = false; $('bossbar').querySelector('i').style.width = (b.hp / b.maxHp * 100) + '%'; }
    var t = Game.target, tb = $('tbar');
    if (t && !t.boss) { tb.hidden = false; tb.querySelector('b').textContent = t.name; tb.querySelector('b').style.color = t.champ ? '#7fb0ff' : ''; tb.querySelector('i').style.width = Math.max(0, t.hp / t.maxHp * 100) + '%'; } else tb.hidden = true;
    // floating numbers
    for (var i = floats.length - 1; i >= 0; i--) {
      var f = floats[i]; f.t += dt; var p = World.project(f.x, f.h + f.t * 1.1, f.y);
      f.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-50%) scale(' + (f.t < 0.1 ? 1 + (0.1 - f.t) * 6 : 1) + ')'; f.el.style.opacity = Math.min(1, (f.d - f.t) * 4);
      if (f.t > f.d) { f.el.remove(); floats.splice(i, 1); }
    }
    // labels on loot and people
    Game.drops.forEach(function (d) { if (!d.label) return; var p = World.project(d.x, 0.75, d.y), near = Math.hypot(d.x - h.x, d.y - h.y) < 7; d.label.el.style.display = p.on && near ? '' : 'none'; d.label.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-100%)'; });
    Game.npcs.forEach(function (n) { var p = World.project(n.x, n.ko ? 0.9 : 1.6, n.y), near = Math.hypot(n.x - h.x, n.y - h.y); n.label.el.style.display = p.on && near < 9 ? '' : 'none'; n.label.el.classList.toggle('talk', near < 1.6); n.label.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-100%)'; });
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) { toastQ.shift(); drawToasts(); if (toastQ.length) toastT = 2; } }
    mapT -= dt; if (mapT <= 0) { mapT = 0.1; drawMap(); }
  }

  return { init: init, loading: loading, title: title, key: key, toggle: toggle, open: open, close: close, blocking: blocking, paused: paused, say: say, toast: toast, banner: banner, place: place, fade: fade,
    hurtFlash: hurtFlash, boss: boss, dead: dead, ending: ending, float: float, label: label, removeLabel: removeLabel, clearLabels: clearLabels, resetMap: resetMap, toggleMap: toggleMap, frame: frame };
})();
