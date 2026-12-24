'use strict';
const $ = i => document.getElementById(i), nap = t => new Promise(r => setTimeout(r, t));
const store = { get(k) { try { return JSON.parse(localStorage[k]); } catch { return null; } }, set(k, v) { try { localStorage[k] = JSON.stringify(v); } catch { } } };
const el = (tag, t, c) => { const e = document.createElement(tag); if (t != null) e.textContent = t; if (c) e.className = c; return e; };
const batchim = w => (w.charCodeAt(w.length - 1) - 44032) % 28 > 0, josa = (w, a, b) => w + (batchim(w) ? a : b);
const PACK = window.PACK; // 파일 하나로 묶은 판이면 글, 그림, 목소리가 여기 들어 있다
const PICS = PACK ? PACK.pics : {}; // 그림 이름 → 주소
const KEY = 'haemun2.save', ENDS = 'haemun2.end', READ = 'haemun2.read';
const WHO = { mj: '미주', sh: '서희', hk: '하경', js: '종수', yj: '영자' };
const SPEAK = { 미주: 'mj', 서희: 'sh', 하경: 'hk', 점원: 'hk', 방송: 'hk', 종수: 'js', 어머니: 'mom', 영자: 'yj', 미주엄마: 'yj', 약국: 'yj', 손님: 'yj', 할머니: 'old', 사회자: 'mc', 세탁소: 'mc', 남자: 'mc', 역무원: 'man', 낚시꾼: 'man', 소사: 'man', 등대지기: 'man', 할아버지: 'man', 이발사: 'man', 아버지: 'man' };
const NAMES = ['나', ...Object.keys(SPEAK)], TALKER = new RegExp(`^(${NAMES.join('|')}): (?:\\[(\\w+)\\] )?(.*)`);
const SHOWN = { 나: '현우', 점원: '소리사 점원', 방송: '안내방송', 미주엄마: '미주 어머니', 약국: '약국 아주머니', 세탁소: '세탁소 아저씨', 소사: '소사 아저씨', 아버지: '서희 아버지' };
const PLACES = { // 이름, 지도에서의 자리(%)
  hill: ['등대 언덕', 80, 15], school: ['해문고', 21, 15], watch: ['정시당', 22, 41], video: ['새로나 비디오', 53, 33], record: ['소리사', 73, 45],
  snack: ['영자네 분식', 52, 55], crossing: ['건널목', 20, 66], station: ['해문역', 25, 88], pier: ['방파제', 77, 84],
};
const DAYS = { 14: ['!시작', '오후', '저녁', '밤'], 15: ['낮', '오후', '!노래자랑', '밤'], 16: ['낮', '오후', '저녁', '밤'], 17: ['!이발소', '낮', '오후', '저녁', '밤'], 18: ['낮', '오후', '!라면파티', '밤'], 19: ['낮', '오후', '저녁', '밤'], 20: ['!소문아침', '낮', '오후', '!정전', '밤'], 21: ['!바다', '낮', '오후', '저녁', '밤'], 22: ['낮', '오후', '!마지막저녁', '끝'] };
const HOUR = { 낮: '낮 한 시', 오후: '오후 세 시', 저녁: '저녁 여섯 시', 밤: '밤 아홉 시 반' }, LIGHT = { 낮: 'day', 오후: 'day', 저녁: 'dusk', 밤: 'night' };
const LIES = ['개강할 때까지 있어.', '금방 올라가.', '아직 안 정했어.'];
let LIVE = false, S, T = {}, sound = true, music = true, auto = false, fast = false, busy = false;
let read = new Set(store.get(READ) || []);
const fresh = () => ({ day: 14, step: 0, v: {}, seen: {}, topics: {}, know: {}, lies: {}, memo: { mj: [], sh: [], hk: [] }, log: { mj: [], sh: [], hk: [] }, free: '' });
const save = () => { store.set(S.two ? TWO : KEY, S); store.set(READ, [...read]); };
const slot = () => DAYS[S.day]?.[S.step] || '끝';

