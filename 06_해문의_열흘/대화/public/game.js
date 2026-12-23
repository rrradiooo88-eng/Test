'use strict';
const $ = i => document.getElementById(i), nap = t => new Promise(r => setTimeout(r, t));
const store = { get(k) { try { return JSON.parse(localStorage[k]); } catch { return null; } }, set(k, v) { try { localStorage[k] = JSON.stringify(v); } catch { } } };
const josa = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 44032) % 28 ? a : b); // 받침이 있으면 앞의 조사
const KEY = 'haemun.save';
const WHO = { mj: '미주', sh: '서희', hk: '하경' }, SPEAK = { 미주: 'mj', 서희: 'sh', 하경: 'hk', 점원: 'hk', 방송: 'hk', 종수: 'js', 어머니: 'mom' };
const PLACES = { // 이름, 여는 시각과 닫는 시각(분), 있는 사람
  video: { n: '새로나 비디오', who: 'mj', a: 780, b: 1260, closed: '새로나 비디오에 셔터가 내려져 있다.' },
  watch: { n: '정시당', who: 'sh', a: 780, b: 1140, closed: '정시당에 불이 꺼져 있다. 저녁 일곱 시면 문을 닫는다.' },
  record: { n: '소리사', who: 'hk', a: 1020, b: 1260, closed: '소리사 점원이 아직 안 나왔다. 저녁 다섯 시에 나온다고 문에 적혀 있다.' },
  snack: { n: '영자네 분식', a: 900, b: 1260, closed: '영자네 분식은 세 시에 문을 연다.', idle: '종수가 떡볶이 국물에 튀김을 찍어 먹고 있다. 입에 가득 넣어서 말을 못 한다.' },
  school: { n: '해문고', idle: '운동장에 아무도 없다. 매미만 운다.' },
  pier: { n: '방파제', idle: '낚시하는 아저씨가 혼자 앉아 있다. 한 마리도 못 잡았다.' },
  station: { n: '해문역', idle: '대합실에 아무도 없다. 역 시계는 여전히 3시 40분이다.' },
};
const PACK = window.PACK; // 파일 하나로 묶은 판이면 글, 그림, 목소리가 여기 들어 있다
let LIVE = false; // 자유 대화를 쓸 수 있는지
let S, T = {}, cast = {}, sound = true, music = true;
const fresh = () => ({ day: 14, time: 930, v: {}, seen: {}, memo: { mj: [], sh: [], hk: [] }, log: { mj: [], sh: [], hk: [] }, day1: {} });
const save = () => store.set(KEY, S);

// ── 장면 글 읽기
function parse(txt) {
  let sc, pick, inPick;
  for (const raw of txt.split('\n')) {
    const l = raw.trim(); if (!l || (l[0] === '#')) continue;
    if (l.startsWith('==')) { const [id, place, when] = l.slice(2).split('|').map(x => x.trim()); T[id] = sc = { id, place, when: when || '', steps: [] }; pick = null; continue; }
    if (l[0] === '*') { const [t, fx] = l.slice(1).split('|').map(x => x.trim()); if (!pick) sc.steps.push(pick = { pick: [] }); pick.pick.push(inPick = { t, fx: fx || '', steps: [] }); continue; }
    const to = pick && raw[0] === ' ' ? inPick.steps : (pick = null, sc.steps); let m;
    if (l[0] === '@') to.push({ bg: l.slice(1).trim().split(' ') });
    else if (l[0] === '!') to.push({ fx: l.slice(1).trim() });
    else if (l[0] === '~') { const [, w, t] = /^~ (\w+) (.*)/.exec(l); to.push({ memo: w, t }); }
    else if (l[0] === '=') to.push({ end: l.slice(1).trim() });
    else if ((m = /^(나|미주|서희|하경|점원|방송|종수|어머니): (?:\[(\w+)\] )?(.*)/.exec(l))) to.push({ who: m[1], t: m[3] });
    else to.push({ t: l });
  }
}
const val = k => k === 'day' ? S.day : k.startsWith('s.') ? S.seen[k.slice(2)] || 0 : S.v[k] || 0;
const ok = c => !c || c.split(' ').every(w => { const m = /^(!?)([^<>=]+)(?:(>=|<)(\d+))?$/.exec(w), x = val(m[2]); return m[3] ? (m[3] === '<' ? x < +m[4] : x >= +m[4]) : m[1] ? !x : !!x; });
const fx = s => s.split(' ').filter(Boolean).forEach(w => { const m = /^([\w.]+)([=+-])(\d+)$/.exec(w); S.v[m[1]] = m[2] === '=' ? +m[3] : (S.v[m[1]] || 0) + (m[2] === '+' ? 1 : -1) * m[3]; });

