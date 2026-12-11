// Game flow: title, input, dialogue, quests, menus, shop, saving, ending, main loop.
'use strict';
var Game = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var G = { party: [], inv: {}, gold: 0, flags: {}, stats: { wins: 0, steps: 0, start: 0, played: 0 }, mode: 'title' };
  var held = {}, pressed = [], encSteps = 20, lastT = 0, SAVE_KEY = 'lantern-expedition-save-v1';
  var SPEAK = {
    ian: ['이안', FACES.ian], sena: ['세나', FACES.sena], rumi: ['루미', FACES.rumi], elder: ['마루 할머니', FACES.elder], shopkeep: ['대장장이 브론', FACES.shopkeep], boss: ['심지삼킴이', FACES.boss],
    innkeep: ['여관 주인 하나'], boy: ['꼬마 토비'], maker: ['등불장이 소라'], guard: ['파수꾼 덕배'], fisher: ['낚시꾼 할아버지'], girl: ['꼬마 미미'], sys: ['']
  };

  /* ---------- party model ---------- */
  function newMember(id) {
    var b = PARTY_BASE[id], m = { id: id, name: b.name, job: b.job, lv: 1, exp: 0, eq: JSON.parse(JSON.stringify(b.eq)), skills: [] };
    LEARN[id].forEach(function (l) { if (l[0] <= 1) m.skills.push(l[1]); });
    m.hp = stat(m, 'hp'); m.mp = stat(m, 'mp'); return m;
  }
  function stat(m, k) {
    var b = PARTY_BASE[m.id], v = b[k] + (b.gr[k] || 0) * (m.lv - 1);
    ['wpn', 'arm', 'acc'].forEach(function (s) { var it = m.eq[s] && ITEMS[m.eq[s]]; if (it && it[k]) v += it[k]; });
    return v;
  }
  function gainExp(m, e) {
    var out = []; m.exp += e;
    while (m.lv < EXP_NEXT.length && m.exp >= EXP_NEXT[m.lv]) {
      var hp0 = stat(m, 'hp'), mp0 = stat(m, 'mp'); m.lv++;
      m.hp += stat(m, 'hp') - hp0; m.mp += stat(m, 'mp') - mp0;
      out.push(m.name + ' 레벨 ' + m.lv + '!');
      LEARN[m.id].forEach(function (l) { if (l[0] === m.lv && m.skills.indexOf(l[1]) < 0) { m.skills.push(l[1]); out.push(m.name + '(은)는 「' + SKILLS[l[1]].name + '」을 익혔다'); } });
    }
    return out;
  }
  function healAll() { G.party.forEach(function (m) { m.hp = stat(m, 'hp'); m.mp = stat(m, 'mp'); }); }
  function flag(k) { return G.flags[k]; }

  /* ---------- input ---------- */
  var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyZ: 'ok', Enter: 'ok', Space: 'ok', KeyX: 'cancel', Escape: 'cancel', Backspace: 'cancel', KeyM: 'menu' };
  window.addEventListener('keydown', function (e) {
    var k = KEYMAP[e.code]; if (!k) return; e.preventDefault(); Sound.resume();
    if (!e.repeat || ['up', 'down', 'left', 'right'].indexOf(k) >= 0) { if (!held[k]) press(k); }
    held[k] = true;
  });
  window.addEventListener('keyup', function (e) { var k = KEYMAP[e.code]; if (k) held[k] = false; });
  window.addEventListener('blur', function () { held = {}; });
  function bindPad() {
    Array.prototype.forEach.call(document.querySelectorAll('#pad [data-k]'), function (b) {
      var k = b.dataset.k;
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); Sound.resume(); held[k] = true; press(k); try { b.setPointerCapture(e.pointerId); } catch (er) {} });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { b.addEventListener(ev, function () { held[k] = false; }); });
    });
    if ('ontouchstart' in window || (window.matchMedia && matchMedia('(pointer:coarse)').matches)) document.body.classList.add('touch');
  }
  function heldDir() { var o = ['up', 'down', 'left', 'right']; for (var i = 0; i < 4; i++) if (held[o[i]]) return o[i]; return null; }
  var waiter = null;
  function press(k) {
    if (waiter) { var w = waiter; if (w(k) !== false) return; }
    if (G.mode === 'battle') { Battle.key(k); return; }
    if (G.mode === 'menu') { menuKey(k); return; }
    if (G.mode === 'title') { titleKey(k); return; }
    if (G.mode === 'field') {
      if (k === 'ok') interact();
      if (k === 'cancel' || k === 'menu') openMenu();
    }
  }

  /* ---------- dialogue ---------- */
  var typing = null;
  function say(who, text) {
    return new Promise(function (res) {
      var sp = SPEAK[who] || [who], d = $('dlg'), prev = G.mode;
      G.mode = 'dialog'; document.body.classList.add('talking'); Field.busy = true;
      d.hidden = false; d.classList.toggle('noface', sp[1] === undefined);
      if (sp[1] !== undefined) $('dface').style.backgroundPosition = (sp[1] % 3) * 50 + '% ' + Math.floor(sp[1] / 3) * 100 + '%';
      $('dname').textContent = sp[0]; $('dname').hidden = !sp[0];
      var i = 0, el = $('dtext'); el.textContent = ''; $('dnext').hidden = true;
      clearInterval(typing);
      typing = setInterval(function () { i++; el.textContent = text.slice(0, i); if (i % 3 === 0) Sound.play('talk'); if (i >= text.length) { clearInterval(typing); typing = null; $('dnext').hidden = false; } }, 26);
      function adv() {
        if (typing) { clearInterval(typing); typing = null; el.textContent = text; $('dnext').hidden = false; return; }
        waiter = null; d.onclick = null; res();
      }
      waiter = function (k) { if (k === 'ok' || k === 'cancel') adv(); return true; };
      d.onclick = adv;
    });
  }
  function endTalk() { $('dlg').hidden = true; $('choices').hidden = true; document.body.classList.remove('talking'); G.mode = 'field'; Field.busy = false; waiter = null; }
  function choose(opts) {
    return new Promise(function (res) {
      var c = $('choices'), sel = 0;
      function draw() { c.innerHTML = opts.map(function (o, i) { return '<button type="button" class="opt' + (i === sel ? ' sel' : '') + '" data-i="' + i + '">' + o + '</button>'; }).join(''); Array.prototype.forEach.call(c.children, function (b) { b.onclick = function () { done(+b.dataset.i); }; }); }
      function done(i) { Sound.play('ok'); c.hidden = true; waiter = null; res(i); }
      c.hidden = false; draw();
      waiter = function (k) { if (k === 'up') { sel = (sel + opts.length - 1) % opts.length; draw(); Sound.play('cursor'); } if (k === 'down') { sel = (sel + 1) % opts.length; draw(); Sound.play('cursor'); } if (k === 'ok') done(sel); if (k === 'cancel') done(opts.length - 1); return true; };
    });
  }
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 1800); }
  function give(k, n) { G.inv[k] = (G.inv[k] || 0) + (n || 1); }

  /* ---------- quests ---------- */
  function questText() {
    var s = G.flags.stage || 0;
    if (s === 0) return ['큰 등불', '촌장 마루 할머니를 찾아가자'];
    if (s === 1) return ['황금 심지', '남쪽 들판 북동쪽 수정 갱도로 가자'];
    if (s === 2) return ['황금 심지', '마을로 돌아가 할머니께 심지를 드리자'];
    return ['끝', '큰 등불이 다시 켜졌다'];
  }
  function updateHud() { var q = questText(); $('quest').innerHTML = '<b>' + q[0] + '</b><small>' + q[1] + '</small>'; $('hud-gold').textContent = G.gold; }

  /* ---------- NPC & object scripts ---------- */
  var TALK = {
    elder: async function () {
      var s = G.flags.stage || 0;
      if (s === 0) {
        await say('elder', '왔구나, 얘들아. 저 탑을 보렴. 큰 등불이 꺼진 지 벌써 사흘이야.');
        await say('elder', '사흘 전 밤, 그을음 같은 짐승이 탑을 기어올라 황금 심지를 통째로 삼키고는 수정 갱도로 달아났단다.');
        await say('sena', '심지를 삼켜요? 불을 먹는 괴물이라도 되나…');
        await say('elder', '심지가 없으면 등불은 다시 켜지지 않아. 겨울이 오기 전에 되찾아야 해. 너희가 가 줄 수 있겠니?');
        var c = await choose(['맡겨 주세요', '…조금 무섭지만 가 볼게요']);
        await say('ian', c === 0 ? '맡겨 주세요. 등불지기 집안 이름을 걸고요.' : '무섭지만… 마을이 계속 어두운 건 더 싫어요.');
        await say('elder', '고맙다. 이걸 가져가렴. 회복약 세 병과 여비란다. 갱도는 남쪽 들판을 지나 북동쪽에 있어.');
        give('potion', 3); G.gold += 100; G.flags.stage = 1; Sound.play('coin'); toast('회복약 3개와 100냥을 받았다'); updateHud();
        await say('rumi', '들판엔 밤이면 몬스터가 나와. 상점에서 채비부터 하자.');
      } else if (s === 1) {
        await say('elder', '갱도 안은 춥고 어둡단다. 대장장이 브론에게 들러 채비를 단단히 하렴.');
      } else if (s === 2) {
        await say('elder', '오오… 그 빛은! 황금 심지로구나!');
        await say('ian', '심지삼킴이를 물리치고 되찾아 왔어요.');
        await say('elder', '자, 다 함께 탑으로 가자꾸나. 오늘 밤엔 등불골이 다시 밝아질 거야.');
        endTalk(); return finale();
      } else await say('elder', '고맙다, 얘들아. 다들 너희 이야기뿐이란다.');
    },
    shopkeep: async function () { await say('shopkeep', '어서 와! 갱도에 간다고? 맨손으로 가면 큰일 나지. 골라 봐!'); endTalk(); openMenu('shop'); },
    innkeep: async function () {
      await say('innkeep', '어서 와요. 하룻밤 10냥이에요. 쉬었다 갈래요? 쉬면 여행 기록도 남겨 줄게요.');
      var c = await choose(['쉬어 간다 (10냥)', '괜찮아요']);
      if (c === 0) { if (G.gold < 10) { await say('innkeep', '어머, 돈이 모자라네요. 다음에 와요.'); } else { G.gold -= 10; healAll(); save(); Sound.play('heal'); updateHud(); await say('innkeep', '푹 쉬었죠? 기록도 남겨 뒀어요.'); } }
    },
    boy: async function () {
      var s = G.flags.side || 0;
      if (s === 0) {
        await say('boy', '흑… 할아버지가 만들어 준 등불 부적을 잃어버렸어. 들판 서쪽 끝에서 놀다가…');
        var c = await choose(['찾아 줄게', '지금은 바빠']);
        if (c === 0) { G.flags.side = 1; await say('boy', '정말? 서쪽 길 끝 어딘가 상자에 넣어 뒀던 것 같아!'); } else await say('boy', '…응.');
      } else if (s === 1 && !G.inv.charm) await say('boy', '들판 서쪽 길 끝이야! 꼭 부탁해!');
      else if (s <= 2 && G.inv.charm) {
        await say('boy', '내 부적! 고마워, 형! 이거 받아. 아빠가 쓰던 반지야.');
        G.inv.charm = 0; give('ring'); G.flags.side = 3; Sound.play('chest'); toast('호박석 반지를 받았다');
        await say('rumi', '속도가 빨라지는 반지네. 장비 메뉴에서 끼워 보자.');
      } else await say('boy', '부적을 걸었더니 밤길도 안 무서워!');
    },
    maker: async function () {
      if ((G.flags.stage || 0) < 2) {
        await say('maker', '그 짐승은 불을 먹고 자란대. 불꽃 마법은 거의 안 통할 거야.');
        await say('sena', '그럼… 서리 마법이다!');
        await say('maker', '그리고 갱도 안 해골들은 빛을 싫어해. 이안의 등불 베기가 잘 들을걸.');
      } else await say('maker', '심지를 되찾았구나! 탑에 불 붙일 준비는 다 해 뒀어!');
    },
    guard: async function () {
      if ((G.flags.stage || 0) < 1) await say('guard', '밤에는 들판에 몬스터가 나와. 촌장님 허락 없인 못 보내 줘.');
      else await say('guard', '조심해서 다녀와라. 들판 모닥불에서 쉬어 가는 것도 잊지 말고.');
    },
    fisher: async function () {
      if (!G.flags.fisherGift) { await say('fisher', '허허, 오늘은 물고기도 어두워서 안 무는구먼. 이거나 가져가거라.'); give('herb', 2); G.flags.fisherGift = 1; toast('해독초 2개를 받았다'); }
      else await say('fisher', '버섯 꼬마의 포자는 독이 있어. 해독초를 챙기거라.');
    },
    girl: async function () {
      await say('girl', '언니 오빠들 싸울 때 화면 오른쪽 위를 눌러 봐. 「대기」면 고르는 동안 시간이 멈춰!');
    },
    boss: async function () { return bossEvent(); }
  };
  async function interact() {
    var f = Field.facing(), th = Field.thingAt(f[0], f[1]); if (!th) return;
    Sound.play('ok');
    if (th.npc) { Field.faceNpc(th.npc); await TALK[th.npc.id](); if (G.mode === 'dialog') endTalk(); return; }
    var o = th.obj;
    if (o.type === 'chest') {
      var key = 'chest_' + Field.mapId + '_' + o.i; if (G.flags[key]) return;
      G.flags[key] = 1; Field.openChest(o); give(o.item); Sound.play('chest');
      if (o.item === 'charm' && !G.flags.side) G.flags.side = 2;
      await say('sys', ITEMS[o.item].name + '을(를) 손에 넣었다!' + (o.item === 'charm' ? '\n(마을의 꼬마 토비가 찾던 물건 같다)' : ''));
    } else if (o.type === 'chestOpen') { await say('sys', '빈 상자다.'); }
    else if (o.type === 'save') { healAll(); save(); Sound.play('heal'); await say('sys', '수정이 부드럽게 빛난다. HP와 MP가 모두 회복되었다.\n여행을 기록했다.'); }
    else if (o.type === 'fire') { healAll(); Sound.play('heal'); await say('sys', '모닥불이 따뜻하다. 잠시 쉬었다. HP와 MP가 모두 회복되었다.'); }
    else if (o.type === 'sign') { await say('sys', Field.mapId === 'village' ? '「등불골 — 남쪽: 반딧불 들판」' : '「↑ 등불골　↗ 수정 갱도」\n나무판 아래에 누가 새겨 두었다. "갱도의 짐승은 얼음을 싫어한다"'); }
    else if (o.type === 'tower') { await say('sys', (G.flags.stage || 0) < 3 ? '큰 등불탑. 꼭대기의 종이 등불이 차갑게 식어 있다.' : '큰 등불이 따뜻하게 타오른다.'); }
    else if (o.type === 'well') { await say('sys', '오래된 우물. 물 위에 꺼진 탑이 비친다.'); }
    else if (o.type === 'cave') { }
    else return;
    endTalk();
  }

  /* ---------- steps, exits, encounters ---------- */
  function onStep(x, y) {
    G.stats.steps++;
    var m = Field.map, ex = m.exits.filter(function (e) { return e.x === x && e.y === y; })[0];
    if (ex) {
      if (ex.need === 'stage1' && (G.flags.stage || 0) < 1) {
        (async function () { await TALK.guard(); endTalk(); Field.setPlayer(x, y - 1, 'up'); })(); return;
      }
      return travel(ex.to, ex.tx, ex.ty, ex.dir);
    }
    if (Field.mapId === 'cave' && !G.flags.bossDown && y <= 4 && x >= 8 && x <= 12 && !G.flags.bossSeen) return bossEvent();
    if (m.encounter && !G.flags.noEnc) {
      encSteps--;
      if (encSteps <= 0) { var e = m.encounter; encSteps = e.rate[0] + Math.floor(Math.random() * (e.rate[1] - e.rate[0])); var grp = e.groups[Math.floor(Math.random() * e.groups.length)]; fight(grp, { bg: Field.mapId === 'cave' ? 'bg_cave' : 'bg_field' }); }
    }
  }
  function fade(on) { $('fade').classList.toggle('on', on); return new Promise(function (r) { setTimeout(r, 380); }); }
  async function travel(to, x, y, dir) {
    G.mode = 'cutscene'; Field.busy = true; Sound.play('door');
    await fade(true); Field.load(to, x, y, dir); G.map = to; encSteps = 10 + Math.floor(Math.random() * 10);
    Sound.music(MAPS[to].music); await fade(false); showPlace(); G.mode = 'field'; Field.busy = false;
  }
  function showPlace() { var m = MAPS[Field.mapId]; $('place-name').textContent = m.name; $('place-sub').textContent = m.sub; var p = $('place'); p.classList.add('on'); clearTimeout(showPlace.t); showPlace.t = setTimeout(function () { p.classList.remove('on'); }, 2200); }
  async function fight(keys, o) {
    G.mode = 'battle'; Field.busy = true; held = {};
    Sound.play('enc'); Field.shake(0.5); await fade(true);
    var p = Battle.start(keys, o); await fade(false);
    var r = await p;
    if (r === 'lose') { await fade(true); if (!load()) newGame(true); await fade(false); return 'lose'; }
    Sound.music(MAPS[Field.mapId].music); G.mode = 'field'; Field.busy = false; updateHud();
    return r;
  }
  async function bossEvent() {
    G.flags.bossSeen = 1; Field.busy = true;
    Sound.play('roar'); Field.shake(0.8);
    await say('boss', '…크르르르. 불빛… 냄새… 더… 삼킬 테다…');
    await say('rumi', '입에 물고 있는 저 빛… 황금 심지야!');
    await say('sena', '불을 먹는다면, 얼려 버리면 되잖아!');
    await say('ian', '등불골의 빛, 돌려받겠어!');
    endTalk();
    var r = await fight(['boss'], { bg: 'bg_boss', noFlee: true, intro: '심지삼킴이가 길을 막아섰다!' });
    if (r !== 'win') { G.flags.bossSeen = 0; return; }
    G.flags.bossDown = 1; Field.removeNpc('boss'); give('wick'); G.flags.stage = 2; updateHud(); Sound.play('chest');
    await say('sys', '심지삼킴이는 재가 되어 흩어졌다.\n황금 심지를 손에 넣었다!');
    await say('rumi', '따뜻해… 어서 마을로 돌아가자.');
    endTalk(); save();
  }
  async function finale() {
    G.mode = 'cutscene'; Field.busy = true; G.inv.wick = 0; G.flags.stage = 3; updateHud();
    await fade(true); Field.setPlayer(11, 9, 'up'); await fade(false);
    await new Promise(function (r) { setTimeout(r, 600); });
    Field.lightTower(); Field.setTowerLit(true); Sound.play('heal'); Sound.music('victory');
    await new Promise(function (r) { setTimeout(r, 2600); });
    await say('elder', '보거라, 등불이 다시 타오른다! 등불골의 밤이 돌아왔어!');
    await say('sena', '해냈다…! 우리가 해냈어!');
    endTalk(); G.mode = 'cutscene';
    await new Promise(function (r) { setTimeout(r, 800); });
    ending();
  }
  function ending() {
    G.mode = 'ending'; Sound.music('title');
    var secs = Math.round((Date.now() - G.stats.start) / 1000 + G.stats.played), mins = Math.floor(secs / 60);
    $('end-sub').textContent = '이안, 세나, 루미는 등불골의 영웅이 되었다.';
    $('end-list').innerHTML = [['플레이 시간', mins + '분 ' + (secs % 60) + '초'], ['평균 레벨', (G.party.reduce(function (s, m) { return s + m.lv; }, 0) / 3).toFixed(1)], ['전투 승리', G.stats.wins + '회'], ['걸음 수', G.stats.steps], ['모은 냥', G.gold], ['토비의 부적', G.flags.side === 3 ? '찾아 줌' : '못 찾음']]
      .map(function (r) { return '<li>' + r[0] + ' <b>' + r[1] + '</b></li>'; }).join('');
    $('ending').hidden = false;
    var t0 = Date.now();
    waiter = function (k) { if (k === 'ok' && Date.now() - t0 > 2500) $('end-again').click(); return true; };
  }

  /* ---------- menu ---------- */
  var M = { tab: 'party', focus: 'nav', sel: 0, sub: null };
  var TABS = [['party', '파티'], ['equip', '장비'], ['items', '아이템'], ['skills', '기술'], ['quests', '퀘스트'], ['config', '설정'], ['save', '기록']];
  function openMenu(tab) {
    if (G.mode !== 'field') return;
    G.mode = 'menu'; Field.busy = true; document.body.classList.add('inmenu'); $('menu').hidden = false;
    M.tab = tab || 'party'; M.focus = tab === 'shop' ? 'body' : 'nav'; M.sel = 0; M.sub = null; Sound.play('ok'); drawMenu();
  }
  function closeMenu() { $('menu').hidden = true; document.body.classList.remove('inmenu'); G.mode = 'field'; Field.busy = false; updateHud(); Sound.play('cancel'); }
  function faceStyle(id) { var f = FACES[id]; return 'background-position:' + (f % 3) * 50 + '% ' + Math.floor(f / 3) * 100 + '%'; }
  function bars(m) {
    var hp = stat(m, 'hp'), mp = stat(m, 'mp'), nx = EXP_NEXT[m.lv] || m.exp, pv = EXP_NEXT[m.lv - 1] || 0;
    return '<div class="bars"><span>HP</span><span class="bar"><i style="width:' + (100 * m.hp / hp) + '%"></i></span><span>' + m.hp + '/' + hp + '</span>' +
      '<span>MP</span><span class="bar mp"><i style="width:' + (100 * m.mp / mp) + '%"></i></span><span>' + m.mp + '/' + mp + '</span>' +
      '<span>EXP</span><span class="bar xp"><i style="width:' + Math.min(100, 100 * (m.exp - pv) / Math.max(1, nx - pv)) + '%"></i></span><span>' + (m.lv >= EXP_NEXT.length ? '최대' : (nx - m.exp) + ' 남음') + '</span></div>';
  }
  function opt(label, sm, data, icon, off) { return '<button type="button" class="opt" data-v="' + data + '"' + (off ? ' disabled' : '') + '>' + (icon !== undefined ? iconSpan(icon) : '') + '<span>' + label + '</span>' + (sm !== undefined ? '<small>' + sm + '</small>' : '') + '</button>'; }
  function iconSpan(i) { var f = ATLAS.icons[i], s = 28 / Math.max(f[2], f[3]); return '<span class="ico" style="background-size:' + (1324 * s) + 'px ' + (96 * s) + 'px;background-position:' + (-f[0] * s + (28 - f[2] * s) / 2) + 'px ' + ((28 - f[3] * s) / 2) + 'px"></span>'; }
  function drawMenu() {
    var nav = $('mnav'), body = $('mbody');
    if (M.tab === 'shop') nav.innerHTML = '<button type="button" class="opt" data-v="tab:shop">상점</button><div class="gold">가진 돈 <b>' + G.gold + '</b>냥</div>';
    else nav.innerHTML = TABS.map(function (t) { return '<button type="button" class="opt" data-v="tab:' + t[0] + '">' + t[1] + '</button>'; }).join('') + '<div class="gold">가진 돈 <b>' + G.gold + '</b>냥</div>';
    var h = '';
    if (M.tab === 'party') {
      h = '<h2>파티</h2>' + G.party.map(function (m) {
        return '<div class="pc"><span class="face" style="' + faceStyle(m.id) + '"></span><h3>' + m.name + '<small>' + m.job + ' · 레벨 ' + m.lv + '</small></h3>' + bars(m) +
          '<div class="stats">' + [['공격', 'atk'], ['방어', 'def'], ['마력', 'mag'], ['마법 방어', 'mdef'], ['속도', 'spd']].map(function (s) { return '<span>' + s[0] + ' <b>' + stat(m, s[1]) + '</b></span>'; }).join('') + '</div></div>';
      }).join('');
    } else if (M.tab === 'equip') {
      if (!M.sub) {
        h = '<h2>장비</h2><p class="note">바꿀 칸을 고르세요.</p>' + G.party.map(function (m, i) {
          return '<div class="pc"><span class="face" style="' + faceStyle(m.id) + '"></span><h3>' + m.name + '<small>공격 ' + stat(m, 'atk') + ' · 방어 ' + stat(m, 'def') + ' · 마력 ' + stat(m, 'mag') + ' · 속도 ' + stat(m, 'spd') + '</small></h3><div class="eq">' +
            [['wpn', '무기'], ['arm', '옷'], ['acc', '장신구']].map(function (s) { var it = m.eq[s[0]] && ITEMS[m.eq[s[0]]]; return opt(s[1] + ': ' + (it ? it.name : '없음'), undefined, 'slot:' + i + ':' + s[0], it ? it.icon : undefined); }).join('') + '</div></div>';
        }).join('');
      } else {
        var m = G.party[M.sub.i], slot = M.sub.slot, cands = Object.keys(G.inv).filter(function (k) { var it = ITEMS[k]; return G.inv[k] > 0 && it.slot === slot && (!it.who || it.who === m.id); });
        h = '<h2>' + m.name + ' · ' + { wpn: '무기', arm: '옷', acc: '장신구' }[slot] + '</h2>' +
          cands.map(function (k) { var it = ITEMS[k]; return opt(it.name, (it.desc || '') + ' ×' + G.inv[k], 'eq:' + k, it.icon); }).join('') +
          (m.eq[slot] ? opt('벗기', undefined, 'eq:') : '') + (cands.length ? '' : '<p class="note">바꿀 수 있는 장비가 없다.</p>') + opt('돌아가기', undefined, 'back');
      }
    } else if (M.tab === 'items') {
      if (!M.sub) {
        var ks = Object.keys(G.inv).filter(function (k) { return G.inv[k] > 0 && !ITEMS[k].slot; });
        h = '<h2>아이템</h2>' + (ks.length ? ks.map(function (k) { var it = ITEMS[k]; return opt(it.name, (it.desc || '') + ' ×' + G.inv[k], 'use:' + k, it.icon, it.key); }).join('') : '<p class="note">아이템이 없다.</p>');
      } else {
        h = '<h2>' + ITEMS[M.sub.k].name + ' · 누구에게?</h2>' + G.party.map(function (m, i) { return opt(m.name, 'HP ' + m.hp + '/' + stat(m, 'hp') + ' · MP ' + m.mp, 'who:' + i); }).join('') + opt('돌아가기', undefined, 'back');
      }
    } else if (M.tab === 'skills') {
      if (!M.sub) {
        h = '<h2>기술</h2><p class="note">회복 기술은 여기서도 쓸 수 있다.</p>' + G.party.map(function (m, i) {
          return '<h3 style="font-family:var(--disp);margin:.6em 0 .2em">' + m.name + ' <small style="color:var(--dim)">MP ' + m.mp + '</small></h3>' + m.skills.map(function (k) { var s = SKILLS[k], usable = (s.kind === 'heal' || s.kind === 'cure' || s.kind === 'revive') && m.mp >= s.mp; return opt(s.name, s.mp + ' MP · ' + s.desc, 'sk:' + i + ':' + k, s.icon, !usable); }).join('');
        }).join('');
      } else h = '<h2>' + SKILLS[M.sub.k].name + ' · 누구에게?</h2>' + G.party.map(function (m, i) { return opt(m.name, 'HP ' + m.hp + '/' + stat(m, 'hp'), 'who:' + i); }).join('') + opt('돌아가기', undefined, 'back');
    } else if (M.tab === 'quests') {
      var s = G.flags.stage || 0, sd = G.flags.side || 0;
      h = '<h2>퀘스트</h2><div class="ql' + (s >= 3 ? ' done' : '') + '"><b>큰 등불</b><p class="note">' + questText()[1] + '</p></div>' +
        (sd ? '<div class="ql' + (sd === 3 ? ' done' : '') + '"><b>토비의 등불 부적</b><p class="note">' + (sd === 3 ? '부적을 돌려주었다' : G.inv.charm ? '부적을 찾았다. 토비에게 돌려주자' : '들판 서쪽 길 끝 어딘가의 상자') + '</p></div>' : '') +
        '<p class="note">전투 승리 ' + G.stats.wins + '회 · 걸음 ' + G.stats.steps + '</p>';
    } else if (M.tab === 'config') {
      h = '<h2>설정</h2>' + opt('소리', Sound.isOn() ? '켬' : '끔', 'cfg:sound') + opt('전투 시간', Battle.waitMode ? '대기 (고르는 동안 멈춤)' : '액티브 (계속 흐름)', 'cfg:wait') + opt('조우 없음 (시험용)', G.flags.noEnc ? '켬' : '끔', 'cfg:enc');
    } else if (M.tab === 'save') {
      h = '<h2>기록</h2><p class="note">지금 상태를 이 브라우저에 기록합니다. 표지의 「이어하기」로 불러옵니다.</p>' + opt('여기서 기록하기', undefined, 'save') + opt('표지로 돌아가기', '기록하지 않은 진행은 사라짐', 'title');
    } else if (M.tab === 'shop') {
      if (!M.sub) h = '<h2>대장장이 브론의 상점</h2>' + opt('사기', undefined, 'shop:buy') + opt('팔기', undefined, 'shop:sell') + opt('나가기', undefined, 'close');
      else if (M.sub.mode === 'buy') h = '<h2>사기</h2>' + SHOP.map(function (k) { var it = ITEMS[k]; return opt(it.name, it.price + '냥 · ' + (it.desc || '') + (G.inv[k] ? ' · 가짐 ' + G.inv[k] : ''), 'buy:' + k, it.icon, G.gold < it.price); }).join('') + opt('돌아가기', undefined, 'back');
      else h = '<h2>팔기</h2>' + Object.keys(G.inv).filter(function (k) { return G.inv[k] > 0 && !ITEMS[k].key && ITEMS[k].price; }).map(function (k) { var it = ITEMS[k]; return opt(it.name, Math.floor(it.price / 2) + '냥 · ×' + G.inv[k], 'sell:' + k, it.icon); }).join('') + opt('돌아가기', undefined, 'back');
    }
    body.innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll('#menu .opt'), function (b) { b.addEventListener('click', function () { menuAct(b.dataset.v); }); });
    markSel();
  }
  function opts() { return Array.prototype.filter.call(document.querySelectorAll(M.focus === 'nav' ? '#mnav .opt' : '#mbody .opt'), function (b) { return !b.disabled; }); }
  function markSel() {
    Array.prototype.forEach.call(document.querySelectorAll('#menu .opt'), function (b) { b.classList.remove('sel'); });
    var o = opts(); if (M.focus === 'nav') { var i = TABS.map(function (t) { return t[0]; }).indexOf(M.tab); M.sel = Math.max(0, i); }
    if (o[M.sel]) { o[M.sel].classList.add('sel'); o[M.sel].scrollIntoView({ block: 'nearest' }); }
  }
  function menuKey(k) {
    var o = opts();
    if (k === 'up' || k === 'down') {
      if (M.focus === 'nav' && M.tab !== 'shop') { var i = TABS.map(function (t) { return t[0]; }).indexOf(M.tab); i = (i + (k === 'up' ? -1 : 1) + TABS.length) % TABS.length; M.tab = TABS[i][0]; M.sub = null; drawMenu(); }
      else if (o.length) { M.sel = (M.sel + (k === 'up' ? -1 : 1) + o.length) % o.length; markSel(); }
      Sound.play('cursor');
    }
    if (k === 'right' && M.focus === 'nav') { M.focus = 'body'; M.sel = 0; markSel(); }
    if (k === 'ok') { if (M.focus === 'nav') { M.focus = 'body'; M.sel = 0; markSel(); Sound.play('ok'); } else if (o[M.sel]) o[M.sel].click(); }
    if (k === 'cancel' || k === 'menu' || (k === 'left' && M.focus === 'body' && !M.sub)) {
      if (M.sub) { M.sub = null; M.sel = 0; drawMenu(); Sound.play('cancel'); }
      else if (M.focus === 'body' && M.tab !== 'shop') { M.focus = 'nav'; markSel(); Sound.play('cancel'); }
      else closeMenu();
    }
  }
  function menuAct(v) {
    var p = v.split(':');
    Sound.play('ok');
    if (p[0] === 'tab') { M.tab = p[1]; M.sub = null; M.focus = 'body'; M.sel = 0; drawMenu(); return; }
    if (v === 'back') { M.sub = null; M.sel = 0; drawMenu(); return; }
    if (v === 'close') { closeMenu(); return; }
    if (p[0] === 'slot') { M.sub = { i: +p[1], slot: p[2] }; M.focus = 'body'; M.sel = 0; drawMenu(); return; }
    if (p[0] === 'eq') {
      var m = G.party[M.sub.i], slot = M.sub.slot, old = m.eq[slot];
      if (old) give(old); if (p[1]) { G.inv[p[1]]--; m.eq[slot] = p[1]; } else m.eq[slot] = null;
      m.hp = Math.min(m.hp, stat(m, 'hp')); m.mp = Math.min(m.mp, stat(m, 'mp')); M.sub = null; M.sel = 0; drawMenu(); return;
    }
    if (p[0] === 'use') { var it = ITEMS[p[1]]; if (it.key) return; M.sub = { k: p[1], kind: 'item' }; M.sel = 0; drawMenu(); return; }
    if (p[0] === 'sk') { M.sub = { k: p[2], from: +p[1], kind: 'skill' }; M.sel = 0; drawMenu(); return; }
    if (p[0] === 'who') {
      var t = G.party[+p[1]], s = M.sub, eff = s.kind === 'item' ? ITEMS[s.k] : SKILLS[s.k], ok = false;
      if (eff.kind === 'heal' && t.hp > 0 && t.hp < stat(t, 'hp')) { var amt = eff.hp || Math.round(stat(G.party[s.from], 'mag') * eff.pow * 1.4 + 15); if (eff.tgt === 'allies') { G.party.forEach(function (q) { if (q.hp > 0) q.hp = Math.min(stat(q, 'hp'), q.hp + amt); }); } else t.hp = Math.min(stat(t, 'hp'), t.hp + amt); ok = true; }
      if (eff.kind === 'mp' && t.mp < stat(t, 'mp')) { t.mp = Math.min(stat(t, 'mp'), t.mp + eff.mp); ok = true; }
      if (eff.kind === 'cure') ok = true;
      if (eff.kind === 'revive' && t.hp <= 0) { t.hp = Math.round(stat(t, 'hp') * 0.5); ok = true; }
      if (ok) { if (s.kind === 'item') G.inv[s.k]--; else G.party[s.from].mp -= eff.mp; Sound.play('heal'); if (s.kind === 'item' && !G.inv[s.k]) M.sub = null; if (s.kind === 'skill' && G.party[s.from].mp < eff.mp) M.sub = null; }
      else Sound.play('cancel');
      drawMenu(); return;
    }
    if (p[0] === 'cfg') {
      if (p[1] === 'sound') { Sound.setOn(!Sound.isOn()); $('bt-sound').setAttribute('aria-pressed', Sound.isOn()); }
      if (p[1] === 'wait') Battle.waitMode = !Battle.waitMode;
      if (p[1] === 'enc') G.flags.noEnc = !G.flags.noEnc;
      drawMenu(); return;
    }
    if (v === 'save') { save(); toast('기록했다'); return; }
    if (v === 'title') { location.reload(); return; }
    if (p[0] === 'shop') { M.sub = { mode: p[1] }; M.sel = 0; drawMenu(); return; }
    if (p[0] === 'buy') { var bi = ITEMS[p[1]]; if (G.gold >= bi.price) { G.gold -= bi.price; give(p[1]); Sound.play('coin'); toast(bi.name + '을(를) 샀다'); } drawMenu(); return; }
    if (p[0] === 'sell') { var si = ITEMS[p[1]]; G.inv[p[1]]--; G.gold += Math.floor(si.price / 2); Sound.play('coin'); drawMenu(); return; }
  }

  /* ---------- save / load ---------- */
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ party: G.party, inv: G.inv, gold: G.gold, flags: G.flags, map: Field.mapId, x: Field.player.x, y: Field.player.y, dir: Field.player.dir, stats: { wins: G.stats.wins, steps: G.stats.steps, played: G.stats.played + (Date.now() - G.stats.start) / 1000 } })); return true; } catch (e) { return false; }
  }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function load() {
    var d; try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; } if (!d) return false;
    G.party = d.party; G.inv = d.inv; G.gold = d.gold; G.flags = d.flags; G.stats = { wins: d.stats.wins, steps: d.stats.steps, played: d.stats.played, start: Date.now() };
    Field.setTowerLit((G.flags.stage || 0) >= 3); Field.load(d.map, d.x, d.y, d.dir); Sound.music(MAPS[d.map].music); G.mode = 'field'; Field.busy = false; updateHud(); return true;
  }
  function newGame(silent) {
    G.party = ['ian', 'sena', 'rumi'].map(newMember); G.inv = { potion: 2, herb: 1 }; G.gold = 60; G.flags = {}; G.stats = { wins: 0, steps: 0, played: 0, start: Date.now() };
    Field.setTowerLit(false); Field.load('village', 11, 11, 'up'); Sound.music('village'); G.mode = 'field'; updateHud();
    if (!silent) intro();
  }
  async function intro() {
    G.mode = 'cutscene'; Field.busy = true; await new Promise(function (r) { setTimeout(r, 900); }); showPlace();
    await new Promise(function (r) { setTimeout(r, 1200); });
    await say('ian', '큰 등불이 꺼진 지 사흘째야. 등불골이 이렇게 어두운 건 처음 봐.');
    await say('sena', '촌장 할머니가 우리를 찾으셨대! 왼쪽 위 할머니 댁으로 가 보자.');
    await say('rumi', '(방울을 가만히 흔든다) …뭔가 안 좋은 일이 생긴 것 같아.');
    endTalk();
  }

  /* ---------- title ---------- */
  var tsel = 0;
  function titleOpts() { return [['새 게임', 'new', false], ['이어하기', 'load', !hasSave()]]; }
  function drawTitle() {
    var t = $('tmenu'), o = titleOpts();
    t.innerHTML = o.map(function (q, i) { return '<button type="button" class="opt' + (i === tsel ? ' sel' : '') + '" data-v="' + q[1] + '"' + (q[2] ? ' disabled' : '') + '>' + q[0] + '</button>'; }).join('');
    Array.prototype.forEach.call(t.children, function (b) { b.onclick = function () { titleGo(b.dataset.v); }; });
    t.hidden = false;
  }
  function titleKey(k) {
    var o = titleOpts();
    if (k === 'up' || k === 'down') { do { tsel = (tsel + 1) % o.length; } while (o[tsel][2]); drawTitle(); Sound.play('cursor'); }
    if (k === 'ok') titleGo(o[tsel][1]);
  }
  async function titleGo(v) {
    if (v === 'load' && !hasSave()) return;
    Sound.resume(); Sound.play('ok'); G.mode = 'cutscene';
    $('fade').classList.add('on'); await new Promise(function (r) { setTimeout(r, 400); });
    $('title').hidden = true; document.body.classList.remove('intitle'); $('hud').hidden = false; $('tools').hidden = false;
    if (v === 'load') { if (!load()) newGame(); } else newGame();
    $('fade').classList.remove('on');
  }

  /* ---------- hint bubble & loop ---------- */
  function updateHint() {
    var h = $('hint');
    if (G.mode !== 'field' || Field.player.to) { h.hidden = true; return; }
    var f = Field.facing(), th = Field.thingAt(f[0], f[1]), btn = document.body.classList.contains('touch') ? 'A' : 'Z';
    if (!th || (th.obj && ['chest', 'chestOpen', 'save', 'fire', 'sign', 'tower', 'well'].indexOf(th.obj.type) < 0)) { h.hidden = true; return; }
    h.textContent = btn + ' ' + (th.npc ? '말 걸기' : th.obj.type === 'chest' ? '열기' : th.obj.type === 'save' ? '기록하기' : th.obj.type === 'fire' ? '쉬기' : '살펴보기');
    h.hidden = false;
  }
  function loop(t) {
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
    try {
      if (G.mode === 'battle') Battle.update(dt);
      else if (G.mode !== 'title' && G.mode !== 'ending') { Field.update(dt, G.mode === 'field' ? { dir: heldDir() } : null); Field.render(); updateHint(); }
      else if (G.mode === 'ending') { Field.update(dt, null); Field.render(); }
    } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  }

  function boot() {
    bindPad(); document.body.classList.add('intitle');
    $('bt-menu').addEventListener('click', function () { Sound.resume(); if (G.mode === 'menu') closeMenu(); else openMenu(); });
    $('bt-sound').addEventListener('click', function () { Sound.resume(); Sound.setOn(!Sound.isOn()); this.setAttribute('aria-pressed', Sound.isOn()); });
    $('end-again').addEventListener('click', function () { location.reload(); });
    $('title').addEventListener('pointerdown', function () { Sound.resume(); Sound.music('title'); });
    Field.onStep = onStep;
    var bar = $('tload').firstChild, p1 = 0;
    Promise.all([Field.init($('gl'), function (p) { p1 = p; bar.style.width = Math.round(p1 * 90) + '%'; }), Battle.init()]).then(function () {
      bar.style.width = '100%'; setTimeout(function () { $('tload').hidden = true; drawTitle(); }, 250);
    });
    requestAnimationFrame(loop);
  }

  var api = {
    get party() { return G.party; }, get inv() { return G.inv; }, get gold() { return G.gold; }, set gold(v) { G.gold = v; }, get stats() { return G.stats; },
    stat: stat, gainExp: gainExp, flag: flag, get mode() { return G.mode; },
    // test hooks
    __debug: { G: G, fight: fight, talk: async function (id) { await TALK[id](); if (G.mode === 'dialog') endTalk(); }, boss: bossEvent, menu: openMenu, travel: travel, save: save, give: give, setFlag: function (k, v) { G.flags[k] = v; updateHud(); } }
  };
  window.__debug = api.__debug;
  setTimeout(boot, 0);
  return api;
})();