// ── 대본 읽기
function parse(txt) {
  let st, sc;
  for (const raw of txt.split('\n')) {
    const l = raw.trim(), ind = raw.length - raw.trimStart().length; if (!l || l[0] === '#') continue;
    if (l.startsWith('==')) { const [id, place, when = ''] = l.slice(2).split('|').map(x => x.trim()); if (T[id]) throw Error('장면 이름이 겹친다: ' + id); T[id] = sc = { id, place, when, steps: [] }; st = [{ ind: 0, to: sc.steps }]; continue; }
    const f = st.at(-1);
    if (l === '}{') { f.to = f.no; f.pick = null; continue; } if (l === '}}') { st.pop(); continue; }
    const deep = f.pick && ind > f.ind, to = deep ? f.cur : f.to;
    if (!deep && l[0] === '*') { const [t, fx = '', when = ''] = l.slice(1).split('|').map(x => x.trim()); if (!f.pick) to.push({ pick: f.pick = [] }); f.pick.push({ t, fx, when, steps: f.cur = [] }); continue; }
    if (!deep) f.pick = null;
    if (l.startsWith('{{')) { const s = { when: l.slice(2).trim(), yes: [], no: [] }; to.push(s); st.push({ ind, to: s.yes, no: s.no }); continue; }
    const r = l.slice(1).trim(); let m;
    if (l[0] === '@') to.push({ bg: r.split(' ') });
    else if (l[0] === '!') to.push({ fx: r });
    else if (l[0] === '+') to.push({ topic: r });
    else if (l[0] === '&') to.push({ know: r.split(' ') });
    else if (l[0] === '?') to.push({ ask: r });
    else if (l[0] === '%') to.push({ game: r.split(' ') });
    else if (l[0] === '$') to.push({ duel: r });
    else if (l[0] === '>') to.push({ go: r });
    else if (l[0] === '=') to.push({ end: r });
    else if (l[0] === '~') { const i = r.indexOf(' '); to.push({ memo: r.slice(0, i), t: r.slice(i + 1) }); }
    else { const [a, b] = l.split(' // '); m = TALKER.exec(a); to.push(m ? { who: m[1], ex: m[2], t: m[3], b } : { t: a }); }
  }
  for (const s of Object.values(T)) walk(s.steps, x => { if (x.go && !T[x.go]) throw Error(`${s.id}: ${x.go} 장면이 없다`); });
}
function walk(steps, fn) { for (const s of steps) { fn(s); s.pick?.forEach(p => walk(p.steps, fn)); if (s.yes) { walk(s.yes, fn); walk(s.no, fn); } } }

// ── 값과 조건
const GIRLS = ['mj', 'sh', 'hk'];
function home(who, sl = slot()) { // 그 시간에 있는 곳
  if (who === 'yj') return 'snack';
  if (who === 'js') return sl === '저녁' && S.seen.종수1 ? 'school' : 'snack';
  if (who === 'mj') return sl === '낮' && S.seen.미주1 ? 'pier' : 'video';
  if (who === 'sh') return !S.seen.서희1 ? 'watch' : { 낮: 'crossing', 저녁: 'station' }[sl] || 'watch';
  return sl === '저녁' || (S.day >= 21 && sl === '오후') ? 'record' : sl === '오후' && S.seen.하경1 ? 'hill' : '';
}
function val(k) {
  if (k === 'day') return S.day; if (HOUR[k]) return +(slot() === k); if (k === '낮오후') return +(slot() !== '저녁');
  if (k === 'tolds') return GIRLS.filter(w => S.v[w + '.told']).length; if (k === 'told1') return GIRLS.filter(w => S.v[w + '.told'] === 1).length;
  if (k === 'dates') return GIRLS.filter(w => S.v[w + '.date']).length; if (k === 'diff') return +(new Set(GIRLS.filter(w => !S.v[w + '.told'] && S.v['lie.' + w]).map(w => S.v['lie.' + w])).size > 1);
  const [a, b] = k.split('.'); if (a === 'at') return +(S.at === b); if (a === 's') return S.seen[b] || 0; if (a === 'topic') return S.topics[b] || 0; if (b === 'here') return +(home(a) === S.at);
  return S.v[k] || 0;
}
const ok = c => !c || c.split(' ').every(w => { const m = /^(!?)([^<>=]+)(?:(>=|<|=)(\d+))?$/.exec(w), x = val(m[2]); return m[3] ? (m[3] === '<' ? x < +m[4] : m[3] === '=' ? x === +m[4] : x >= +m[4]) : m[1] ? !x : !!x; });
const fx = s => s.split(' ').filter(Boolean).forEach(w => { const m = /^([\w.]+)([=+|-])(\d+)$/.exec(w); if (!m) throw Error('값 바꾸기를 못 읽었다: ' + w); const o = S.v[m[1]] || 0; S.v[m[1]] = m[2] === '=' ? +m[3] : m[2] === '|' ? o || +m[3] : o + (m[2] === '+' ? 1 : -1) * m[3]; });

