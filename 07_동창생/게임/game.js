'use strict';
const $ = i => document.getElementById(i), nap = t => new Promise(r => setTimeout(r, t)), main = document.querySelector('main');
const store = { get(k) { try { return JSON.parse(localStorage[k]); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage[k] = JSON.stringify(v); } catch { } } };
const el = (tag, t, c) => { const e = document.createElement(tag); if (t != null) e.textContent = t; if (c) e.className = c; return e; };
const PACK = window.PACK, KEY = 'dongchang.save';
const KO = { yj: '유진', ja: '정아', sr: '소라', es: '은실', ym: '윤미', kh: '선생님', sj: '수진', hr: '혜란', eh: '은하수', ms: '미숙', mr: '미란', ns: '남순', wm: '미령', bk: '보경', bc: '병철' }, IDS = Object.keys(KO).slice(0, 14);
const FULL = { yj: '장유진', ja: '나정아', sr: '문소라', es: '오은실', ym: '최윤미', kh: '한경희 선생님', sj: '간호사 백수진', hr: '정류장의 말 없는 여자', eh: '가수 은하수', ms: '은행원 임미숙', mr: '운전학원 강사', ns: '고남순 순경', wm: '만리장성 왕미령', bk: '선녀보살 천보경' };
const SHOWN = { 혜란: '114 안내원', 미란: '운전학원 강사' };
const WHEN = { yj: '정류장, 아침 열 시쯤', ja: '강변지구 주유소, 아홉 시부터 다섯 시', sr: '책 대여점, 두 시부터 열한 시', es: '역 앞 커피숍, 한 시부터 일곱 시', ym: '커피숍, 세 시쯤', kh: '학교 앞, 아홉 시부터 한 시', sj: '장내과, 다섯 시부터', hr: '정류장, 아침 아홉 시 반쯤', eh: '나이트 황금마차, 아홉 시부터', ms: '청연은행, 평일 아홉 시 반부터 네 시 반. 토요일은 한 시 반까지', mr: '운전학원 앞, 열 시부터 여섯 시', ns: '파출소 앞, 아홉 시부터 여섯 시', wm: '열한 시부터 여덟 시까지 배달을 다닌다', bk: '역 앞 점집, 열두 시부터 여섯 시', eh2: '세탁소 앞, 네 시쯤 반짝이 옷을 찾으러 온다' };
const H = (h, m = 0) => h * 60 + m;
// 언제 어디에 있나: 사람, 시작, 끝, 건물 이름이나 [칸], 자리 이름(대본 조건), 날짜
const WHERE = [
  ['hr', H(9, 25), H(9, 58), [11, 9]], ['yj', H(9, 55), H(10, 50), [9, 9]], ['ja', H(9) - 20, H(17), [37, 11]], ['kh', H(9), H(13), [13, 22]], ['ns', H(9) - 60, H(18), [16, 13], 'hello'], ['mr', H(10), H(18), [43, 7]], ['es', H(10, 30), H(11), [6, 17], 'market', 11], ['eh', H(15, 50), H(16, 45), [3, 17], 'laundry'],
  ['sr', H(14), H(23), '대여점'], ['es', H(13), H(19), '커피숍', 'cafe'], ['ym', H(15), H(16, 20), '커피숍'], ['sj', H(17), H(22, 30), '장내과'], ['bk', H(12), H(18), '점집'], ['eh', H(20, 50), H(23), '나이트', 'club'], ['ms', H(9, 30), H(16, 30), '은행'], ['bc', H(18), H(19), [18, 7]],
];
const EXTRA = [['gran', H(8), H(18), [8, 17], '시장'], ['kid', H(9), H(17), [18, 23], '학교'], ['man', H(18, 30), H(22), [3, 13], '평상']]; // 이름 없는 사람들
const PLACE = { 역: '역', 세탁소: '세탁', 만리장성: '만리', 전화국: '전화국', 목욕탕: '목욕탕', 아파트1: '아파트' };
const DOOR = { 은실집: '대문이 닫혀 있다. 마당에 빈 박스가 여러 개 쌓여 있다.', 빌라1: '모르는 집이다.', 빌라2: '모르는 집이다.', 빌라3: '모르는 집이다. 개가 짖는다.', 아파트2: '모르는 사람 집에 들어갈 수는 없다.', 아파트3: '모르는 사람 집에 들어갈 수는 없다.', 학교: '방학이라 문이 잠겨 있다.', 시장: '', 파출소: '제 발로 들어가고 싶지는 않다.', 주유소: '', 운전학원: '안에서 누가 소리를 지른다. 상담은 월요일부터라고 적혀 있다.' };
let S, T = {}, LOOK = {}, sound = true, music = true, auto = false, mode = 'map', cam = null, guest = null, running = false;
const fresh = () => ({ day: 10, min: H(8), x: 2, y: 13, won: 30000, bank: 720000, v: {}, seen: {}, met: {}, know: {}, memo: [], pr: {}, like: {}, look: {}, night: { kind: 0, who: '' }, todays: [], pass: 0, days: {} });
const save = () => store.set(KEY, S);

