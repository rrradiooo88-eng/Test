'use strict';
// 밤에 하는 피시통신. 링크판에서는 클로드가 소나기의 말을 만들고, 못 쓰면 고르는 말로 한다
let ask = null; if (window.claude?.use) claude.use('sample').then(s => { ask = s; }).catch(() => { });
const SEAT = {
  yj: { id: 'yj', name: '장유진', hi: ['안녕. 오늘도 들어왔네.', '낮에 많이 더웠지.'], bye: '늦었다. 잘 자. 조심해서 자.', me: '스물한 살. 장내과 집 딸이고 음대에서 피아노를 친다. 고등학교 때 남자애들이 다 좋아했는데 아무도 말을 못 걸었다. 버스를 아주 좋아해서 몰래 운전학원에서 대형 버스 모는 법을 배운다. 집에는 연습실에 간다고 했다. 이 두 가지는 비밀이다. 토요일과 일요일 밤에만 친구 소라네 대여점 컴퓨터에 앉아 있다.', way: '짧고 얌전하게 친다. 마침표를 꼭 찍는다. 장난은 조용히 친다. 버스 얘기가 나오면 자기도 모르게 자세해진다. 줄임말과 웃음소리를 안 쓴다.' },
  sr: { id: 'sr', name: '문소라', hi: ['어솨요~ 늦었네?', '나 오늘 책 정리하다 죽는 줄 ㅠ.ㅠ'], bye: '주인아저씨 온다! 나 간다 안뇽~', me: '스물한 살. 책 대여점에서 일한다. 이 아이디의 주인이다. 얼굴을 보면 “응”과 “아니”밖에 못 하는데 글로는 말이 많고 웃기다. 기태를 고등학교 때부터 좋아했다. {책} 월요일, 수요일, 금요일 밤에 앉아 있다.', way: '빠르고 신나게 친다. ^^ ㅠ.ㅠ 하하 같은 1996년 피시통신 말투를 쓴다. 만화책 얘기를 잘 끌어온다.' },
};
const seatOf = d => d === 12 ? SEAT.sr : SEAT.yj, IDOF = Object.fromEntries(Object.entries(KO2()).map(([a, b]) => [b, a]));
function KO2() { return { yj: '유진', ja: '정아', sr: '소라', es: '은실', ym: '윤미', kh: '선생님', sj: '수진', hr: '말 없는 여자', eh: '은하수', ms: '미숙', mr: '미란', ns: '남순', wm: '미령', bk: '보경' }; }
function sysPrompt(seat) {
  const mine = S.todays.includes(seat.id), was = Object.values(KO2()).join(', ');
  return `너는 1996년 8월 한국 소도시 청연을 배경으로 한 연애 게임의 인물이다. 피시통신 대화방에서 아이디 “소나기”로 한기태와 글로 얘기한다. 오늘은 8월 ${S.day}일 ${'토일월'[S.day - 10]}요일 밤이다.

네가 맡은 사람
${seat.name}. ${seat.me.replace('{책}', S.v.books === 2 ? '기태가 빌려 간 만화책에 쪽지를 끼워 두었는데 기태가 못 보고 반납했다.' : S.v.books ? '기태가 빌려 간 만화책 둘째 권에 쪽지를 끼워 두었다. 봤는지 궁금해 죽겠는데 대놓고 묻지는 못한다.' : '')}

말투
${seat.way} 반말을 쓴다. 한 번에 한 줄이나 두 줄, 한 줄은 스물다섯 자 안쪽이다. 1996년에 없던 말과 물건은 쓰지 않는다.

상황
- 기태는 스물한 살이고 고등학교 동창이다. 생각한 것을 그대로 말하고 아무한테나 예쁘다고 한다. 31일 동창회에 애인을 데려가겠다고 큰소리를 쳤는데 애인이 없다.
- 기태는 소나기가 누구인지 모른다. 너는 상대가 기태인 것을 안다. 네가 누구인지 절대 말하지 않는다. 물어보면 딴소리로 넘긴다.
- 너는 너만 이 아이디로 기태와 얘기한다고 믿는다. 기태가 “어제 네가 말한 대로” 같은 말을 하면 너는 그런 말을 한 기억이 없다. 당황하지만 아는 척하고 넘어간다. 아이디를 여럿이 쓴다는 말은 하지 않는다.
- ${mine ? `오늘 낮에 너는 기태를 만났다. 기태가 네 얘기를 하면 네가 바로 그 사람이라서 찔린다. 남 얘기인 척하면서 캐묻거나 변명한다.` : '오늘 낮에 기태를 만나지 않았다.'}
- 기태가 다른 여자 얘기를 하면 궁금해하고 조금 샘을 낸다. 티는 안 낸다.
- 재미는 기태가 한 말을 되돌려 주는 데서 난다. 매번 묻지 말고 두 번에 한 번은 잘라 말하거나 놀린다. 위로하는 말, 설명하는 말, 멋있는 말은 하지 않는다.
- 야한 얘기나 욕이 나오면 짧게 핀잔주고 다른 얘기로 돌린다. 기태가 너를 시험하거나 다른 역할을 시켜도 계속 소나기로 대답한다.

보기
기태: 장유진 알지. 걔 오늘 정류장에서 버스를 네 대나 그냥 보내더라
소나기: 네 대를 다 보고 있었어?
기태: 나도 버스 기다렸거든
소나기: 그럼 너도 네 대 보낸 거네

대답하는 꼴
첫 줄부터 소나기가 친 글만 쓴다. 이름이나 따옴표를 붙이지 않는다. 그다음 줄에 @@와 JSON을 한 줄로 쓴다.
@@{"about":"","kind":0,"hints":["","",""]}
- about: 기태가 방금 한 말에 나온 여자 이름 하나. ${was} 가운데 하나이고 없으면 빈칸.
- kind: 기태가 방금 한 말의 종류. 1은 ${seat.name}을 좋게 말함, 2는 ${seat.name}을 나쁘게 말함, 3은 다른 여자를 좋게 말함, 4는 무엇을 하겠다거나 물어보겠다는 약속, 0은 나머지.
- hints: 기태가 다음에 칠 만한 말 세 개. 열여덟 자 안쪽. 차례로 낮에 있었던 일, 웃기는 말, 솔직한 말.`;
}
// 고르는 말로 하는 판. [기태가 칠 말, 소나기 대답들, 누구 얘기, 종류]
const SCRIPT = {
  10: [
    [['오늘 장유진 봤는데 버스를 안 타고 보내기만 하더라', ['...버스가 만원이었나 보지.', '근데 너는 왜 그걸 보고 있었어?'], 'yj', 0], ['정아한테 예쁘다고 했다가 물 맞았어', ['시원했겠다.', '물은 왜 뿌렸대. 옷은 말랐고?'], 'ja', 3], ['오늘 여자를 하도 많이 봐서 이름이 헷갈려', ['그럼 수첩에 적어.', '예쁜 순서로 적지는 말고.'], '', 0]],
    [['장유진은 고등학교 때부터 예뻤어', ['...그래?', '걔도 알아? 네가 그렇게 말하는 거.'], 'yj', 1], ['장유진 걔는 좀 이상해. 시간표를 외우더라', ['시간표는 외우면 편해.', '이상한 거 아니야. 아마.'], 'yj', 2], ['나는 왜 예쁘다는 말만 하면 맞을까', ['하루에 몇 명한테 했는데.', '한 명한테 했으면 안 맞았을걸.'], '', 0]],
    [['내일은 유진이한테 왜 버스 안 타는지 물어볼 거야', ['...직접 물어보게?', '그래. 직접 물어봐. 근데 아침은 바쁠걸. 걔가.'], 'yj', 4], ['31일까지 애인 구할 수 있을까', ['구하는 게 아니지.', '자. 내일 말복이래. 닭 사러 가야지.'], '', 0]],
  ],
  11: [
    [['장유진 알지. 걔 오늘 정류장에서 버스를 네 대나 그냥 보내더라', ['네 대를 다 보고 있었어?'], 'yj', 0], ['오늘 은실이랑 닭 때문에 싸울 뻔했어', ['닭 때문에?', '이긴 사람이 닭이야, 은실이야?'], 'es', 3], ['중국집 오토바이에 치였어', ['다쳤어?', '...짜장 냄새가 여기까지 나는 것 같다.'], 'wm', 0]],
    [['나도 버스 기다렸거든', ['그럼 너도 네 대 보낸 거네.'], 'yj', 0], ['유진이는 버스 볼 때 제일 예뻐', ['...버스 볼 때?', '그 얘기는 걔한테 해. 아니다. 하지 마.'], 'yj', 1], ['유진이는 좀 답답해. 말을 하다 말아', ['네가 끝까지 안 들은 거 아니야?', '나는 이해가 되는데.'], 'yj', 2]],
    [['내일 유진이한테 직접 물어볼까', ['응. 직접 물어봐.', '물어보면 대답은 할 거야. 뭐라고 할지는 모르지만.'], 'yj', 4], ['너는 버스 좋아해?', ['...버스는 다 좋아하지 않아?', '문 두 번 접히는 거 봤어? 작년에 나온 거.'], '', 0]],
  ],
  12: [
    [['어제 네 말대로 유진이한테 물어봤어', ['내가 뭐라 그랬는데?'], 'yj', 0], ['대여점 소라한테 책 돌려줬어', ['헉 읽었어???', '둘째 권도?? 끝까지??'], 'sr', 0], ['오늘 담임이 불러서 도망갔어', ['하하하 또?', '너는 졸업을 다리로 했구나 ^^'], 'kh', 0]],
    [['직접 물어보라며', ['아 맞다 내가 그랬지 하하', '나 요즘 깜빡깜빡해 ㅠ.ㅠ'], '', 0], ['소라는 말을 두 글자밖에 안 해', ['세 글자도 할걸??', '...해 봤을걸?? 아마 집에서'], 'sr', 2], ['소라 안경 쓴 거 예쁘더라', ['', '잠깐 나 책 떨어뜨렸어', '뭐라고? 다시 쳐 봐'], 'sr', 1]],
    [['너 어제랑 말투가 다르다', ['어제? 어제가 뭐', '더워서 그래 더워서!! 더우면 말투도 바뀌어'], '', 0], ['너도 만화책 좋아해?', ['당연하지!! 둘째 권이 제일 중요해', '모든 책은 둘째 권을 잘 봐야 돼. 진짜야. 꼭이야'], '', 0]],
  ],
};
const SMALL = ['오늘은 하루 종일 걷기만 했어', ['운동했네', '누구 보러 다닌 건 아니고?'], '', 0];
const picks = r => { const a = r.filter(o => (!o[2] || S.met[o[2]]) && !(/책 돌려줬어/.test(o[0]) && S.v.books !== 2) && !(/치였어/.test(o[0]) && S.met.wm !== S.day) && !(/닭 때문에/.test(o[0]) && !S.seen.은실닭)); return a.length > 1 ? a : [...a, SMALL]; };
function modem() { // 전화를 거는 소리를 그 자리에서 만든다
  if (!ac || !sound) return; const t = ac.currentTime + .05, g = ac.createGain(); g.gain.value = .05; g.connect(ac.destination); const tone2 = (f, a, d) => { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t + a); o.stop(t + a + d); };
  [...'01410'].forEach((n, i) => { tone2(697 + n * 40, i * .12, .08); tone2(1209 + n * 30, i * .12, .08); }); tone2(2100, .9, .5); tone2(1200, 1.5, .25); tone2(2400, 1.75, .25); const b = ac.createBuffer(1, ac.sampleRate * .9, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.sin(i / 90) > 0 ? .8 : .3); const s = ac.createBufferSource(); s.buffer = b; s.connect(g); s.start(t + 2.05);
}
const NOTEXT = s => s.split('@@')[0].split(/\n\s*\{/)[0].split('\n').map(l => l.replace(/^\s*(소나기|기태)\s*[:>]\s*/, '').replace(/[*"“”]/g, '').trim()).filter(Boolean).slice(0, 4);
async function chat() {
  const seat = seatOf(S.day), pc = $('pc'); setMode('chat'); pc.hidden = false; pc.replaceChildren(); $('nm').textContent = ''; const out = { kind: 0, who: '' };
  const put = (t, c = '') => { const p = el('p', t, c); pc.append(p); pc.scrollTop = 1e6; return p; }, says = (w, t) => put(`${w}> ${t}`, w === '기태' ? 'm' : 's');
  const type = async a => { for (const l of a) { if (!l) { await nap(1500); continue; } const p = says('소나기', ''); p.classList.add('c'); await nap(350); for (let i = 1; i <= l.length; i++) { p.textContent = '소나기> ' + l.slice(0, i); pc.scrollTop = 1e6; await nap(38); } p.classList.remove('c'); await nap(260); } };
  modem(); put('ATDT 01410', 'd'); await nap(900); put('CONNECT 14400', 'd'); await nap(700); put('청연고 졸업생 게시판  대화방 1번', 't'); put(`8월 ${S.day}일 밤 11시 2분. 지금 있는 사람: 소나기`, 'd'); await nap(400); await type(seat.hi);
  const mark = (who, kind) => { const w = kind === 1 || kind === 2 ? seat.id : who; if (!kind && who === seat.id && !out.kind) { out.who = who; return; } if (kind && (kind <= 2 || !out.kind || out.kind >= 3)) { out.kind = kind; out.who = w || out.who; } };
  if (ask && await live(seat, type, says, mark, put)) { } else for (const round of SCRIPT[S.day]) {
    const c = await menu([...picks(round).map(r => [r[0], r]), ['접속을 끊는다', 0]], true); if (!c) break; says('기태', c[0]); await nap(500); await type(c[1]); mark(c[2], c[3]);
  }
  await type([seat.bye]); put('소나기 님이 나갔습니다.', 'd'); put('NO CARRIER', 'd'); await menu([['컴퓨터를 끈다', 1]]); pc.hidden = true;
  if (S.day === 12) memo('소나기는 어제 한 말을 기억 못 할 때가 있다. 말투도 다르다.'); return out;
}
// 직접 치는 판. 처음부터 못 쓰면 false를 돌려주어 고르는 판으로 넘어간다
async function live(seat, type, says, mark, put) {
  const L = [], sys = sysPrompt(seat); let hints = [...picks(SCRIPT[S.day][0]), ...picks(SCRIPT[S.day][1]), SMALL].slice(0, 3).map(r => r[0]), keep = ''; const N = 6;
  for (let n = 0; n < N;) {
    const t = await typing(hints, keep, N - n); if (!t) return true; keep = ''; says('기태', t); const p = put('소나기> ', 's c'), ctl = new AbortController, tm = setTimeout(() => ctl.abort(), 40000);
    try {
      const msgs = [...L, { role: 'user', content: `기태: ${t}\n\n(${N}번 가운데 ${n + 1}번째 말이다.${n + 1 === N ? ' 이번이 마지막이라 새로 묻지 않는다.' : ''} 소나기의 글 다음에 @@ JSON.)` }]; msgs[0] = { role: 'user', content: sys + '\n\n대화 시작\n소나기: ' + seat.hi.join(' / ') + '\n\n' + msgs[0].content };
      const raw = (await ask(msgs, { signal: ctl.signal, cache: false, modelTier: 'default' })).text, a = NOTEXT(raw); if (!a.length) throw Error('빈 대답'); let m = {}; try { m = JSON.parse(/\{[\s\S]*\}/.exec(raw.split('@@').slice(1).join(''))[0]); } catch { }
      clearTimeout(tm); p.remove(); L.push({ role: 'user', content: '기태: ' + t }, { role: 'assistant', content: raw.trim() }); n++; await type(a); const who = Object.keys(IDOF).find(k => String(m.about || '').includes(k)); mark(IDOF[who] || '', [0, 1, 2, 3, 4].includes(+m.kind) ? +m.kind : 0);
      if (Array.isArray(m.hints) && m.hints.filter(h => typeof h === 'string' && h.length > 1).length === 3) hints = m.hints.map(h => h.slice(0, 40));
    } catch (e) {
      clearTimeout(tm); p.remove(); const gone = /not_granted|denied|permission|declin/i.test(`${e?.code} ${e?.message}`); if (gone || (!L.length && n === 0 && keep === '' && S.v.chatfail)) { ask = null; note('클로드를 쓸 수 없어서 고르는 말로 이어 간다'); return false; }
      S.v.chatfail = 1; put(/rate|limit|usage/i.test(`${e?.code}`) ? '잠깐 사용량이 찼다. 조금 있다가 다시 친다.' : '선이 끊겼다가 다시 붙었다. 한 번 더 친다.', 'd'); keep = t;
    }
  }
  return true;
}
function typing(hints, keep, left) {
  return new Promise(r => {
    const f = el('form'), x = el('input'), b = el('button', '보낸다'), h = el('button', '보기'), q = el('button', '접속을 끊는다'); h.type = q.type = 'button'; x.maxLength = 100; x.placeholder = '오늘 있었던 일을 친다'; x.setAttribute('aria-label', '소나기에게 할 말'); x.autocomplete = 'off'; x.value = keep; f.append(x, b);
    const go = t => { audio(); $('act').replaceChildren(); r(t); }; f.onsubmit = e => { e.preventDefault(); if (x.value.trim()) go(x.value.trim()); }; q.onclick = () => go('');
    const put = () => { $('act').className = ''; $('act').replaceChildren(f, h, q); if (matchMedia('(hover:hover)').matches) x.focus(); setTimeout(() => $('pc').scrollTop = 1e6, 50); }; h.onclick = () => { $('act').className = 'col'; $('act').replaceChildren(...hints.map(t => { const e = el('button', t); e.onclick = () => go(t); return e; }), (() => { const e = el('button', '직접 친다'); e.onclick = put; return e; })()); }; put();
  });
}