// ── 소리
let ac, vol, nodes = [], at = 0;
function audio() { if (!ac) { ac = new AudioContext(); vol = ac.createGain(); vol.gain.value = 1.8; vol.connect(ac.destination); } ac.resume(); bgm(); }
function hush() { turn++; if (uttered) { uttered = null; synthy.cancel(); } Promise.resolve(reader?.stop()).catch(() => { }); nodes.forEach(n => { try { n.stop(); } catch { } }); nodes = []; at = 0; }
function playBuf(b) { const q = ac.createBufferSource(); q.buffer = b; q.connect(vol); at = Math.max(at, ac.currentTime + .03); q.start(at); at += b.duration; nodes.push(q); q.onended = () => nodes = nodes.filter(x => x !== q); }
function pcm(b64, rate) { if (!sound || !ac) return; const s = atob(b64), n = s.length >> 1; if (!n) return; const b = ac.createBuffer(1, n, rate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; d[i] = (v > 32767 ? v - 65536 : v) / 32768; } playBuf(b); }
const voiced = new Map(), spoken = t => t.replace(/\([^)]*\)/g, '').replace(/^\.\.\./, '').trim();
const post = (u, b, signal) => fetch(u, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const packs = {}; // 링크판은 목소리를 묶음 몇십 개로 나눠 두고 필요할 때 받는다
async function packed(k) { let v = PACK.voice[k]; if (typeof v === 'number') { const n = v; packs[n] ??= fetch(`voice/${n}.json`).then(r => r.json()); try { v = (await packs[n])[k]; } catch { delete packs[n]; return null; } } return v ? Uint8Array.from(atob(v), c => c.charCodeAt(0)).buffer : null; }
function voice(line) { // 다음 대사를 미리 만들어 두면 넘기자마자 소리가 난다
  const who = SPEAK[line?.who], text = who && spoken(line.t); if (!ac || !text || !sound || fast || !/[가-힣]/.test(text)) return null;
  const k = who + text; if (!voiced.has(k)) { if (voiced.size > 40) voiced.delete(voiced.keys().next().value); voiced.set(k, (PACK ? packed(k) : post('api/say', { who, text }).then(r => r.ok ? r.arrayBuffer() : null)).then(b => b && ac.decodeAudioData(b)).catch(() => null)); } return voiced.get(k);
}

// ── 화면
let bg = { p: 'station', t: 'day', f: [] }, shown;
function show(p, t, f = [], ex) {
  bg = { p, t: t = t === '-' ? LIGHT[slot()] : t, f }; mood(p, t); paint(ex);
}
function paint(ex) {
  const { p, t, f } = bg, name = [...f.map(x => ex && `${p}_${x}_${ex}`), ex && `${p}_${t}_${ex}`, ex && /day|dusk/.test(t) && `${p}_${ex}`, ...f.map(x => `${p}_${x}`), `${p}_${t}`, p].find(n => n && PICS[n]), key = name || [p, t, f].join();
  $('pic').classList.toggle('late', t === 'dusk' && !!name && /^(video|watch|record|map|school$)(?!_dark|_night|_mic)/.test(name)); if (key === shown) return; shown = key; const old = $('pic').querySelector('canvas');
  if (name) { const im = new Image(), put = () => { if (shown !== key) return; old?.remove(); $('pic').style.backgroundImage = `url("${PICS[name]}")`; }; im.onload = im.onerror = put; im.src = PICS[name]; return; }
  old?.remove(); $('pic').style.backgroundImage = 'none';
  PLACE.train = f.includes('train'); PLACE.fixed = f.includes('fixed');
  const src = place(PLACE[p] ? p : 'crossing', t === 'dark' ? 'night' : t), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); $('pic').prepend(c);
}
function head(where = '') { const w = S.day > 22 ? '아침 여섯 시 반' : HOUR[slot()] || { '!시작': '낮 두 시', '!이발소': '아침 열 시', '!소문아침': '아침 열 시', '!바다': '아침 열 시' }[slot()] || '저녁 일곱 시'; $('when').textContent = `8월 ${S.day}일 ${'일월화수목금토'[(S.day - 14) % 7]}요일 ${w}`; $('where').textContent = where; }
function text(who, t) { $('nm').textContent = SHOWN[who] || who || ''; $('say').className = who ? '' : 'n'; $('say').textContent = t; }
function menu(items, col) { // [글, 값, 작은 글] 가운데 하나를 고르게 한다
  $('act').className = col ? 'col' : ''; return new Promise(r => $('act').replaceChildren(...items.map(([t, v, sub]) => { const b = el('button', t); if (sub) b.append(el('small', sub)); b.onclick = e => { e.stopPropagation(); $('act').replaceChildren(); audio(); r(v); }; return b; })));
}
function say(l) {
  const named = S.v['hk.name']; let { who, t } = l; if (l.b && named) t = l.b; if (who === '점원' && named) who = '하경';
  if (!who && named) t = t.replaceAll('소리사 점원', '하경').replaceAll('점원', '하경');
  t = t.replaceAll('{내일}', S.day === 22 ? '오늘' : '내일'); const f = fill(t);
  return { ...l, who, t: f, dyn: l.dyn || f !== t };
}
const hash = s => { let h = 7; for (const c of s) h = h * 31 + c.charCodeAt() | 0; return h; };
let skip = null;
const next = () => new Promise(r => { skip = r; });
$('box').onclick = $('pic').onclick = () => skip?.();
addEventListener('click', () => { if (ac && ac.state !== 'running') ac.resume(); }, true); // 전화나 다른 소리에 끊긴 뒤 다시 잇는다
addEventListener('keydown', e => { if (skip && !e.repeat && (e.key === 'Enter' || e.key === ' ') && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); skip(); } });
async function line(l, ahead) {
  l = say(l); ahead = ahead && say(ahead); if (l.who) { const own = { video: '미주', watch: '서희', record: '하경' }[bg.p] || WHO[bg.f.find(x => GIRLS.includes(x))]; if (l.ex || l.who === own || (l.who === '점원' && own === '하경')) paint(l.ex); }
  const h = hash((l.who || '') + l.t), old = read.has(h); read.add(h); hush();
  if (fast && old) { text(l.who, l.t); await nap(12); return; } if (fast) setFast(false);
  if (S.two && l.t) { S.two.heard.push(l.who ? `${l.who === '나' ? '현우' : l.who}: ${l.t}` : l.t); if (S.two.heard.length > 40) S.two.heard.splice(0, 20); }
  const own = l.dyn && PACK && l.who && SPEAK[l.who], v = own ? null : voice(l); if (own) try { readOut(SPEAK[l.who], l.t); } catch { } if (!(ahead?.dyn && PACK)) voice(ahead); let live = true, full = false, len = 0;
  const heard = v?.then(b => { if (b) len = b.duration; if (b && live && sound) playBuf(b); });
  let wait = next().then(() => { full = true; }); text(l.who, '');
  for (let i = 1; i <= l.t.length && !full; i++) { text(l.who, l.t.slice(0, i)); await nap(22); }
  text(l.who, l.t + ' ▼'); if (full) wait = next(); window.lines = (window.lines || 0) + 1;
  if (auto) { await heard; const t = Math.max(700 + l.t.length * 55, len * 1000 - l.t.length * 22 + 450); await Promise.race([wait, nap(t).then(() => auto ? 0 : wait)]); } else await wait;
  live = false; skip = null;
}
function setFast(v) { fast = v; $('fst').ariaPressed = v; if (v) skip?.(); }