// ── 대본 읽기
function parse(txt) {
  let st = null, look = null;
  for (const raw of txt.split('\n')) {
    const l = raw.trim(), ind = raw.length - raw.trimStart().length; if (!l || l[0] === '#') continue;
    if (l.startsWith('::')) { const [who, box, name] = l.slice(2).split('|').map(x => x.trim()); look = { who, box: box.split(' ').map(Number), name, steps: [] }; (LOOK[who] ??= []).push(look); st = [{ ind: 0, to: look.steps }]; continue; }
    if (l.startsWith('==')) { const [id, who = '', when = ''] = l.slice(2).split('|').map(x => x.trim()); if (T[id]) throw Error('장면 이름이 겹친다: ' + id); T[id] = { id, who, when, steps: [] }; st = [{ ind: 0, to: T[id].steps }]; continue; }
    const f = st.at(-1);
    if (l === '---') { f.pick = null; continue; } if (l === '}{') { f.to = f.no; f.pick = null; continue; } if (l === '}}') { st.pop(); continue; }
    const deep = f.pick && ind > f.ind, to = deep ? f.cur : f.to;
    if (!deep && l[0] === '*') { const [t, fx = '', when = ''] = l.slice(1).split('|').map(x => x.trim()); if (!f.pick) to.push({ pick: f.pick = [] }); f.pick.push({ t, fx, when, steps: f.cur = [] }); continue; }
    if (!deep) f.pick = null;
    if (l.startsWith('{{')) { const s = { when: l.slice(2).trim(), yes: [], no: [] }; to.push(s); st.push({ ind, to: s.yes, no: s.no }); continue; }
    const r = l.slice(1).trim(), m = /^([가-힣]+(?: [가-힣]+)?): (.*)/.exec(l);
    if (l[0] === '@') to.push({ show: r }); else if (l[0] === '!') to.push({ fx: r }); else if (l[0] === '+') to.push({ add: +r }); else if (l[0] === '$') to.push({ won: +r }); else if (l[0] === '&') to.push({ know: r.split(/[ &]+/) }); else if (l[0] === '~') to.push({ memo: r }); else if (l === '^') to.push({ out: 1 });
    else to.push(m ? { who: m[1], t: m[2] } : { t: l });
  }
}
// ── 값과 조건
let ctx = '';
function val(k) { const [a, b] = k.split('.'); if (k === 'day') return S.day; if (a === 'met') return S.met[b] ? 1 : 0; if (a === 'n') return S.night[b]; if (k === 'won') return S.won; if (/^(cafe|market|club|laundry|hello|pass)$/.test(k)) return ctx === k ? 1 : 0; return S.v[k] || 0; }
const ok = c => !c || c.split(' ').every(w => { const m = /^(!?)([^<>=]+)(?:(>=|<|=)(\w+))?$/.exec(w), x = val(m[2]); return m[3] ? (m[3] === '=' ? String(x) === m[4] : m[3] === '<' ? x < +m[4] : x >= +m[4]) : m[1] ? !x : !!x; });
const fx = s => s.split(' ').filter(Boolean).forEach(w => { const m = /^([\w.]+)([=+-])(\d+)$/.exec(w); if (!m) throw Error('값 바꾸기를 못 읽었다: ' + w); if (IDS.includes(m[1])) S.like[m[1]] = (S.like[m[1]] || 0) + (m[2] === '-' ? -1 : 1) * m[3]; else S.v[m[1]] = m[2] === '=' ? +m[3] : (S.v[m[1]] || 0) + (m[2] === '-' ? -1 : 1) * m[3]; });
const clock = (t = S.min) => { t = t | 0; const h = t / 60 | 0, m = t % 60; return `${h < 12 ? '오전' : '오후'} ${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`; };
function head() { $('when').textContent = `8월 ${S.day}일 ${'토일월화'[S.day - 10] || '일'}요일 ${clock()}`; $('won').textContent = `지갑 ${S.won.toLocaleString()}원`; }
const pass = m => { S.min += m; head(); };
function note(t) { const n = el('div', t); $('toast').append(n); setTimeout(() => n.remove(), 3600); }
let kq = []; function know(id) { if (S.know[id]) return; S.know[id] = 1; kq.push(id === 'eh2' ? '세탁소의 반짝이 옷' : id === 'hr' ? '말 없는 여자' : KO[id]); if (kq.length === 1) setTimeout(() => { note('수첩에 적었다: ' + kq.join(', ')); kq = []; }, 80); }
function memo(t) { if (!S.memo.includes(t)) { S.memo.push(t); note('수첩에 쪽지를 적었다'); } }

// ── 소리
let ac, vol, nodes = []; const packs = {}, voiced = new Map();
const spoken = t => t.replace(/\([^)]*\)/g, '').replace(/^\.\.\./, '').trim();
function audio() { if (!ac) { ac = new AudioContext(); vol = ac.createGain(); vol.gain.value = 1.8; vol.connect(ac.destination); } ac.resume(); bgm(); }
function hush() { nodes.forEach(n => { try { n.stop(); } catch { } }); nodes = []; }
async function packed(k) { let v = PACK?.voice[k]; if (typeof v === 'number') { const n = v; packs[n] ??= fetch(`voice/${n}.json`).then(r => r.json()); try { v = (await packs[n])[k]; } catch { delete packs[n]; return null; } } return v ? Uint8Array.from(atob(v), c => c.charCodeAt(0)).buffer : null; }
function voice(l) { if (!ac || !sound || !l?.who || l.who === '기태') return null; const k = l.who + '|' + spoken(l.t); if (!voiced.has(k)) { if (voiced.size > 40) voiced.delete(voiced.keys().next().value); voiced.set(k, packed(k).then(b => b && ac.decodeAudioData(b)).catch(() => null)); } return voiced.get(k); }
function play(b) { const q = ac.createBufferSource(); q.buffer = b; q.connect(vol); q.start(); nodes.push(q); }
addEventListener('click', () => { if (ac && ac.state !== 'running') ac.resume(); }, true);