// ── 소리
let ac, vol, nodes = [], at = 0;
function audio() { if (!ac) { ac = new AudioContext(); vol = ac.createGain(); vol.gain.value = 1.8; vol.connect(ac.destination); } ac.resume(); bgm(); }
function hush() { nodes.forEach(n => { try { n.stop(); } catch { } }); nodes = []; at = 0; }
function playBuf(b) { const q = ac.createBufferSource(); q.buffer = b; q.connect(vol); at = Math.max(at, ac.currentTime + .03); q.start(at); at += b.duration; nodes.push(q); q.onended = () => nodes = nodes.filter(x => x !== q); }
function pcm(b64, rate) { if (!sound || !ac) return; const s = atob(b64), n = s.length >> 1; if (!n) return; const b = ac.createBuffer(1, n, rate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; d[i] = (v > 32767 ? v - 65536 : v) / 32768; } playBuf(b); }
const voiced = new Map();
const spoken = t => t.replace(/\([^)]*\)/g, '').replace(/^\.\.\./, '').trim();
function voice(line) { // 다음 대사를 미리 만들어 두면 넘기자마자 소리가 난다
  const who = SPEAK[line?.who], text = who && spoken(line.t); if (!ac || !text || !sound || !/[가-힣]/.test(text)) return null;
  const k = who + text; if (!voiced.has(k)) voiced.set(k, (PACK ? Promise.resolve(PACK.voice[k] ? Uint8Array.from(atob(PACK.voice[k]), c => c.charCodeAt(0)).buffer : null) : post('api/say', { who, text }).then(r => r.ok ? r.arrayBuffer() : null)).then(b => b && ac.decodeAudioData(b)).catch(() => null)); return voiced.get(k);
}
const post = (u, b, signal) => fetch(u, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

// ── 화면
const FACE = { video: 'mj', watch: 'sh', record: 'hk' };
let shown;
function show(place, t, flags = []) {
  mood(place, t); const key = [place, t, flags].join(); if (key === shown) return; shown = key;
  $('pic').querySelector('canvas')?.remove(); $('pic').style.backgroundImage = FACE[place] ? `url(${PACK ? PACK.img[FACE[place]] : FACE[place] + '.webp'})` : '';
  if (FACE[place]) return;
  PLACE.train = flags.includes('train'); PLACE.fixed = flags.includes('fixed');
  const src = place_(place, t), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); $('pic').prepend(c);
}
const place_ = (p, t) => place(p, t), light = () => S.time >= 1185 ? 'night' : S.time >= 1110 ? 'dusk' : 'day';
const clock = () => `${S.time < 720 ? '아침' : S.time >= 1140 ? '저녁' : '오후'} ${(Math.floor(S.time / 60) + 11) % 12 + 1}시${S.time % 60 ? ` ${S.time % 60}분` : ''}`;
function head(where = '') { $('when').textContent = `8월 ${S.day}일 ${'일월화수목금토'[(S.day - 14) % 7]}요일 ${clock()}`; $('where').textContent = where; }
function text(who, t) { $('nm').textContent = who === '나' ? '현우' : who === '점원' ? '소리사 점원' : who === '방송' ? '안내방송' : who || ''; $('say').className = who ? '' : 'n'; $('say').textContent = t; }
function menu(items, col) { // [글, 값] 가운데 하나를 고르게 한다
  $('act').className = col ? 'col' : ''; return new Promise(r => $('act').replaceChildren(...items.map(([t, v]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = e => { e.stopPropagation(); $('act').replaceChildren(); audio(); r(v); }; return b; })));
}
const say = l => ({ ...l, t: l.t.replaceAll('{내일}', S.day === 22 ? '오늘' : '내일') });
let skip = null;
const next = () => new Promise(r => { skip = r; });
$('box').onclick = $('pic').onclick = () => skip?.();
addEventListener('keydown', e => { if (skip && !e.repeat && (e.key === 'Enter' || e.key === ' ') && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); skip(); } });
async function line(l, ahead) {
  l = say(l); ahead = ahead && say(ahead);
  hush(); const v = voice(l); voice(ahead); let live = true, full = false;
  v?.then(b => { if (b && live && sound) playBuf(b); });
  const wait = next().then(() => { full = true; }); text(l.who, ''); // 글자를 한 자씩 찍고, 누르면 끝까지 보인다
  for (let i = 1; i <= l.t.length && !full; i++) { text(l.who, l.t.slice(0, i)); await nap(22); }
  text(l.who, l.t + ' ▼'); if (full) await next(); else await wait;
  live = false; skip = null;
}
async function run(steps) {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.bg) { if (s.bg[1] === 'dawn') { S.day = 23; S.time = 390; head('해문역'); } show(s.bg[0], s.bg[1], s.bg.slice(2)); }
    else if (s.fx) fx(s.fx);
    else if (s.memo) S.memo[s.memo].push(s.t);
    else if (s.end) await ending(s.end);
    else if (s.pick) { const c = await menu(s.pick.map(p => [p.t, p]), true); fx(c.fx); await line({ who: '나', t: c.t }, c.steps[0]); await run(c.steps); }
    else await line(s, steps.slice(i + 1).find(x => x.t && !x.memo));
  }
}
async function scene(id) { await run(T[id].steps); hush(); S.seen[id] = 1; }