// ── 장면 돌리기. 'stop'이 돌아오면 그 장면의 나머지 대사는 건너뛴다
async function run(steps) {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.bg) { if (s.bg[1] === 'dawn' && S.day === 22) S.day = 23; const at = S.day === 23 ? '해문역' : { alley: '집 앞 골목', barber: '이발소', hospital: '병원', beach: s.bg[2] === 'photo' ? '건널목' : '해변', home: '집', platform: '해문역' }[s.bg[0]] || PLACES[s.bg[0]]?.[0]; if (at) head(at); show(s.bg[0], s.bg[1], s.bg.slice(2)); }
    else if (s.fx) fx(s.fx);
    else if (s.topic) addTopic(s.topic);
    else if (s.know) know(...s.know);
    else if (s.memo) S.memo[s.memo].push(s.t);
    else if (s.when !== undefined) { if (await run(ok(s.when) ? s.yes : s.no) === 'stop') return 'stop'; }
    else if (s.go) { await scene(s.go); }
    else if (s.game) S.v['g.' + s.game[0]] = await GAME[s.game[0]](+s.game[1]);
    else if (s.duel) await duel(s.duel);
    else if (s.ask) { if (await asked(s.ask) === 'stop') { for (const x of steps.slice(i + 1)) if (x.memo) S.memo[x.memo].push(x.t); else if (x.topic) addTopic(x.topic); return 'stop'; } }
    else if (s.end) { await ending(s.end); return 'stop'; }
    else if (s.pick) { hush(); const c = await menu(s.pick.filter(p => ok(p.when)).map(p => [p.t, p]), true); fx(c.fx); if (await run(c.steps) === 'stop') return 'stop'; }
    else await line(s, steps.slice(i + 1).find(x => x.t && !x.memo));
  }
}
async function scene(id) { const r = await run(T[id].steps); hush(); S.seen[id] = 1; return r; }
const label = t => t.replaceAll('_', ' ');
function note(t) { const n = el('div', t); $('toast').append(n); setTimeout(() => n.remove(), 3800); }
function addTopic(t) { if (S.topics[t]) return; S.topics[t] = 1; note(`이야깃거리: ${label(t)}`); }
function know(who, sl, p) { const k = who + sl; if (S.know[k]) return; S.know[k] = p; clearTimeout(knowT); knowT = setTimeout(() => note('수첩: 만날 수 있는 곳을 적었다'), 60); }
let knowT;
async function asked(who) {
  hush(); const c = await menu([...LIES.map((t, i) => [t, i + 1]), ['사실대로 말한다', 0]], true);
  if (c) { const o = S.v['lie.' + who]; if (o && o !== c) S.v['slip.' + who] = 1; S.v['lie.' + who] = c; const formal = who === 'hk' && !S.v['hk.name']; await line({ who: '나', t: formal ? ['개강할 때까지 있어요.', '금방 올라가요.', '아직 안 정했어요.'][c - 1] : LIES[c - 1] }); return; }
  await scene(confess(who)); return 'stop';
}
const confess = who => who === 'hk' && !S.v['hk.name'] ? '하경모름' : WHO[who] + '고백';