// ── 화면
const pics = { get(k) { return PACK ? PACK.pics[k] : `그림/${k}.webp`; } };
function setMode(m) { mode = m; main.className = m; if (m !== 'map') $('act').replaceChildren(); if (m === 'map') { $('pic').hidden = true; $('pc').hidden = true; } size(); }
function show(w, id) { const a = w.split(' '); if (a[0] === '그림') { const k = a[1] || id; const u = pics.get(k); if ($('pic').dataset.k !== k) { $('pic').style.backgroundImage = `url("${u}")`; $('pic').dataset.k = k; } $('pic').hidden = false; } else $('pic').hidden = true; }
function text(who, t) { $('nm').textContent = who ? SHOWN[who] || who : ''; $('say').className = who ? '' : 'n'; $('say').textContent = t; $('box').scrollTop = 1e6; }
function menu(items, col) { return new Promise(r => { $('act').className = col ? 'col' : ''; $('act').replaceChildren(...items.map(([t, v, sub]) => { const b = el('button', t); if (sub) b.append(el('small', sub)); b.onclick = e => { e.stopPropagation(); audio(); $('act').replaceChildren(); r(v); }; return b; })); }); }
let skip = null; const next = () => new Promise(r => { skip = r; });
$('box').onclick = () => skip?.();
addEventListener('keydown', e => { if (skip && !e.repeat && (e.key === 'Enter' || e.key === ' ') && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); skip(); } });
async function line(l, ahead) {
  hush(); let live = true, full = false, len = 0; const v = voice(l); voice(ahead); const heard = v?.then(b => { if (b && live && sound) { play(b); len = b.duration; } });
  let wait = next().then(() => { full = true; }); text(l.who, '');
  for (let i = 1; i <= l.t.length && !full; i++) { text(l.who, l.t.slice(0, i)); await nap(20); }
  text(l.who, l.t + ' ▼'); if (full) wait = next();
  if (auto) { await heard; const t = Math.max(700 + l.t.length * 55, len * 1000 - l.t.length * 20 + 450); await Promise.race([wait, nap(t).then(() => auto ? 0 : wait)]); } else await wait;
  live = false; skip = null;
}
// ── 장면 돌리기. 'out'이 돌아오면 만남이 끝난다
async function run(steps, id) {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.show) show(s.show, id); else if (s.fx) fx(s.fx); else if (s.add) pass(s.add); else if (s.won) { S.won = Math.max(0, S.won + s.won); head(); } else if (s.know) s.know.filter(Boolean).forEach(know); else if (s.memo) memo(s.memo); else if (s.out) return 'out';
    else if (s.when !== undefined) { if (await run(ok(s.when) ? s.yes : s.no, id) === 'out') return 'out'; }
    else if (s.pick) { hush(); const c = await menu(s.pick.filter(p => ok(p.when)).map(p => [p.t, p]), true); fx(c.fx); if (await run(c.steps, id) === 'out') return 'out'; }
    else await line(s, steps.slice(i + 1).find(x => x.t));
  }
}
async function scene(id, who) { S.seen[id] = S.day; const r = await run(T[id].steps, who || T[id].who); hush(); return r; }