// ── 써 둔 수다: 한 사람과 하루에 하나씩
const nextChat = p => S.day1['수다' + p + S.day] ? null : Object.values(T).find(s => s.place === p && s.when.startsWith('수다') && !S.seen[s.id] && ok(s.when.slice(3)));
async function chat(p) { const c = nextChat(p); if (!c) return false; S.day1['수다' + p + S.day] = 1; await scene(c.id); return true; }

// ── 자유 대화
const ARMY = /군대|입대|입영|영장|논산|훈련소/;
async function talk(who) {
  const L = S.log[who], name = () => who === 'hk' && !S.v['hk.name'] ? '점원' : WHO[who];
  const st = () => ({ who, day: S.day, told: !!S.v[who + '.told'], named: !!S.v['hk.name'], memo: S.memo[who].slice(-10), history: L.slice(-16) });
  if (LIVE) post('api/warm', st()).catch(() => { });
  text('', josa(name(), '이 ', '가 ') + { mj: '반납된 테이프를 정리하고 있다.', sh: '돋보기를 끼고 시계를 들여다본다.', hk: '테이프를 가나다순으로 꽂고 있다.' }[who]);
  let ctl, note = '';
  for (; ;) {
    head(PLACES[S.at].n); save();
    if (S.time >= PLACES[S.at].b) { await line({ t: '가게 문 닫을 시간이 됐다. 현우가 밖으로 나온다.' }); return; }
    const go = await new Promise(r => {
      const f = document.createElement('form'), i = document.createElement('input'), b = document.createElement('button'); i.maxLength = 200; i.placeholder = '하고 싶은 말을 쓴다'; i.setAttribute('aria-label', '할 말'); i.autocomplete = 'off'; b.textContent = '말한다'; f.append(i, b);
      f.onsubmit = e => { e.preventDefault(); const t = i.value.trim(); if (t) { audio(); r({ t }); } };
      const xs = LIVE ? [f] : []; const btn = (t, v) => { const x = document.createElement('button'); x.textContent = t; x.onclick = () => { audio(); r(v); }; xs.push(x); };
      if (nextChat(S.at)) btn('말을 건다', { chat: 1 });
      if (!S.v[who + '.told']) btn('군대 간다고 말한다', { sc: 1 });
      if (who === 'hk' && !S.v['hk.name'] && S.seen['학교1']) btn('이름을 맞힌다', { nm: 1 });
      btn('나간다', { out: 1 });
      const n = document.createElement('div'); n.id = 'info'; n.textContent = note; xs.push(n); $('act').className = ''; $('act').replaceChildren(...xs); if (LIVE && matchMedia('(hover:hover)').matches) i.focus();
    });
    ctl?.abort(); hush(); note = '';
    if (go.out) { $('act').replaceChildren(); return; }
    if (go.chat) {
      $('act').replaceChildren(); const c = nextChat(S.at); await chat(S.at); fx(who + '.love+1'); S.time += 20;
      for (const x of c.steps) if (x.who) { const role = x.who === '나' ? 'user' : 'assistant', z = L.at(-1); if (z?.role === role) z.content += ' ' + x.t; else L.push({ role, content: x.t }); }
      continue;
    }
    const t = go.t || '', nm = go.nm || (who === 'hk' && !S.v['hk.name'] && /하경/.test(t)), sc = go.sc || (!S.v[who + '.told'] && ARMY.test(t));
    if (nm || sc) { // 중요한 말은 자유 대화로 흘려보내지 않고 정해진 장면으로 넘긴다
      $('act').replaceChildren(); const id = nm ? '하경이름' : who === 'hk' && !S.v['hk.name'] ? '하경모름' : WHO[who] + '고백'; await scene(id); S.time += 30;
      L.push({ role: 'user', content: t || (nm ? '오하경.' : '나 군대 가.') }, { role: 'assistant', content: T[id].steps.filter(x => x.who && x.who !== '나').at(-1).t }); continue;
    }
    ctl = new AbortController(); $('act').replaceChildren(); text('나', t); let got = '', warm = 0, err = '';
    const back = document.createElement('div'); back.id = 'info'; back.textContent = '현우: ' + t; $('act').append(back);
    try {
      const r = await post('api/chat', { ...st(), text: t, voice: sound }, ctl.signal); if (!r.ok) throw Error('대화 서버가 대답하지 않습니다.');
      const rd = r.body.getReader(), dec = new TextDecoder; let buf = '', fin = false;
      const eat = async stop => { for (; ;) { const { value, done } = await rd.read(); if (done) return; buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); for (const l of ls) { const m = JSON.parse(l); if (m.t === 'text') { got += m.v; text(name(), got.trimStart()); $('box').scrollTop = 1e6; } else if (m.t === 'expr') warm = /smile|laugh|blush/.test(m.v); else if (m.t === 'audio') pcm(m.v, m.rate); else if (m.t === 'err') err = m.v; else if (m.t === 'textend') fin = true; } if (fin && stop) return; } };
      await eat(true); if (got.trim()) eat(false).catch(() => { }); // 글이 끝나면 소리가 나오는 동안에도 다음 말을 쓸 수 있다
    } catch (e) { err = e.message === 'Failed to fetch' ? '대화 서버가 꺼져 있습니다. 실행 창을 확인해 주세요.' : e.message; }
    note = err;
    if (got.trim()) { L.push({ role: 'user', content: t }, { role: 'assistant', content: got.trim() }); if (L.length > 60) L.splice(0, 20); S.time += 5; if (warm && (S.day1[who + S.day] || 0) < 1) { S.day1[who + S.day] = 1; fx(who + '.love+1'); } }
    else text('', josa(name(), '이 ', '가 ') + '못 들은 것 같다.');
  }
}