// ── 한 곳에 들르기
const list = Object.values.bind(null, T);
const special = /^(부름|수다|헛걸음|또만남|이야기)/;
function mains(p) {
  const c = list().filter(s => s.place === p && !special.test(s.when) && !S.seen[s.id] && ok(s.when)), rank = s => /소문$/.test(s.id) ? 0 : /되묻기$/.test(s.id) ? 1 : /톱니$|쪽지$/.test(s.id) ? 2 : /[^수다]5$/.test(s.id) ? 3 : 4;
  return c.sort((a, b) => rank(a) - rank(b));
}
const met = who => S.seen[WHO[who] + '1'];
async function visit(p) {
  S.at = p; head(PLACES[p][0]); const here = Object.keys(WHO).filter(w => home(w) === p), who = here.find(w => w !== 'yj') || here[0] || 'off'; show(p, '-', [who]); let m = mains(p), n = 0;
  while (m[0]) { const id = m[0].id; await scene(id); n++; m = mains(p); if (!/되묻기$/.test(id)) break; }
  if (!n && here.some(w => w !== 'yj' && met(w))) { if (T['또' + p] && !S.seen['또' + p]) { await scene('또' + p); n++; } }
  else if (!n && T['빈' + p]) { await scene('빈' + p); if (!here.length && S.free !== S.day + slot()) { S.free = S.day + slot(); await line({ t: '아직 시간이 있다. 다른 데도 들를 수 있다.' }); return false; } }
  if (here.length) await hub(p, here);
  return true;
}
async function hub(p, here) {
  const who = here.find(w => GIRLS.includes(w)); let left = 2, chatted = false;
  const nm = () => who === 'hk' && !S.v['hk.name'] ? '점원' : WHO[who];
  for (; ;) {
    head(PLACES[p][0]); const items = [];
    if (who && met(who) && !S.v[who + '.told'] && !S.seen[confess(who)]) items.push(['군대 간다고 말한다', { sc: 1 }]);
    if (who === 'hk' && !S.v['hk.name'] && S.topics.명단 && left) items.push(['이름을 맞힌다', { nm: 1 }]);
    const chat = who && !chatted && list().find(s => s.place === p && s.when.startsWith('수다') && !S.seen[s.id] && ok(s.when.slice(3)));
    if (left) {
      if (chat) items.push([`${josa(nm(), '과', '와')} 수다를 떤다`, { chat }]);
      for (const w of here) for (const t of Object.keys(S.topics)) { const s = T[`말 ${WHO[w]} ${t}`]; if (s && !S.seen[s.id] && (w === 'yj' || met(w))) items.push([label(t), { s }, `${w === 'hk' ? nm() : WHO[w]}에게 묻는다`]); }
      if (LIVE && who && met(who)) items.push(['하고 싶은 말을 쓴다', { free: 1 }]);
    }
    if (!items.length) { hush(); return; }
    text('', left === 2 ? '무슨 이야기를 할까?' : left ? '이야기를 하나 더 할 수 있다.' : '이제 가야 할 시간이다.');
    items.push(['나온다', { out: 1 }]); show(p, '-', [who || here[0]]);
    const g = await menu(items); if (g.out) { hush(); return; }
    if (g.chat) { await scene(g.chat.id); fx(who + '.love+1'); chatted = true; left--; }
    else if (g.s) { await scene(g.s.id); left--; }
    else if (g.free) { await talk(who); left--; }
    else {
      if (g.sc) await scene(confess(who));
      else { const c = await menu([['김수연', 0], ['오하경', 1], ['정미영', 0], ['다음에 맞힌다', 2]]); if (c === 2) continue; if (c) await scene('하경이름'); else { left--; await line({ who: '점원', t: ['땡. 천오백 원입니다.', '땡. 하나 더 사셔야겠네요.'][S.v.wrong ? 1 : 0] }); S.v.wrong = 1; } }
      const m = mains(p).find(s => /[^수다]5$|소문$|쪽지$/.test(s.id)); if (m && (g.sc || S.v['hk.name'])) await scene(m.id);
    }
  }
}