// ── 사람
const isOpen = w => { const [id, a, b, p, , d] = w; if (d && d !== S.day) return false; if (id === 'es' && w[4] === 'market' && S.v.chick) return false; let end = b; if (id === 'ms') { if (S.day === 11) return false; if (S.day === 10) end = H(13, 30); } if (S.v['gone.' + id] === S.day) return false; return S.min >= a && S.min < end; };
const here = p => WHERE.filter(w => w[3] === p && isOpen(w));
const list = pre => Object.keys(T).filter(k => k.startsWith(pre)).sort();
function first(id) { return Object.values(T).find(s => s.who === id && ok(s.when) && (/또$/.test(s.id) ? S.seen[s.id] !== S.day : !S.seen[s.id]) && !(/^(병철)/.test(s.id))); }
async function meet(w) {
  const [id, , , p, c = ''] = w; running = true; ctx = c; setMode('talk'); guest = null; $('pic').hidden = true;
  if (typeof p === 'string') { const d = B[p][9]; guest = { id, x: d[0] + .9, y: d[1] + .1 }; cam = { x: d[0], y: d[1] }; }
  const pic = !['cafe', 'laundry'].includes(c); if (pic) show('그림 ' + id);
  const s = first(id); let r; const was = S.met[id];
  if (s) { r = await scene(s.id, id); pass(10); } else text('', `${KO[id]}${/[아라]$/.test(KO[id]) ? '가' : (KO[id].charCodeAt(KO[id].length - 1) - 44032) % 28 ? '이' : '가'} 기태를 본다.`);
  S.met[id] = S.met[id] || S.day; know(id); if (S.day === 11 && id === 'yj') S.v.y11 = 1; S.todays.push(id);
  if (!was) note(`만난 사람 ${Object.keys(S.met).length}명 / 열네 명`);
  if (r !== 'out') await hub(id, w, pic); else if (id !== 'kh') S.v['gone.' + id] = S.day;
  done();
}
function done() { hush(); ctx = ''; guest = null; cam = null; running = false; $('act').replaceChildren(); setMode('map'); mapBar(); save(); }
async function hub(id, w, pic) {
  for (; ;) {
    if (!isOpen(w)) { await line({ t: { hr: '여자가 시계를 본다. 고개를 숙이고 전화국 쪽으로 걸어간다.', yj: '유진이가 시계를 본다. 버스를 안 타고 강변 쪽으로 걸어간다.', es: '은실이가 앞치마를 벗는다. 갈 시간이다.' }[id] || '갈 시간이 됐다.' }); return; }
    const talk = list(`말 ${id} `).find(k => !S.seen[k]), it = [];
    if (talk) it.push(['말한다', 'talk']); if (pic) it.push(['살펴본다', 'look']); it.push(['예쁘다고 한다', 'pretty']);
    if (id === 'sr' && !S.v.books && S.won >= 900) it.push(['만화책을 빌린다', 'book']); if (id === 'ms') it.push(['돈을 찾는다', 'cash']); if (id === 'bk' && S.won >= 3000) it.push(['복채를 낸다', 'luck', '삼천 원']);
    it.push(['그만 간다', '']); const c = await menu(it); if (!c) return;
    if (c === 'talk') { if (await scene(talk, id) === 'out') return; pass(10); }
    if (c === 'pretty') { const a = list(`예쁘다 ${id} `), n = S.pr[id] = (S.pr[id] || 0) + 1; await scene(a[Math.min(n, a.length) - 1], id); pass(5); S.v.said = (S.v.said || 0) + 1; }
    if (c === 'look') await look(id);
    if (c === 'book') { const p = T.소라1.steps.find(s => s.pick).pick[0]; fx(p.fx); await run(p.steps, id); pass(10); }
    if (c === 'cash') { const n = await menu([['만 원', 10000], ['오만 원', 50000], ['십만 원', 100000], ['안 찾는다', 0]]); if (n && S.bank >= n) { S.bank -= n; S.won += n; head(); const m = Math.round(S.bank / 10000); await line({ who: '미숙', t: `잔액이 ${m}만 원 남으셨네요!` }); await line({ t: '사람들이 또 돌아본다.' }); pass(5); } }
    if (c === 'luck') { S.won -= 3000; head(); const m = Object.keys(S.met); for (const k of m.sort((a, b) => S.met[b] - S.met[a]).slice(0, 5)) await scene(`점 ${k} ${(S.like[k] || 0) >= 2 ? 1 : 0}`, id); await line({ who: '보경', t: '오늘은 여기까지. 신도 쉬셔야 돼.' }); pass(15); }
    save();
  }
}
function look(id) {
  return new Promise(done => {
    const P = $('pic'), spots = LOOK[id] || []; let busy = false;
    const dots = () => P.replaceChildren(...spots.map(s => { const e = el('i'); e.style.left = s.box[0] + s.box[2] / 2 + '%'; e.style.top = s.box[1] + s.box[3] / 2 + '%'; if (S.look[id + s.name]) e.className = 'old'; return e; }));
    const bar = () => { text('', '그림에서 보고 싶은 데를 누른다.'); menu([['그만 본다', 1]]).then(() => { P.onclick = null; P.replaceChildren(); done(); }); };
    P.onclick = async e => { if (busy) return; const r = P.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100; const s = spots.filter(({ box: b }) => x > b[0] - 2 && x < b[0] + b[2] + 2 && y > b[1] - 2 && y < b[1] + b[3] + 2).sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0]; if (!s) return; busy = true; P.replaceChildren(); $('act').replaceChildren(); S.look[id + s.name] = 1; await run(s.steps, id); hush(); pass(2); busy = false; dots(); bar(); };
    dots(); bar();
  });
}