// ── 하루
async function visit(p) {
  const P = PLACES[p]; S.at = p; S.time += 15; head(P.n); show(p, light());
  if (P.a && (S.time < P.a || S.time >= P.b)) { show('crossing', light()); await line({ t: P.closed }); return; }
  // 소문과 약속이 먼저고, 나머지 장면은 한 곳에서 하루에 하나씩만 나온다
  const can = Object.values(T).filter(s => s.place === p && !/^(부름|수다)/.test(s.when) && !S.seen[s.id] && ok(s.when));
  const id = (can.find(s => /소문$/.test(s.id)) || can.find(s => /약속$/.test(s.id)) || (S.day < 21 && S.day1[p + S.day] ? null : can[0]))?.id;
  if (id) { await scene(id); S.day1[p + S.day] = 1; S.time += 30; save(); head(P.n); }
  else if (p === 'snack' && (await chat(p))) S.time += 20;
  else if (P.idle) await line({ t: P.idle });
  if (P.who) await talk(P.who);
}
async function night() {
  hush(); S.time = 1290; head('집'); S.at = ''; await scene('밤' + S.day); S.day++; S.time = 780; save();
}
async function play() {
  $('card').hidden = true;
  if (!S.seen['시작']) { head('해문역'); await scene('시작'); save(); }
  for (; ;) {
    if (S.day === 22 && S.time >= 1125) return last();
    if (S.time >= 1260) { await night(); continue; }
    S.at = ''; head(); shown = ''; show(S.day === 22 ? 'crossing' : 'station', light()); save();
    text('', S.day === 22 ? '내일 아침에 기차를 탄다. 저녁 일곱 시까지 시간이 남았다.' : '어디로 갈까?');
    const go = await menu([...Object.entries(PLACES).map(([k, p]) => [p.n, k]), ...(S.time < 1020 ? [['다섯 시까지 돌아다닌다', 'pass']] : []), S.day === 22 ? ['일곱 시까지 기다린다', 'wait'] : ['집에 간다', 'home']]);
    if (go === 'home') await night(); else if (go === 'pass') S.time = 1020; else if (go === 'wait') S.time = 1125; else await visit(go);
  }
}
async function last() {
  S.time = 1140; head(); shown = ''; show('crossing', 'dusk');
  const c = [['mj', '방파제로 간다', '끝미주'], ['sh', '해문역으로 간다', '끝서희'], ['hk', '소리사로 간다', '끝하경']].filter(x => S.v[x[0] + '.date']);
  const names = c.map(x => WHO[x[0]]);
  await line({ t: !c.length ? '저녁 일곱 시. 아무 약속도 없다.' : c.length === 1 ? `저녁 일곱 시. ${josa(names[0], '과', '와')} 약속한 시간이다.` : `저녁 일곱 시. ${names.join('도 ')}도 지금 현우를 기다린다. 갈 수 있는 곳은 한 군데다.` });
  save(); await scene(await menu([...c.map(x => [x[1], x[2]]), ['집에서 짐을 싼다', '끝혼자']], true));
}
async function ending(t) {
  hush(); const got = store.get('haemun.end') || []; if (!got.includes(t)) got.push(t); store.set('haemun.end', got); store.set(KEY, null);
  text('', ''); await title(t, `본 결말 ${got.length} / 4`);
}
async function title(h = '해문의 열흘', p = '1994년 8월, 입대까지 열흘') {
  const c = $('card'); c.hidden = false; const h1 = document.createElement('h1'), q = document.createElement('p'); h1.textContent = h; q.textContent = p; c.replaceChildren(h1, q);
  const old = store.get(KEY), v = await menu([...(old ? [['이어서 한다', 1]] : []), ['처음부터 한다', 0]]); S = v ? old : fresh(); await play();
}
$('snd').onclick = e => { e.stopPropagation(); sound = !sound; $('snd').ariaPressed = sound; if (!sound) hush(); };
S = fresh();
$('mus').onclick = e => { e.stopPropagation(); audio(); music = !music; $('mus').ariaPressed = music; mood(); };
const ready = PACK ? [PACK.txt] : [fetch('장면.txt').then(r => r.text()), fetch('api/cast').then(r => { LIVE = r.ok; }).catch(() => { })];
Promise.all([...ready, document.fonts.load('20px G', '해문').catch(() => { })]).then(([t]) => { parse(t); show('platform', 'dusk'); title(); });