// ── 자유 대화. 내 컴퓨터에서 대화 프로그램을 켠 판과 링크로 연 판에서 나온다
let ask, reader, pressed = false, waiting = false; // 링크판에서는 클로드가 대답하고 읽는다
if (window.BRAIN && window.claude?.use) {
  claude.use('sample').then(s => { ask = s; LIVE = !!s; }).catch(() => { });
  claude.use('tts').then(t => { reader = t; t?.onSound?.(e => { if (e.on) pressed = true; waiting = e.drawn && !e.on && !pressed; }); }).catch(() => { });
}
const synthy = window.speechSynthesis; let uttered = null, turn = 0, muted = false; synthy?.getVoices();
const TONE = { mj: [1.12, 1.12], sh: [1, .95], hk: [1.06, 1.03], js: [.6, 1.15], mc: [.6, 1.1], man: [.5, 1], old: [.85, .85], yj: [.9, 1.08], mom: [.92, 1] }; // 높이, 빠르기
function unlock() { if (!ask || reader && !waiting || !synthy || !sound) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ko-KR'; synthy.speak(u); } // 아이폰은 손으로 누른 순간에 한 번 불러 두어야 나중에 소리가 난다
function device(who, t) {
  if (!synthy) { note('이 화면에서는 대답을 소리로 읽을 수 없습니다.'); return; }
  const ko = synthy.getVoices().filter(v => /^ko/i.test(v.lang)), u = uttered = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; [u.pitch, u.rate] = TONE[who];
  const v = ko.find(v => /yuna|유나|google|sunhi|heami/i.test(v.name)) || ko.find(v => !/eddy|flo|grand|reed|rocko|sandy|shelley/i.test(v.name)) || ko[0]; if (v) u.voice = v;
  u.onend = () => { if (uttered === u) uttered = null; };
  u.onerror = e => { if (uttered !== u) return; uttered = null; if (!/interrupted|canceled/.test(e.error)) note(`대답을 소리로 읽지 못했습니다. (${e.error})`); }; synthy.resume(); synthy.speak(u);
}
function readOut(who, t) {
  if (!sound || muted) return; const my = ++turn; if (!reader) return device(who, t);
  // 클로드 목소리가 먼저다. 읽어 주기 단추를 아직 안 눌렀거나 읽기에 실패했을 때만 기기 목소리로 읽는다
  if (waiting) return device(who, t);
  reader.speak(t, { voice: { mj: 'glassy', sh: 'airy', hk: 'buttery' }[who] || 'rounded', language: 'ko' }).catch(e => { if (e?.code === 'not_granted' || e?.reason === 'viewer_stopped') muted = true; else if (e?.code !== 'stopped' && my === turn) device(who, t); });
}
async function askWeb(who, nm, st, L, t, signal) {
  text(nm, '...'); let face, last = '';
  const read = raw => { let s = '', e = ''; new BRAIN.ReplyParser(o => { if (o.expr) e = o.expr; s += o.show || ''; }).push(raw); if (e && e !== face) paint(face = e); s = s.replace(/ {2,}/g, ' ').trim(); if (/[가-힣]/.test(s)) text(nm, last = s); };
  const say = [...L.slice(-16), { role: 'user', content: t }].map(m => ({ role: m.role, content: m.content })); say[0].content = BRAIN.systemPrompt(who, st) + '\n\n여기부터 상대가 하는 말이다.\n\n' + say[0].content;
  const r = await ask(say, { signal, cache: false, modelTier: 'default', onText: m => { if (!signal.aborted) read(m.text); } });
  if (signal.aborted) return ''; read(r.text);
  if (last) try { readOut(who, last); } catch { } // 소리가 막혀도 대답은 남는다
  return last;
}
function webErr(e) {
  if (e.code === 'not_granted') { LIVE = false; return '클로드 사용을 허락하지 않아 대화할 수 없습니다. 이야기는 계속할 수 있습니다.'; }
  return e.code === 'rate_limited' ? '클로드 사용량이 찼습니다. 잠시 뒤에 다시 말을 걸어 주세요.' : '대답을 받지 못했습니다. 다시 말을 걸어 주세요.';
}
async function talk(who) {
  const L = S.log[who], nm = who === 'hk' && !S.v['hk.name'] ? '점원' : WHO[who], st = { who, day: S.day, told: !!S.v[who + '.told'], named: !!S.v['hk.name'], memo: S.memo[who].slice(-10) };
  let ctl;
  for (let i = 0; i < 12; i++) {
    const t = await new Promise(r => {
      const f = el('form'), x = el('input'), b = el('button', '말한다'), out = el('button', '그만 이야기한다'); out.type = 'button'; x.maxLength = 200; x.placeholder = '하고 싶은 말을 쓴다'; x.setAttribute('aria-label', '할 말'); x.autocomplete = 'off'; f.append(x, b);
      f.onsubmit = e => { e.preventDefault(); if (x.value.trim()) { audio(); unlock(); r(x.value.trim()); } }; out.onclick = () => r(''); $('act').className = ''; $('act').replaceChildren(f, out); if (matchMedia('(hover:hover)').matches) x.focus();
    });
    ctl?.abort(); hush(); $('act').replaceChildren(); if (!t) return;
    ctl = new AbortController(); text('나', t); let got = '', err = '';
    try {
      if (ask) got = await askWeb(who, nm, st, L, t, ctl.signal); else {
      const r = await post('api/chat', { ...st, history: L.slice(-16), text: t, voice: sound }, ctl.signal); if (!r.ok) throw Error('대화 프로그램이 대답하지 않습니다.');
      const rd = r.body.getReader(), dec = new TextDecoder; let buf = '', fin = false;
      const eat = async stop => { for (; ;) { const { value, done } = await rd.read(); if (done) return; buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); for (const l of ls) { const m = JSON.parse(l); if (m.t === 'text') { got += m.v; text(nm, got.trimStart()); } else if (m.t === 'expr') paint(m.v); else if (m.t === 'audio') pcm(m.v, m.rate); else if (m.t === 'err') err = m.v; else if (m.t === 'textend') fin = true; } if (fin && stop) return; } };
      await eat(true); if (got.trim()) eat(false).catch(() => { });
      }
    } catch (e) { if (ctl.signal.aborted) return; err = ask ? webErr(e) : e.message === 'Failed to fetch' ? '대화 프로그램이 꺼져 있습니다. 실행 창을 확인해 주세요.' : e.message; }
    if (err) note(err); if (got.trim()) { L.push({ role: 'user', content: t }, { role: 'assistant', content: got.trim() }); if (L.length > 60) L.splice(0, 20); } else { text('', '못 들은 것 같다.'); if (!LIVE) return; }
  }
}