// ── 걸어 다니기
let path = [], goal = null, pos = { x: 2, y: 13 }, face = 0, stepN = 0, wmT = 0;
const WMP = [[16, 8], [12, 8], [12, 17], [5, 17], [12, 17], [24, 17], [24, 8], [36, 8], [38, 8], [38, 17], [38, 8], [24, 8]]; let wm = { x: 16, y: 8, i: 0, f: 0 };
const wmOut = () => S.min >= H(11) && S.min < H(20) && S.v['gone.wm'] !== S.day;
let cv = $('town'), g2 = cv.getContext('2d'), ground, Z = 1;
function size() { const r = $('view').getBoundingClientRect(); Z = r.width > 700 ? 1.75 : 1.15; const w = Math.max(1, Math.round(r.width / Z)), h = Math.max(1, Math.round(r.height / Z)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
new ResizeObserver(size).observe($('view'));
function camera() { const c = cam || pos, [a, b] = iso(c.x + .5, c.y + .5); return [Math.round(cv.width / 2 - a), Math.round(cv.height * (mode === 'talk' ? .62 : .54) - b)]; }
const tag = (t, x, y, c = '#fffaf0', bgc = '#101735e0') => { g2.font = '10px G'; const w = Math.ceil(g2.measureText(t).width) + 8; g2.fillStyle = bgc; g2.fillRect(x - w / 2 | 0, y - 12, w, 14); g2.fillStyle = c; g2.textAlign = 'center'; g2.fillText(t, x, y - 2); };
const TUFT = []; for (let y = -18; y < 44; y += 2) for (let x = -18; x < 64; x += 2) if ((x < -1 || y < -1 || x > MW || y > MH) && rnd(x, y) > .42 && ![12, 13, 24, 25, 28, 29, 30, 31, 32, 33, 38, 39].some(q => Math.abs(q - x) < 1.6) && ![7, 8, 17, 18].some(q => Math.abs(q - y) < 1.6)) TUFT.push([x + rnd(x, 1), y + rnd(1, y), '나무']); TUFT.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
function draw(t) {
  const strip = (a, b, h, c, from = -40) => { const [cx, cy] = camera(), p = h ? [[-40, a], [90, a], [90, b], [-40, b]] : [[a, from], [b, from], [b, 80], [a, 80]]; g2.fillStyle = c; g2.beginPath(); for (const [x, y] of p) { const [m, n] = iso(x, y); g2.lineTo(m + cx, n + cy); } g2.fill(); };
  const night = S.min >= H(19, 15) || S.min < H(6), dusk = !night && S.min >= H(18), [cx, cy] = camera(), W = cv.width, HH = cv.height; g2.imageSmoothingEnabled = false; g2.fillStyle = '#76a550'; g2.fillRect(0, 0, W, HH); strip(28, 33, 0, '#4d8cbd'); strip(12, 14, 0, '#87888f'); strip(24, 26, 0, '#87888f'); strip(38, 40, 0, '#87888f'); strip(7, 9, 1, '#87888f'); strip(17, 19, 1, '#87888f'); strip(28, 33, 0, '#4d8cbd', 19); for (const [x, y, k] of TUFT) { const [a, b] = iso(x, y); if (a + cx > -40 && a + cx < W + 40 && b + cy > -10 && b + cy < HH + 60) g2.drawImage(propSprite(k, false), a + cx - 55, b + cy - 74); } g2.drawImage(ground, cx - OX, cy - OY);
  if (night) { g2.globalCompositeOperation = 'multiply'; g2.fillStyle = '#7a84c4'; g2.fillRect(0, 0, W, HH); g2.globalCompositeOperation = 'source-over'; }
  const L = [], me = pos.x + pos.y + 1, [mx, my] = iso(pos.x + .5, pos.y + .5);
  for (const k in B) { const b = B[k], [x, y] = iso(b[1], b[2]), s = sprite(k, night), X = x + cx - s.ox, Y = y + cy - s.oy; if (X > W || Y > HH || X + s.c.width < 0 || Y + s.c.height < 0) continue; const z = b[1] + b[3] + b[2] + b[4] - 1.1, sx = mx + cx, sy = my + cy, hide = b[1] >= pos.x - .2 && b[2] >= pos.y - .2 || b[1] + b[3] > pos.x + .6 && b[2] + b[4] > pos.y + .6 && z > me, over = hide && sx > X + 8 && sx < X + s.c.width - 8 && sy - 14 > Y + 20 && sy - 14 < Y + s.c.height; L.push([z, () => { g2.globalAlpha = over ? .42 : 1; g2.drawImage(s.c, X, Y); g2.globalAlpha = 1; }]); }
  for (const [k, x, y] of PROPS) { const [a, b] = iso(x + .5, y + .5); if (a + cx < -60 || a + cx > W + 60 || b + cy < -10 || b + cy > HH + 80) continue; L.push([x + y + 1, () => g2.drawImage(propSprite(k, night), a + cx - 55, b + cy - 74)]); }
  const tags = [], man = (id, x, y, f = 0, l = false, name) => { const [a, b] = iso(x + .5, y + .5); L.push([x + y + 1.02, () => g2.drawImage(folk(id, f, l, night), Math.round(a + cx - 20), Math.round(b + cy - 40))]); if (name) tags.push([name, a + cx, b + cy - 42]); }, idle = t / 500 | 0;
  for (const w of WHERE) if (isOpen(w)) { const n = S.met[w[0]] || S.know[w[0]] || S.v.all ? KO[w[0]] : '?'; if (typeof w[3] !== 'string') man(w[0], w[3][0], w[3][1], (idle + w[1]) % 4 === 0 ? 1 : 0, w[3][0] % 2 > 0, n === '혜란' ? '말 없는 여자' : n); else if (S.know[w[0]] || S.v.all) { const d = B[w[3]][9], [a, b] = iso(d[0] + .5, d[1] - .4); const same = tags.find(q => q[3] === w[3]); if (same) same[0] += ', ' + n; else tags.push([n, a + cx, b + cy - B[w[3]][5] - 12, w[3]]); } }
  for (const [k, a, b, p] of EXTRA) if (S.min >= a && S.min < b) man(k, p[0], p[1], (idle + a) % 5 === 0 ? 1 : 0);
  if (wmOut()) man('wm', wm.x, wm.y, 0, wm.f, S.met.wm || S.v.all ? '미령' : ''); if (guest) man(guest.id, guest.x, guest.y, 0, true);
  man('gt', pos.x, pos.y, path.length ? (t / 110 | 0) % 4 : 0, face);
  L.sort((a, b) => a[0] - b[0]).forEach(x => x[1]());
  if (dusk) { g2.globalCompositeOperation = 'multiply'; g2.fillStyle = '#ffcf9e'; g2.fillRect(0, 0, W, HH); g2.globalCompositeOperation = 'source-over'; }
  if (goal && path.length) { const e = path.at(-1), [a, b] = iso(e[0] + .5, e[1] + .5); g2.strokeStyle = '#ffc94d'; g2.lineWidth = 2; const q = 6 + (t / 140 | 0) % 3; g2.beginPath(); g2.ellipse(a + cx, b + cy, q * 1.6, q * .8, 0, 0, 7); g2.stroke(); }
  if (mode === 'map') for (const [n, x, y, inn] of tags) tag(n, Math.round(x), Math.round(y), inn ? '#ffc94d' : '#fffaf0');
}
let last = 0;
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (S && ground) {
    if (mode === 'map' && !running && !$('card').offsetParent) {
      if (wmOut()) { const e = WMP[(wm.i + 1) % WMP.length], d = Math.hypot(e[0] - wm.x, e[1] - wm.y), v = (window.SPEED ? 40 : 3.4) * dt; if (d <= v) { wm.x = e[0]; wm.y = e[1]; wm.i = (wm.i + 1) % WMP.length; } else { const ax = (e[0] - wm.x) / d, ay = (e[1] - wm.y) / d; wm.x += ax * v; wm.y += ay * v; wm.f = ax - ay < 0; } if (!S.met.wm && Math.hypot(wm.x - pos.x, wm.y - pos.y) < 1.1) { stop(); act(() => meet(['wm', H(11), H(20), [0, 0]])); } }
      if (path.length) { let v = (window.SPEED || 7.5) * dt; while (v > 0 && path.length) { const [a, b] = path[0], d = Math.hypot(a - pos.x, b - pos.y); if (d > .01) face = (a - pos.x) - (b - pos.y) < 0; if (d <= v) { pos.x = a; pos.y = b; v -= d; path.shift(); arrive1(d); if (running) break; } else { S.min += v; pos.x += (a - pos.x) / d * v; pos.y += (b - pos.y) / d * v; v = 0; } } if (!path.length && !running) { const f = goal; goal = null; S.x = pos.x; S.y = pos.y; if (f) act(f); else mapBar(); } }
    }
    draw(t);
  }
  requestAnimationFrame(frame);
}
const stop = () => { path = []; goal = null; S.x = Math.round(pos.x); S.y = Math.round(pos.y); };
function arrive1(d) { // 한 칸 걸을 때마다
  pass(d * 1.0); const x = pos.x, y = pos.y, z = y === 13 && x >= 14 && x <= 17; if (z && !S.v.zone) { S.pass++; if (S.pass >= 3 && !S.v.pinch && S.min >= H(8) && S.min < H(18) && !(goal && goal.who === 'ns')) { stop(); act(pinch); } } S.v.zone = z ? 1 : 0;
  if (S.min >= H(22, 50)) { stop(); act(homeward); }
}
async function pinch() { running = true; setMode('talk'); ctx = 'pass'; const s = await scene('남순1', 'ns'); S.met.ns ??= S.day; note(`만난 사람 ${Object.keys(S.met).length}명 / 열네 명`); await hub('ns', WHERE.find(w => w[0] === 'ns'), true); done(); }
const act = f => { if (!running) f(); };
function walk(x, y, f) { path = way(Math.round(pos.x), Math.round(pos.y), x, y); goal = f || null; $('act').replaceChildren(); if (!path.length) { const g = goal; goal = null; if (g) act(g); else mapBar(); } else mapBar(); }
const beside = (x, y) => { for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1]]) if (free(x + a, y + b)) return [x + a, y + b]; return [x, y]; };
cv.onclick = e => {
  if (mode !== 'map' || running || $('card').offsetParent) return; audio(); const r = cv.getBoundingClientRect(), px = (e.clientX - r.left) / Z, py = (e.clientY - r.top) / Z, [cx, cy] = camera(), hit = (x, y, w = 13, h = 36) => { const [a, b] = iso(x + .5, y + .5); return Math.abs(a + cx - px) < w && py < b + cy + 6 && py > b + cy - h; };
  for (const w of WHERE) if (typeof w[3] !== 'string' && isOpen(w) && hit(...w[3], 16, 52)) { const f = () => w[0] === 'bc' ? folkTalk(S.seen.병철1 ? '병철2' : '병철1', 'bc') : isOpen(w) ? meet(w) : gone(); f.who = w[0]; return walk(...beside(...w[3]), f); }
  for (const [k, a, b, p, n] of EXTRA) if (S.min >= a && S.min < b && hit(...p, 14, 40)) return walk(...beside(...p), () => folkTalk(S.seen[n + 1] && T[n + 2] ? n + 2 : n + 1));
  if (wmOut() && hit(wm.x, wm.y, 20, 44)) { const x = Math.round(wm.x), y = Math.round(wm.y); return walk(...beside(x, y), () => Math.hypot(wm.x - pos.x, wm.y - pos.y) < 9 ? meet(['wm', H(11), H(20), [0, 0]]) : (note('오토바이가 벌써 갔다'), mapBar())); }
  if (hit(15, 9, 14, 36)) return walk(14, 9, phone); if (hit(10, 9, 9, 46)) return walk(10, 9, () => rideBus(1)); if (hit(40, 9, 9, 46)) return walk(40, 9, () => rideBus(0)); if (hit(35, 21, 40, 30)) return walk(37, 22, () => folkTalk('종점1'));
  // 건물: 앞에 있는 것부터 본다. 그림의 색이 있는 점을 눌렀을 때만
  const hits = Object.keys(B).filter(k => { const b = B[k], [x, y] = iso(b[1], b[2]), s = sprite(k, false), X = px - (x + cx - s.ox) | 0, Y = py - (y + cy - s.oy) | 0; return X >= 0 && Y >= 0 && X < s.c.width && Y < s.c.height && s.c.getContext('2d').getImageData(X, Y, 1, 1).data[3] > 200; }).sort((a, b) => (B[b][1] + B[b][2] + B[b][3] + B[b][4]) - (B[a][1] + B[a][2] + B[a][3] + B[a][4]));
  const u = (px - cx) / TW, v = (py - cy) / TH, tx = Math.floor((u + v) / 2), ty = Math.floor((v - u) / 2);
  if (hits[0]) { const k = hits[0], b = B[k], d = b[9] || beside(b[1], b[2] + b[4] - 1); return walk(...d, () => enter(k)); }
  if (free(tx, ty)) walk(tx, ty);
};
function gone() { note('벌써 가고 없다'); mapBar(); }
async function folkTalk(id, sp) { running = true; setMode('talk'); await scene(id); pass(10); done(); }
async function say1(t) { running = true; setMode('talk'); $('pic').hidden = true; await line({ t }); pass(2); done(); }
async function enter(k) {
  if (k === '집') return home(); const w = here(k);
  if (w.length) { let p = w[0]; if (w.length > 1) { const v = await menu([...w.map(q => [S.met[q[0]] || S.know[q[0]] ? `${KO[q[0]]}에게 간다` : q[0] === 'ym' ? '병철이 애인 윤미가 있다' : '모르는 여자가 있다', q]), ['나온다', 0]]); if (!v) return mapBar(); p = v; } return meet(p); }
  if (k === '닭집') { if (S.day === 11) { if (S.min >= H(11)) return folkTalk(S.v.chick ? '시장1' : '닭집없음'); if (S.v.chick) return folkTalk('시장1'); return folkTalk('닭집일찍'); } return S.day === 10 ? folkTalk('닭집평소') : say1('월요일은 닭집이 쉰다. 어제 다 팔았다고 적혀 있다.'); }
  if (k === '시장') return folkTalk(S.seen.시장1 ? '시장2' : '시장1');
  if (PLACE[k] && (S.min < H(20) || k === '역' || k === '만리장성')) { const n = PLACE[k], a = T[n + 1], b = T[n + 2]; return folkTalk(S.seen[a.id] && b ? b.id : a.id); }
  const why = { 대여점: '문이 닫혀 있다. 오후 두 시에 연다고 적혀 있다.', 커피숍: S.min < H(13) ? '주인아주머니가 커피 콩을 볶는다. 은실이는 오후 한 시에 나온다고 한다.' : '의자를 다 올려 놓았다.', 은행: S.day === 11 ? '일요일이라 셔터가 내려와 있다.' : '셔터가 내려와 있다.', 장내과: S.min < H(17) ? '할머니 환자가 많다. 낮 간호사가 기태를 보고 멀쩡하다고 한다.' : '불이 꺼져 있다.', 점집: S.min < H(12) ? '선녀님은 열두 시에 일어나신다고 적혀 있다.' : '발이 내려와 있다. 안에서 텔레비전 소리가 난다.', 나이트: '낮에는 문이 닫혀 있다. 간판 전구가 두 개 나갔다.' }[k] ?? DOOR[k] ?? '문이 닫혀 있다.'; if (why) return say1(why); mapBar();
}
async function rideBus(to) {
  if (S.min >= H(22, 20)) return say1('막차가 끊겼다. 걸어가야 한다.');
  const v = await menu([[to ? '강변지구로 간다' : '역전동으로 간다', 1, '버스 사백 원, 십이 분'], ['안 탄다', 0]]); if (v && S.won >= 400) { S.won -= 400; pass(12); pos = to ? { x: 40, y: 9 } : { x: 10, y: 9 }; S.x = pos.x; S.y = pos.y; note(to ? '다리를 건너 강변지구에 내렸다' : '다리를 건너 역전동에 내렸다'); save(); } mapBar();
}
async function phone() { const v = await menu([['114에 건다', 1, '안내는 공짜다'], ['안 건다', 0]]); if (!v) return mapBar(); if (S.min < H(10) || S.min >= H(18)) return folkTalk('전화남'); const n = [1, 2, 3].find(i => !S.seen['전화' + i]); if (!n) return say1('통화 중이다. 이 시간에는 번호를 묻는 사람이 많다.'); if (S.seen.전화1 === S.day && n === 2 && S.v.called === S.day + 1) { } S.v.called = S.day; await folkTalk('전화' + n); S.met.hr || 0; fx('hr+0'); }
async function home() {
  if (S.day === 11 && !S.v.ate && S.min >= H(17)) { running = true; setMode('talk'); await scene('저녁11'); pass(40); done(); return; }
  const v = await menu([['한 시간 쉰다', 60], ...(S.min < H(17) ? [['저녁까지 쉰다', H(18) - S.min]] : []), ['밤까지 있는다', -1, '하루를 끝낸다'], ['다시 나온다', 0]]); if (v > 0) { pass(v); S.v.wet = 0; if (S.min >= H(22, 50)) return night(); note('선풍기 앞에 누워 있었다'); mapBar(); save(); } else if (v < 0) night(); else mapBar();
}
async function homeward() { const far = pos.x > 27; if (far) S.v.late = S.day; await say2(far ? ['막차가 끊겼다. 기태가 다리를 걸어서 건넌다. 모기가 따라온다.', '집에 오니 열두 시가 넘었다. 컴퓨터를 켤 힘이 없다.'] : ['열한 시가 다 됐다. 기태가 집으로 뛰어간다.']); night(); }
async function say2(a) { running = true; setMode('talk'); $('pic').hidden = true; for (const t of a) await line({ t }); hush(); }
function mapBar() {
  if (mode !== 'map') return; head(); song = S.min >= H(19, 15) ? 'night' : 'town'; mood?.();
  $('act').className = ''; const b = (t, f) => { const e = el('button', t); e.onclick = () => { audio(); f(); }; return e; };
  if (path.length) return $('act').replaceChildren(b('멈춘다', () => { stop(); mapBar(); }));
  $('act').replaceChildren(b('십 분 기다린다', () => { pass(10); if (S.min >= H(22, 50)) return act(homeward); mapBar(); }), b('집으로 간다', () => walk(2, 13, home)));
}

// ── 하루
const KIND = () => S.night;
function card(html, btns, cls = '') { const c = $('card'); c.className = cls; c.hidden = false; c.replaceChildren(...html); return menu(btns, true).then(v => { c.hidden = true; return v; }); }
async function morning() {
  S.min = H(8); S.x = 2; S.y = 13; pos = { x: 2, y: 13 }; path = []; S.v.wet = 0; S.v.zone = 0; S.v.jajang = 0; S.pass = S.v.pinch ? S.pass : 0; S.todays = []; running = true; $('pic').hidden = true; setMode('talk'); head(); save(); song = 'town'; await scene(S.day === 10 ? '시작' : '아침' + S.day); done(); if (S.day === 10) note('가고 싶은 곳이나 사람을 누른다');
}
async function night() {
  running = true; path = []; pos = { x: 2, y: 13 }; if (S.day === 11 && !S.v.ate) { setMode('talk'); $('pic').hidden = true; await scene('저녁11'); }
  S.min = H(23); head(); song = 'night'; S.night = { kind: 0, who: '' }; $('pic').hidden = true; setMode('talk');
  if (S.v.late !== S.day) { text('', '밤 열한 시. 기태 방에 컴퓨터가 켜져 있다.'); const v = await menu([['피시통신에 들어간다', 1, S.day === 10 ? '동창 게시판에서 알게 된 소나기가 있다' : '소나기가 들어와 있다'], ['그냥 잔다', 0]], true); if (v) S.night = await chat(); }
  const met = Object.keys(S.met), n = met.filter(k => S.met[k] === S.day).length; setMode('talk');
  await card([el('h2', `8월 ${S.day}일이 끝났다`), el('p', n ? `오늘 처음 만난 사람: ${met.filter(k => S.met[k] === S.day).map(k => k === 'hr' ? '말 없는 여자' : KO[k]).join(', ')}` : '오늘은 새로 만난 사람이 없다.'), el('p', `만난 사람 ${met.length}명 / 열네 명`), el('p', `예쁘다고 한 횟수 ${S.v.said || 0}번`)], [[S.day < 12 ? '아침이 된다' : '다음으로 간다', 1]]);
  if (S.day < 12) { S.day++; return morning(); } finale();
}
async function finale() {
  const real = S.day; await card([el('h2', '여기까지가 먼저 만든 사흘이다'), el('p', '기태는 앞으로도 매일 예쁘다고 한다. 25일 아침 장면 하나를 미리 본다.')], [['25일 아침을 본다', 1]]);
  S.day = 25; S.min = H(9, 10); pos = { x: 36, y: 13 }; cam = { x: 36, y: 12 }; running = true; setMode('talk'); $('when').textContent = '8월 25일 일요일 오전 9:10'; song = 'town'; await scene('미리보기', 'ja'); S.day = real; cam = null;
  const met = Object.keys(S.met), top = IDS.filter(k => S.met[k]).sort((a, b) => (S.like[b] || 0) - (S.like[a] || 0))[0]; store.set(KEY, null);
  await card([el('h2', '8월 12일까지'), el('p', `만난 사람 ${met.length}명 / 열네 명`), el('p', met.length < 14 ? `못 만난 사람 ${14 - met.length}명이 아직 동네에 있다.` : '사흘 만에 열네 명을 다 만났다.'), ...(top ? [el('p', `기태가 제일 자주 떠올린 사람: ${top === 'hr' ? '말 없는 여자' : FULL[top]}`)] : []), el('p', `수첩에 적은 쪽지 ${S.memo.length}장, 예쁘다고 한 횟수 ${S.v.said || 0}번`), el('p', '사흘 동안 소나기가 같은 사람이었는지 떠올려 보면 다음 이야기가 보인다.')], [['처음 화면으로', 1]]); front();
}
// ── 수첩
function book() {
  const N = $('notes'), on = N.hidden; N.hidden = !on; $('book').ariaPressed = on; if (!on) return; const a = [];
  a.push(el('h2', '아는 사람'));
  for (const k of [...IDS, 'eh2']) if (S.know[k]) a.push(el('p', `${k === 'eh2' ? '반짝이 옷 아가씨' : FULL[k]}: ${WHEN[k]}`, S.met[k] || k === 'eh2' ? '' : 'x'));
  a.push(el('h2', '쪽지'), ...(S.memo.length ? S.memo.map(t => el('p', t)) : [el('p', '아직 없다.')]), el('h2', '돈'), el('p', `지갑 ${S.won.toLocaleString()}원, 통장 ${S.bank.toLocaleString()}원`));
  const b = el('button', S.v.all ? '모르는 사람은 지도에서 가린다' : '지도에 모두 보이게 한다'); b.onclick = e => { e.stopPropagation(); S.v.all = S.v.all ? 0 : 1; N.hidden = true; $('book').ariaPressed = false; }; const c = el('button', '닫는다'); c.onclick = book; a.push(b, c); N.replaceChildren(...a); N.scrollTop = 0;
}
$('book').onclick = () => { if (S && !$('card').offsetParent) book(); };
$('aut').onclick = e => { auto = !auto; e.target.ariaPressed = auto; if (auto) skip?.(); };
$('mus').onclick = e => { audio(); music = !music; e.target.ariaPressed = music; mood(); };
$('snd').onclick = e => { audio(); sound = !sound; e.target.ariaPressed = sound; if (!sound) hush(); };

async function front() {
  running = true; S = fresh(); S.min = H(10); pos = { x: 11, y: 9 }; cam = { x: 14, y: 10 }; setMode('map'); $('when').textContent = '1996년 8월'; $('won').textContent = ''; const old = store.get(KEY);
  const v = await card([el('h1', '동창생'), el('p', '1996년 8월, 청연. 31일까지 애인을 구해야 한다.')], [...(old ? [['이어서 한다', 1, `8월 ${old.day}일 ${clock(old.min)}`]] : []), ['처음부터 한다', 2, '8월 10일부터 12일까지 사흘']], 'front');
  cam = null; $('card').hidden = true; if (v === 1) { S = Object.assign(fresh(), old); pos = { x: S.x, y: S.y }; running = false; setMode('map'); mapBar(); } else { S = fresh(); await morning(); }
}
(async () => {
  await document.fonts.load('10px G').catch(() => { }); parse(PACK ? PACK.txt : await (await fetch('대본.txt')).text()); S = fresh(); ground = drawGround(); requestAnimationFrame(frame); front();
})();