// ── 하루
async function pickPlace() {
  show('map', LIGHT[slot()]); head(); text('', S.day === 22 ? '내일 아침에 기차를 탄다. 어디로 갈까?' : '어디로 갈까?'); $('act').replaceChildren(); const m = $('map'); m.hidden = false;
  return new Promise(r => m.replaceChildren(...Object.entries(PLACES).map(([k, [n, x, y]]) => {
    const b = el('button', n), who = Object.keys(WHO).filter(w => S.know[w + slot()] && home(w) === k).map(w => w === 'hk' && !S.v['hk.name'] ? '점원' : WHO[w]);
    if (who.length) b.append(el('small', who.join(', '))); b.style.cssText = `left:${x}%;top:${y}%`; b.onclick = e => { e.stopPropagation(); audio(); m.hidden = true; r(k); }; return b;
  })));
}
async function play() {
  $('card').hidden = true; $('book').hidden = false; busy = true;
  for (; ;) {
    const s = slot(); S.at = ''; save(); setBook();
    if (s === '끝') { await last(); return; }
    if (s[0] === '!') { head(); await scene(s.slice(1)); }
    else if (s === '밤') { head('집'); await scene('밤' + S.day); S.day++; S.step = 0; continue; }
    else while (!await visit(await pickPlace()));
    S.step++;
  }
}
async function last() {
  const c = [['mj', '방파제로 간다', '끝미주'], ['sh', '해문역으로 간다', '끝서희'], ['hk', '소리사로 간다', '끝하경']].filter(x => S.v[x[0] + '.date']);
  text('', '어디로 갈까?'); const id = await menu([...c.map(x => [x[1], x[2], WHO[x[0]]]), ['집에서 짐을 싼다', '끝혼자']], true); await scene(id);
}

// ── 수첩
function setBook() {
  const b = $('notes'), rows = []; const h = t => rows.push(el('h2', t)), p = t => rows.push(el('p', t));
  if (S.two) { bookTwo(h, p); b.replaceChildren(...rows); return; }
  h('언제 올라가냐고 물었을 때 한 말'); let any = 0;
  for (const w of GIRLS) { const n = w === 'hk' && !S.v['hk.name'] ? '소리사 점원' : WHO[w]; if (S.v[w + '.told']) p(`${n}: ${S.v[w + '.told'] === 2 ? '남한테 듣고 알게 됐다' : '군대 간다고 말했다'}`); else if (S.v['lie.' + w]) p(`${n}: ${LIES[S.v['lie.' + w] - 1]}`); else continue; any = 1; } if (!any) p('아직 없다.');
  h('어디 가면 만날까'); const k = Object.keys(WHO).map(w => [w, ['낮', '오후', '저녁'].filter(s => S.know[w + s]).map(s => `${s} ${PLACES[home(w, s)]?.[0] || '안 보인다'}`)]).filter(x => x[1].length); k.forEach(([w, x]) => p(`${w === 'hk' && !S.v['hk.name'] ? '점원' : WHO[w]}: ${x.join(', ')}`));
  h('이야깃거리'); p(Object.keys(S.topics).map(label).join(', ') || '아직 없다.');
  if (S.day >= 18 && S.v['sh.told'] !== undefined && S.topics.톱니 && !S.topics.톱니바퀴) p('역 시계와 똑같은 시계가 하나 더 있다고 했다. 동네 사람한테 물어보자.');
  const d = GIRLS.filter(w => S.v[w + '.date']); if (d.length) { h('22일 저녁 일곱 시'); d.forEach(w => p(`${WHO[w]}: ${{ mj: '방파제', sh: '해문역', hk: '소리사' }[w]}`)); }
  h('기차'); p('23일 화요일 아침 여섯 시 사십 분'); b.replaceChildren(...rows);
}
$('book').onclick = e => { e.stopPropagation(); setBook(); const n = $('notes'); n.hidden = !n.hidden; $('book').ariaPressed = !n.hidden; };
$('notes').onclick = e => { e.stopPropagation(); $('book').click(); };

// ── 결말과 첫 화면
const ALL = [['반납일 1996년 10월 22일', '22일 저녁, 방파제'], ['여섯 시 사십 분까지 십이 분', '22일 저녁, 해문역'], ['뒷문 옆자리 손님', '22일 저녁, 소리사'], ['논산까지 둘이서', '22일 저녁, 아무 데도 가지 않는다']];
async function ending(t) {
  hush(); const got = store.get(ENDS) || [], first = !got.includes(t); if (first) got.push(t); store.set(ENDS, got); const s = S; save(); store.set(KEY, null);
  const count = n => { const a = list().filter(x => (x.id.startsWith(n) || x.id === '정전' + n || x.id.startsWith(`말 ${n}`)) && !/소문|고백|모름|되묻기/.test(x.id)); return `${n} 이야기 ${a.filter(x => s.seen[x.id]).length} / ${a.length}`; };
  await title(t, [], ['미주', '서희', '하경', '종수'].map(count).join(', ') + '\n');
}
async function title(h = '', ps = ['1994년 8월, 입대까지 아홉 밤'], tale = '') {
  busy = false; setFast(false); $('book').hidden = true; $('notes').hidden = true; $('map').hidden = true; const c = $('card'), got = store.get(ENDS) || []; c.hidden = false; c.className = 'front'; const kids = [el('h1', h || '해문의 열흘'), ...ps.map(p => el('p', p))];
  if (got.length) { const no = ALL.filter(([t]) => !got.includes(t)); text('', `${tale}본 결말 ${got.length} / 4: ${got.join(', ')}\n${no.length ? '아직 못 본 결말: ' + no.map(x => x[1]).join(' / ') : '결말 네 가지를 모두 봤다.'}`); } else text('', '');
  c.replaceChildren(...kids); const old = store.get(KEY), two = !PACK || window.BRAIN, old2 = two && store.get(TWO), v = await menu([...(old2 ? [['채팅판 이어서 한다', 3]] : []), ...(two ? [['채팅판을 처음부터 한다', 2, '17일과 18일, 15분쯤. 직접 친 말이 소문이 된다']] : []), ...(old ? [['이어서 한다', 1]] : []), ['처음부터 한다', 0]]); if (v > 1) return startTwo(v === 3 && old2); S = v ? old : fresh(); await play();
}
const toggle = (id, fn) => { $(id).onclick = e => { e.stopPropagation(); audio(); $(id).ariaPressed = fn(); }; };
toggle('snd', () => { sound = !sound; muted = false; if (!sound) hush(); return sound; });
toggle('mus', () => { music = !music; mood(); return music; });
toggle('aut', () => { auto = !auto; if (auto) skip?.(); return auto; });
$('fst').onclick = e => { e.stopPropagation(); setFast(!fast); };
S = fresh();
const FILES = ['1_큰줄기', '2_미주', '3_서희', '4_하경', '5_밤과종수', '6_동네', '7_나들이', '8_이틀'];
const ready = PACK ? [Promise.resolve(PACK.txt)] : [Promise.all(FILES.map(f => fetch(`대본/${f}.txt`).then(r => r.text()))).then(a => a.join('\n')), fetch('api/cast').then(r => { LIVE = r.ok; }).catch(() => { }), fetch('그림/목록.json').then(r => r.json()).then(a => a.forEach(n => { PICS[n] = `그림/${n}.webp`; }))];
Promise.all([...ready, document.fonts.load('20px G', '해문').catch(() => { })]).then(([t]) => { parse(t); show('title', 'dusk'); title(); if (location.protocol !== 'file:') (async () => { for (const u of Object.values(PICS)) if (!u.startsWith('data:')) await new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = u; }); })(); });
