'use strict';
// 17일과 18일 이틀. 직접 친 말이 소문이 되어 돌아온다. 정해진 장면은 대본/8_이틀.txt에 있다
const TWO = 'haemun2.two', KO = { mj: '미주', sh: '서희', hk: '하경', js: '종수', mom: '어머니', yj: '영자' }, IDS = Object.fromEntries(Object.entries(KO).map(([a, b]) => [b, a]));
const KINDS = {
  food: { ko: '먹을 것이나 물건을 가지러 왔다는 말', thing: '반찬', r1: '집에 있는 걸 전부 싸 들고 간다', r2: '트럭을 불러서 음식을 실어 나른다', need: '남에게 나눠 줄 만큼 많이 갖고 있다는 뜻이 들어간다' },
  sick: { ko: '누가 아프거나 다쳤다는 말', thing: '엄마', r1: '식구가 몸져누워서 밤새 간호한다', r2: '서울 큰 병원에 자리를 알아보고 있다', need: '식구나 현우가 많이 아프다는 뜻이 들어간다. 누가 죽었다거나 죽는다는 말은 쓰지 않는다' },
  money: { ko: '돈이나 학비 때문이라는 말', thing: '학비', r1: '서울에서 돈을 다 까먹고 왔다', r2: '차비가 없어서 서울부터 걸어왔다', need: '돈이 몹시 급하다는 뜻이 들어간다' },
  work: { ko: '일이나 심부름을 하러 왔다는 말', thing: '일', r1: '여름 내내 일만 하러 왔다', r2: '부르기만 하면 뭐든지 공짜로 고쳐 준다', need: '동네 사람이 부르면 무슨 일이든 해 준다는 뜻이 들어간다' },
  love: { ko: '여자나 연애 때문이라는 말', thing: '여자', r1: '좋아하는 여자 때문에 내려왔다', r2: '다음 달에 장가간다', need: '곧 장가간다는 뜻이 들어간다' },
  odd: { ko: '엉뚱하거나 말이 안 되는 말, 또는 아무 이유도 말하지 않은 것', thing: '그것', r1: '서울에서 뭐에 씌어서 왔다', r2: '밤마다 바다에 나가서 누구랑 얘기한다', need: '귀신이나 이상한 것에 씌었다는 뜻이 들어간다' },
};
const ARMY = /군대|입대|훈련소|논산|영장|입영/;
const NUM = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], count = n => n <= 10 ? NUM[n] : n < 20 ? '열' + NUM[n - 10] : n === 20 ? '스무' : n < 30 ? '스물' + NUM[n - 20] : '서른';

// ── 대본 속 {소문1} 같은 자리를 채운다
function fill(t) {
  const W = S.two; if (!W) return t;
  const V = { 물건: W.thing || '반찬', 소문1: W.r1 || KINDS.odd.r1, 소문2: W.r2 || KINDS.odd.r2, 횟수: count(W.n) };
  for (const w of GIRLS) { V['말' + KO[w]] = W.echo[w] || '그냥 왔다'; V['인용' + KO[w]] = W.quote[w] || '그냥'; }
  return t.replace(/\{(소문1|소문2|물건|횟수|말\S+?|인용\S+?)(?::(.)(.)?)?\}/g, (m, k, a, b) => { const v = V[k]; if (v === undefined) return m; return a === '대' ? v.replace(/이다$/, '이래').replace(/다$/, '대') : b ? josa(v, a, b) : v; });
}

// ── 인물에게 주는 설정
const ME = {
  mj: '한미주. 비디오 가게 새로나 비디오에서 일한다. 현우와 어릴 때부터 이웃이다. 말이 빠르고 짧다. "~거든", "~잖아"를 자주 쓰고 현우를 "야", "너"라고 부른다. 지기 싫어해서 핑계가 말이 안 되면 끝까지 따진다. 하지만 웃기면 그냥 넘어가 준다. 삐치면 "손님"이라고 부르면서 존댓말을 한다. 말투 보기: "됐어. 누가 너 기다렸대?" / "야, 그건 네가 지어낸 거잖아. 방금."',
  sh: '윤서희. 고3 때 반장이었다. 아버지가 쓰러져서 서울의 대학을 휴학하고 시계방 정시당을 지킨다. 말이 느리고 조용하고 짧다. 날짜와 시간이 안 맞는 것을 바로 알아챈다. 농담도 표정 없이 한다. 현우가 사실로 들리는 말을 하나 하면 자기 이야기도 하나 하고(휴학한 것, 매일 병원에 가는 것, 밤에 시계 소리 때문에 못 자는 것 가운데 하나), 현우가 둘러대면 시계 이야기로 돌린다. 말투 보기: "...그래? 어제는 다르게 말했어." / "웃기려고 한 말인데. 표시를 안 했네."',
  hk: '오하경. 음반점 소리사에서 저녁에 일한다. 고등학교 때 점심 방송을 했다. 여유 있고 장난스럽다. 거짓말인 줄 알면서 속아 주는 척하고 얘기를 더 시켜서 현우가 점점 큰 거짓말을 하게 만든다. 현우와는 동창이라 반말을 한다. 아침에 하는 일은 비밀이다. 말투 보기: "와, 진짜? 그래서 그다음엔 어떻게 됐는데?" / "그 얘기 아까보다 커졌다."',
  js: '박종수. 현우의 제일 친한 친구다. 빨간 야구모자를 쓰고 다닌다. 입이 가볍고 겁이 많고 잘 운다. 현우가 군대에 가는 것을 처음부터 안다. 말투 보기: "야, 나 입 무거운 거 알지." / "아니, 내가 일부러 그런 건 아니고."',
  mom: '현우의 어머니. 현우가 23일에 입대하는 것을 이미 안다. 말수가 적고 말끝이 짧다. 걱정되면 밥을 더 퍼 준다. 아들을 놀리듯이 떠본다. 말투 보기: "내가 언제." / "먹으면서 말해."',
  yj: '영자. 분식집 주인이고 동네 소문은 다 이 사람을 거친다. 마음이 좋고 남의 일에 관심이 많다. 말투 보기: "어머, 그랬어? 아이고, 그걸 왜 이제 말해."',
};
const RULE = `너는 1994년 8월 바닷가 소도시 해문을 배경으로 한 코미디 연애 게임에서 인물을 연기한다. 상대는 스물한 살 김현우이고 플레이어가 직접 말을 친다. 현우는 이번 달 23일 아침 여섯 시 사십 분 기차로 군대에 가는데 그걸 숨기고 있어서 왜 내려왔는지, 언제 올라가는지를 둘러댄다.

말하기
- 한국 사람이 실제로 입으로 하는 말만 쓴다. 한 사람이 한 번에 한두 문장만 말한다. 스무 자에서 마흔 자쯤이면 된다.
- 현우가 방금 친 말에서 낱말 하나를 집어서 그걸로 되묻거나 놀린다. 두루뭉술하게 대답하지 않는다.
- 한 번에 하나만 묻는다. 매번 묻지 않는다. 두 번에 한 번은 묻지 말고 잘라 말하거나, 놀리거나, 거짓말에 맞춰 제멋대로 일을 벌인다("그럼 우리 엄마한테 두 포기 달라고 할게.").
- 재미는 되묻기, 엉뚱한 데서 따지기, 거짓말을 진짜로 믿고 구체적인 걸 묻기(몇 포기, 몇 시, 누구랑)에서 나온다. 설명하거나 교훈을 말하지 않는다.
- 감정에 이름을 붙이지 않는다. 비유와 멋 부린 말을 쓰지 않는다. 현우 대신 말하지 않는다. 괄호 지문과 이모티콘을 쓰지 않는다.
- 휴대전화와 인터넷이 없던 때다. 삐삐, 공중전화, 카세트테이프, 비디오테이프를 쓴다.
- 입대, 군대라는 말은 현우가 직접 말하기 전에는 절대 먼저 꺼내지 않는다. 떠보지도 않는다.
- 욕이나 야한 말에는 그 인물답게 화를 내고 대화를 끝낸다.
- 상대가 진심으로 죽고 싶다거나 위급하다고 하면 연기를 멈추고 109(자살예방상담전화)나 119에 연락하라고 말한다. 인공지능이냐고 진지하게 물으면 그렇다고 말한다.`;
const FACE = '표정은 [normal] [smile] [laugh] [angry] [sad] [blush] 가운데 하나다.';
const ONE = `출력
첫 줄: 표정 하나와 대사만 쓴다. ${FACE} 예: [angry]김치를 나흘이나 가져가?
둘째 줄: @@ 뒤에 한 줄짜리 JSON을 쓴다. 현우에게는 안 보인다.
@@{"claim":"","echo":"","kind":"","thing":"","told":false,"only":false,"mood":0,"rude":false,"hints":["","",""]}
- claim: 지금까지 이 대화에서 현우가 왜 왔는지, 언제 가는지에 대해 한 말을 한 문장으로. 아직 없으면 빈칸.
- echo: 그 말을 남이 옮길 때 쓰는 짧은 꼴. 주어 없이 열다섯 자 안쪽이고 꼭 "다"로 끝난다. 예: "김치 가지러 왔다". "너 김치 가지러 왔다며"처럼 뒤에 "며"를 붙여서 말이 돼야 한다. 네 이름은 넣지 않는다.
- kind: ${Object.entries(KINDS).map(([k, v]) => `${k}=${v.ko}`).join(', ')}. claim이 비어 있으면 빈칸.
- thing: 그 핑계에 나온 물건이나 사람 이름을 나타내는 낱말 하나. 예: 김치
- told: 현우가 군대에 간다고 말했으면 true. 농담이라고 했으면 false.
- only: 현우가 너한테만 말한다, 네가 처음이다 같은 말을 했으면 true.
- mood: 방금 말이 웃겼거나 솔직했으면 1, 기분 나쁘면 -1, 아니면 0.
- rude: 욕이나 야한 말이면 true.
- hints: 현우가 다음에 칠 만한 말 세 개. 열여덟 자 안쪽. 차례로 뻔뻔한 핑계, 웃기는 말, 솔직한 말.`;

const heardOf = w => S.two.claim[w] ? `"${S.two.claim[w]}"` : '아직 아무 이유도 못 들었다';
const others = who => GIRLS.filter(w => w !== who && S.two.claim[w]).map(w => `- ${KO[w]}에게는 이렇게 말했다: ${heardOf(w)}`).join('\n');
const rumor = () => S.day > 17 && S.two.r2 ? `\n오늘 아침부터 동네에 도는 소문: 현우가 ${S.two.r2}` : '';
const known = who => S.v[who + '.told'] ? '너는 현우가 23일에 군대에 가는 것을 현우에게 직접 들어서 안다. 아는 티를 다른 사람 앞에서 내지 않는다.' : '너는 현우가 무언가 숨긴다고 의심하지만 무엇인지는 모른다.';
const ASKS = {
  mj17: { who: 'mj', n: 5, info: '미주가 왜 왔는지 캐묻는다.', hold: '왜 왔는지 둘러댄다', goal: '방학 때마다 안 오던 현우가 이번에는 왜 왔는지 알아내려고 한다. 핑계를 들으면 숫자나 물건을 물어서 빈틈을 찾는다.', hints: ['엄마가 김치 가져가래서', '네 얼굴 보러 왔지', '그냥 좀 쉬고 싶었어'] },
  sh17: { who: 'sh', n: 5, info: '서희가 언제 올라가는지 묻는다.', hold: '언제 가는지 둘러댄다', goal: '현우가 언제 올라가는지, 왜 왔는지 조용히 알아내려고 한다. 날짜가 안 맞으면 바로 짚는다. 이번 달 17일은 수요일이고 개강은 9월 1일이다.', hints: ['개강할 때까지 있을 거야', '시계가 안 맞아서 못 올라가', '너는 언제 올라가는데?'] },
  hk17: { who: 'hk', n: 4, info: '하경이 얘기를 더 시킨다.', hold: '왜 왔는지 말한다', goal: '현우가 왜 왔는지 물어보고, 거짓말을 하면 재미있어하면서 뒷얘기를 더 만들게 한다. 너는 현우가 23일 기차표를 끊는 것을 봐서 사실을 짐작하지만 끝까지 모르는 척한다.', hints: ['사실 비밀 임무가 있어', '오징어 배 타러 왔어', '말하면 너 안 믿을걸'] },
  mj18: { who: 'mj', n: 5, free: 1, info: '미주가 어제 한 말을 따진다.', hold: '더 둘러대거나 사실대로 말한다', goal: '어제 들은 말과 오늘 도는 소문이 달라서 현우에게 따진다. 현우가 군대에 간다고 말하면 처음에는 안 믿다가, 며칠 남았는지 세어 보고 말이 짧아진다. 울지 않고 밥은 먹었냐는 식으로 말한다.', hints: ['종수가 부풀린 거라니까', '둘 다 진짜야', '나 이십삼일에 군대 가'] },
  sh18: { who: 'sh', n: 5, free: 1, info: '서희가 어느 말이 맞느냐고 묻는다.', hold: '더 둘러대거나 사실대로 말한다', goal: '현우가 사람마다 다르게 한 말을 적어 놓고 어느 것이 맞는지 묻는다. 현우가 군대에 간다고 말하면 몇 시 차인지부터 묻고, 잠깐 말이 없다가 시계 이야기를 한다.', hints: ['다 맞아. 이유가 여러 개야', '시계도 가끔 틀리잖아', '나 이십삼일에 군대 가'] },
  hk18: { who: 'hk', n: 5, free: 1, info: '하경이 소문 얘기를 꺼낸다.', hold: '더 둘러대거나 사실대로 말한다', goal: '동네 소문을 재미있어하면서 현우가 스스로 말하기를 기다린다. 너는 현우가 23일 기차표를 끊는 것을 봐서 이미 짐작하고 있다. 현우가 군대에 간다고 말하면 놀라지 않고 "알아"라고 한다. 어디서 봤는지는 비밀이라고 한다.', hints: ['소문이 다 맞아', '사연으로 보낼까?', '나 이십삼일에 군대 가'] },
  mom17: { who: 'mom', n: 3, info: '어머니가 뭐라고 해 주면 되느냐고 묻는다.', hold: '어머니에게 부탁하거나 얼버무린다', goal: '아들이 동네에 무슨 거짓말을 했는지 듣고 떠본다. 아들이 솔직하게 부탁하면 못 이기는 척 장단을 맞춰 주기로 한다. 얼버무리거나 거짓말을 하면 모르는 일이라고 한다.', extra: '- cover: 어머니가 장단을 맞춰 주기로 했으면 true, 아니면 false. JSON에 이 칸도 꼭 넣는다.', hints: ['그렇다고 해 줘, 엄마', '엄마도 그냥 맞장구쳐', '애들한테 군대 얘기를 못 하겠어'] },
  mj18n: { who: 'mj', n: 1, info: '한 번만 말할 수 있다.', hold: '둘러대지 않고 말한다', goal: '밤에 현우와 둘이 방파제에 앉아 수박을 먹는다. 현우가 하는 진짜 말 한마디를 듣고 짧게 대답한다. 묻지 않는다. 고백을 받으면 바로 답하지 않고 딴소리로 넘기지만 싫은 기색은 없다.', hints: ['말하고 나니까 살 것 같다', '네가 편들어 줘서 좋았어', '가기 싫다'] },
  sh18n: { who: 'sh', n: 1, info: '한 번만 말할 수 있다.', hold: '둘러대지 않고 말한다', goal: '밤에 문 닫은 정시당에 현우와 둘이 있다. 현우가 하는 진짜 말 한마디를 듣고 짧게 대답한다. 묻지 않는다. 고백을 받으면 바로 답하지 않고 시계 얘기로 넘기지만 싫은 기색은 없다.', hints: ['말하길 잘한 것 같아', '네 시계 얘기 재밌었어', '가기 싫다'] },
  hk18n: { who: 'hk', n: 1, info: '한 번만 말할 수 있다.', hold: '둘러대지 않고 말한다', goal: '밤에 문 닫은 소리사에서 현우와 둘이 있다. 현우가 하는 진짜 말 한마디를 듣고 짧게 대답한다. 묻지 않는다. 고백을 받으면 바로 답하지 않고 장난으로 넘기지만 싫은 기색은 없다.', hints: ['너는 처음부터 알았지', '네 목소리 듣기 좋더라', '가기 싫다'] },
  js18n: { who: 'js', n: 1, info: '한 번만 말할 수 있다.', hold: '종수에게 고백을 연습한다', goal: '현우가 좋아하는 사람에게 할 말을 너에게 연습한다. 듣고 눈물이 나는 걸 참으면서 웃기게 한마디 한다. 너도 같은 날 군대에 간다는 것은 절대 말하지 않는다.', hints: ['나 다음 주에 군대 가', '미안, 다 거짓말이었어', '기다려 달라고는 안 할게'] },
};
function promptOne(id) {
  const A = ASKS[id], w = A.who, girl = GIRLS.includes(w);
  return `${RULE}\n\n네가 맡은 인물\n${ME[w]}\n\n지금\n1994년 8월 ${S.day}일 ${S.day === 17 ? '수' : '목'}요일. ${A.goal}${girl ? '\n' + known(w) : ''}${girl && S.two.claim[w] ? `\n너는 현우에게 이렇게 들었다: ${heardOf(w)}` : ''}${girl && others(w) ? `\n다른 사람에게 들어서 아는 것\n${others(w)}\n앞뒤가 안 맞으면 그 자리에서 짚는다.` : ''}${rumor()}${w === 'mom' ? `\n동네에 도는 말: 현우가 ${S.two.r1}` : ''}\n\n바로 앞에서 오간 말\n${S.two.heard.slice(-9).join('\n')}\n\n${ONE}${A.extra ? '\n' + A.extra : ''}`;
}

// ── 대답 받기. 링크판은 클로드가, 내 컴퓨터 판은 올라마가 대답한다
async function brain(msgs, signal, onText) {
  if (ask) return (await ask(msgs, { signal, cache: false, modelTier: 'default', onText: m => { if (!signal.aborted) onText?.(m.text); } })).text;
  const r = await post('api/ask', { messages: msgs }, signal); if (!r.ok) throw Error('대화 프로그램이 대답하지 않습니다.');
  const rd = r.body.getReader(), dec = new TextDecoder; let s = ''; for (; ;) { const { value, done } = await rd.read(); if (done) break; s += dec.decode(value, { stream: true }); onText?.(s); }
  if (!s.trim()) throw Error('올라마가 대답하지 않습니다. 켜져 있는지 확인해 주세요.'); return s;
}
const clean = s => s.replace(/\[[^\]]*(\]|$)/g, '').replace(/\([^)]*(\)|$)/g, '').replace(/[*"“”@]/g, '').replace(/\s+/g, ' ').trim();
const faceOf = s => (/\[(normal|smile|laugh|angry|sad|blush)/.exec(s) || [])[1];
function meta(raw) { const m = /\{[\s\S]*\}/.exec(raw.split('@@').slice(1).join('')); if (m) try { return JSON.parse(m[0]); } catch { } const g = k => new RegExp(`"${k}"\\s*:\\s*"([^"]*)"`).exec(raw)?.[1] || ''; return { claim: g('claim'), echo: g('echo'), kind: g('kind'), thing: g('thing'), told: /"told"\s*:\s*true/.test(raw), cover: /"cover"\s*:\s*true/.test(raw), hints: [], broken: true }; }
const str = (v, n) => typeof v === 'string' ? v.replace(/[{}<>"“”]/g, '').trim().slice(0, n) : '';
const TOLD = /(군대|입대|훈련소|논산|영장)/, NOTTOLD = /(농담|아니|안 가|뻥|구라)/;
// 말을 치거나 보기에서 고른다
function typed(A, left, hints, keep, first) {
  return new Promise(r => {
    const f = el('form'), x = el('input'), b = el('button', '말한다'), h = el('button', '보기'), out = el('button', A.outs || '그만 이야기한다'), info = el('div', `${A.info} ${A.n > 1 ? `${NUM[left]} 번${left < A.n ? ' 더' : ''} 말할 수 있다.` : ''}`); info.id = 'info'; h.type = out.type = 'button';
    x.maxLength = 120; x.placeholder = A.hold; x.setAttribute('aria-label', '할 말'); x.autocomplete = 'off'; x.value = keep || ''; f.append(x, b); const go = t => { audio(); unlock(); $('act').replaceChildren(); r(t); };
    f.onsubmit = e => { e.preventDefault(); if (x.value.trim()) go(x.value.trim()); }; out.onclick = () => { $('act').replaceChildren(); r(''); };
    h.onclick = () => { $('act').className = 'col'; $('act').replaceChildren(...hints.map(t => { const q = el('button', t); q.onclick = () => go(t); return q; }), (() => { const q = el('button', '직접 쓴다'); q.onclick = () => put(); return q; })()); };
    const put = () => { $('act').className = ''; $('act').replaceChildren(info, f, h, ...(first && !A.free ? [] : [out])); if (matchMedia('(hover:hover)').matches) x.focus(); }; put();
  });
}
function failed(e) { if (!ask) return e.message === 'Failed to fetch' ? '대화 프로그램이 꺼져 있습니다. 실행 창을 확인해 주세요.' : e.message; return webErr(e); }
async function sayLoud(who, t) { if (!sound) return; if (PACK) { try { readOut(SPEAK[who], t); } catch { } } else { const b = await voice({ who, t }); if (b && sound) playBuf(b); } }
const GONE = {}; // 대답을 받을 수 없어 처음 화면으로 돌아간다

async function duel(id) {
  if (id === 'party') return party(); if (id === 'radio') return radio();
  const W = S.two, A = ASKS[id], who = A.who, nm = KO[who], girl = GIRLS.includes(who), L = [], sys = promptOne(id); let hints = A.hints, keep = '', used = 0;
  while (used < A.n) {
    const t = await typed(A, A.n - used, hints, keep, !used); hush(); if (!t) break; keep = '';
    const left = A.n - used - 1, tail = `\n\n(${A.n}번 가운데 ${used + 1}번째 말이다. ${left ? '대답하고 더 파고든다.' : '이번이 마지막이다. 더 묻지 않고 한마디 하고 대화를 끝낸다.'} 첫 줄은 대사, 둘째 줄은 @@ JSON.)`;
    const msgs = [...L, { role: 'user', content: '현우: ' + t + tail }]; msgs[0] = { role: 'user', content: sys + '\n\n여기부터 현우가 말한다.\n\n' + msgs[0].content };
    text('나', t); const ctl = new AbortController; let shown2 = '', face, m; const slow = setTimeout(() => { if (!shown2) text(nm, '...'); }, 900);
    try {
      const draw = raw => { const a = raw.split('@@')[0].split(/\n\s*\{/)[0], f = faceOf(a), s = clean(a).replace(new RegExp(`^${nm}\\s*:\\s*`), ''); if (f && f !== face) paint(face = f); if (/[가-힣]/.test(s) && s !== shown2) text(nm, shown2 = s); };
      const raw = await brain(msgs, ctl.signal, draw); draw(raw); if (!shown2) throw Error('대답을 받지 못했습니다. 다시 말해 주세요.'); m = meta(raw); L.push({ role: 'user', content: '현우: ' + t }, { role: 'assistant', content: raw.trim() });
    } catch (e) { clearTimeout(slow); note(failed(e)); if (ask && !LIVE) throw GONE; keep = t; text('', '못 들은 것 같다.'); continue; }
    clearTimeout(slow); used++; W.n++; sayLoud(nm, shown2); W.heard.push('현우: ' + t, `${nm}: ${shown2}`);
    const told = m.broken ? TOLD.test(t) && !NOTTOLD.test(t) : m.told === true;
    const after = async () => { text(nm, shown2 + ' ▼'); await next(); skip = null; hush(); };
    if (m.rude === true) { S.v['mood.' + who] = (S.v['mood.' + who] || 0) - 2; await after(); break; }
    S.v['mood.' + who] = (S.v['mood.' + who] || 0) + Math.sign(+m.mood || 0);
    if (girl) {
      if (!told && !/18n$/.test(id)) learn(who, m, t); if (m.only === true) S.v['only.' + who] = 1;
      if (told && !S.v[who + '.told']) { S.v[who + '.told'] = 1; S.v['ally.' + who] = 1; W.order.push(who); }
    } else if (who === 'mom') { S.v.cover = m.cover === true || (m.broken && /해 줘|맞장구|부탁|제발/.test(t)) ? 1 : 0; }
    hints = Array.isArray(m.hints) && m.hints.length === 3 && m.hints.every(h => str(h, 30).length > 1) ? m.hints.map(h => str(h, 30)) : A.hints;
    if (used === A.n) await after();
  }
  S.v['said.' + who] = W.echo[who] ? 1 : 0; setBook();
}
// 현우가 한 핑계를 적어 둔다. 맨 처음 한 핑계가 소문이 된다
function learn(who, m, t) {
  const W = S.two, c = str(m.claim, 80), e = str(m.echo, 30).replace(/[.!?]$/, '').replace(/다다$/, '다'); if (!c || ARMY.test(c + e)) return;
  W.claim[who] = c; if (/다$/.test(e) && !e.includes(KO[who])) W.echo[who] ||= e; W.quote[who] ||= t.slice(0, 60); (W.first ||= who);
  if (W.first === who && !W.kind) { W.kind = KINDS[m.kind] ? m.kind : 'odd'; W.thing = str(m.thing, 12) || KINDS[W.kind].thing; }
}
// 종수와 영자를 거치면서 소문이 커진다
let gossiping;
function gossip() {
  const W = S.two; if (W.r1 || gossiping) return; const K = KINDS[W.kind ||= 'odd']; W.thing ||= K.thing; for (const k in KINDS) S.v['kind.' + k] = +(k === W.kind);
  const p = `1994년 바닷가 소도시를 배경으로 한 코미디 게임이다. 스물한 살 현우가 방학에 고향에 내려와 이렇게 둘러댔다: "${W.claim[W.first] || '아무 이유도 말하지 않았다'}"${W.quote[W.first] ? `\n현우가 직접 한 말: "${W.quote[W.first]}"` : ''}
이 말이 동네에 퍼지면서 두 번 부풀려진다.
- r1: 입이 가벼운 친구 종수가 한 번 부풀린 말. 원래 말에 나온 물건이나 사람이 그대로 들어가고 수나 크기가 황당하게 커진다.
- r2: 분식집 영자 이모를 거쳐 온 동네가 믿게 된 말. r1보다 더 엉뚱하고, 들으면 바로 그림이 그려진다. ${K.need}.
둘 다 현우가 주어인데 주어는 안 쓴다. 서른 자 안쪽이고 "다"로 끝난다. "너 ○○다며"의 ○○다에 들어갈 말이라 과거형이나 현재형으로 쓴다. 동네 사람이 입으로 옮기는 쉬운 말로 쓰고 비유는 쓰지 않는다. 군대, 입대, 범죄, 야한 말은 쓰지 않는다.
보기: 원래 말이 "엄마가 김치 가져가래서 왔다"이면 {"r1":"팔월에 김장을 백 포기나 했다","r2":"김치를 실어 가려고 트럭을 불렀다"}
JSON 한 줄만 쓴다.`;
  const ctl = new AbortController; setTimeout(() => ctl.abort(), 45000);
  gossiping = brain([{ role: 'user', content: p }], ctl.signal).then(raw => { const o = JSON.parse(/\{[\s\S]*?\}/.exec(raw)[0]), good = v => { v = str(v, 60).replace(/[.!]$/, ''); return /^[가-힣0-9 ,]{5,42}다$/.test(v) && !ARMY.test(v) && !/죽었|죽는|자살/.test(v) ? v : ''; }; W.r1 = good(o.r1) || K.r1; W.r2 = good(o.r2) || K.r2; }).catch(() => { }).finally(() => { W.r1 ||= K.r1; W.r2 ||= K.r2; gossiping = null; });
}

// ── 여러 사람이 한꺼번에 대답하는 자리
const MANY = names => `출력
한 줄에 한 사람씩 "이름: [표정]대사"로 쓴다. 이름은 ${names} 가운데서만 쓴다. ${FACE}`;
async function crowd(A, sys, tail, L, t, left, names) {
  const msgs = [...L, { role: 'user', content: `현우: ${t}\n\n(${tail})` }]; msgs[0] = { role: 'user', content: sys + '\n\n' + msgs[0].content }; text('나', t); const ctl = new AbortController, slow = setTimeout(() => text('', '모두 현우를 본다.'), 1200);
  try {
    const raw = await brain(msgs, ctl.signal), rows = raw.split('@@')[0].split('\n').map(l => new RegExp(`^\\W*(${names.join('|')})\\W*:\\s*(.+)`).exec(l.trim())).filter(Boolean).map(m => ({ who: m[1], ex: faceOf(m[2]), t: clean(m[2]), dyn: 1 })).filter(l => /[가-힣]/.test(l.t) && l.t.length < 160).slice(0, 5);
    if (!rows.length) throw Error('대답을 받지 못했습니다. 다시 말해 주세요.'); L.push({ role: 'user', content: '현우: ' + t }, { role: 'assistant', content: raw.trim() }); S.two.n++; S.two.heard.push('현우: ' + t, ...rows.map(l => `${l.who}: ${l.t}`)); clearTimeout(slow); return { rows, m: meta(raw) };
  } catch (e) { clearTimeout(slow); note(failed(e)); if (ask && !LIVE) throw GONE; text('', '못 들은 것 같다.'); return null; }
}
async function radio() {
  const A = { n: 1, info: '하경이 가게 앞 스피커로 읽어 준다.', hold: '사연을 쓴다', outs: '사연은 안 쓴다', free: 1 }, hints = ['거짓말을 했는데 일이 커졌어요', '친구가 화났는데 왜 화났는지 모르겠어요', '좋아하는 사람이 제 말을 안 믿어요'], names = ['하경', '미주', '서희', '종수', '영자'];
  const sys = `${RULE}\n\n인물\n- ${ME.hk}\n- ${ME.mj}\n- ${ME.sh}\n- ${ME.js}\n- ${ME.yj}\n\n지금\n1994년 8월 17일 저녁. 하경이 소리사 가게 앞 스피커로 사연을 읽어 준다. 현우가 써낸 사연이다. 길 건너 새로나 비디오의 미주, 옆 골목 정시당의 서희, 분식집의 영자와 종수까지 다 듣는다. 모두 누가 쓴 사연인지 금방 알아챈다.\n첫 줄은 하경이 "다음 사연입니다."로 시작해서 사연을 그대로 읽는다. 둘째 줄은 하경이 진행자처럼 한마디 놀린다. 그다음 두 줄은 길에서 들은 사람이 스피커에 대고 소리친다. 사연의 낱말을 집어서 엉뚱하게 따진다. 마지막 줄은 하경이 그 말을 받아 짧게 마무리한다. 욕이나 야한 사연이면 하경이 "이 사연은 못 읽겠습니다."라고만 한다.\n\n${MANY(names.join(', '))} 모두 다섯 줄이다. 그다음 줄에 @@{"rude":false}를 쓴다.\n\n현우가 써낸 사연`;
  let keep = ''; for (; ;) { const t = await typed(A, 1, hints, keep, true); if (!t) { S.v.radio = 0; return; } const r = await crowd(A, sys, '이 사연을 읽는다. 다섯 줄로 쓴다.', [], t, 0, names); if (!r) { keep = t; continue; } S.v.radio = 1; S.two.quote.radio = r.m.rude === true ? '' : t.slice(0, 60); await rowsOut(r.rows, 'record'); return; }
}
async function rowsOut(rows, p) { for (const [i, l] of rows.entries()) { if (p === 'snack') paint(l.ex === 'angry' ? 'glare' : 'ramen'); await line({ ...l, ex: '' }, rows[i + 1]); } hush(); }
async function party() {
  const W = S.two, names = ['미주', '서희', '하경', '영자', '종수'], K = KINDS[W.kind], not = GIRLS.filter(w => !S.v[w + '.told']), yes = GIRLS.filter(w => S.v[w + '.told']);
  const A = { n: 4, info: '모두 현우가 대답하기를 기다린다.', hold: '다 믿을 말을 한다' }, base = ['다 맞는 말이야. 이유가 여러 개야', '면 불어. 먹고 얘기하자', '나 이십삼일에 군대 가']; let hints = base, keep = '', used = 0; const L = [];
  const help = { mj: '미주는 나서서 대신 둘러대다가 일을 더 키운다', sh: '서희는 거짓말을 못 해서 갑자기 시계 얘기로 말을 돌린다', hk: '하경은 너무 그럴듯한 이야기를 지어내서 현우가 외울 것이 늘어난다' };
  const pair = not.filter(w => W.claim[w]).slice(0, 2);
  const sys = `${RULE}\n\n인물\n- ${ME.mj}\n- ${ME.sh}\n- ${ME.hk}\n- ${ME.yj}\n- ${ME.js}\n\n지금\n1994년 8월 18일 저녁, 영자네 분식집에서 라면을 먹는다. 현우 맞은편에 미주, 서희, 하경이 나란히 앉아 있다.\n동네에 도는 소문: 현우가 ${W.r2}\n각자 현우에게 들은 말\n${GIRLS.map(w => `- ${KO[w]}: ${heardOf(w)}`).join('\n')}\n${yes.length ? `현우가 군대에 간다는 것을 아는 사람: ${yes.map(w => KO[w]).join(', ')}, 종수. 아는 사람은 현우 편이다. ${yes.map(w => help[w]).join('. ')}. ${yes.length > 1 ? '이 사람들은 서로 자기만 아는 줄 알아서 상대가 왜 저렇게 나서는지 수상해한다.' : ''}` : '현우가 군대에 간다는 것을 아는 사람은 종수뿐이다.'}\n${not.length ? `모르는 사람: ${not.map(w => KO[w]).join(', ')}, 영자. 앞뒤가 안 맞는 것을 짚는다.` : '영자는 모른다.'}\n종수는 도와주려다가 꼭 일을 망친다. 이십삼일이라는 날짜가 튀어나올 뻔하다가 삼킨다. 종수도 비밀이 있지만 아무도 그것을 말하지 않는다. 아는 사람도 군대라는 말은 입 밖에 내지 않는다.\n\n바로 앞에서 오간 말\n${W.heard.slice(-5).join('\n')}\n\n${MANY(names.join(', '))} 두 줄에서 네 줄까지 쓴다. 서로 말을 받아친다. 그다음 줄에 @@ 뒤에 한 줄짜리 JSON을 쓴다.\n@@{"told":false,"caught":false,"rude":false,"hints":["","",""]}\n- told: 현우가 모두 앞에서 군대에 간다고 말했으면 true.\n- caught: 지금까지 현우가 한 말이 서로 안 맞아서 모르는 사람이 더는 믿을 수 없으면 true. 말이 되거나 웃겨서 넘어갈 만하면 false.\n- hints: 현우가 다음에 칠 만한 말 세 개. 열여덟 자 안쪽. 차례로 뻔뻔한 핑계, 웃기는 말, 솔직한 말.`;
  const steps = [
    pair.length > 1 ? `현우 말에 한 사람이 되묻고, 이어서 ${KO[pair[0]]}와 ${KO[pair[1]]}가 서로 들은 말을 맞춰 보다가 다른 것을 알아챈다. 마지막 줄은 현우에게 어느 쪽이 맞느냐고 묻는다.` : pair.length ? `현우 말에 한 사람이 되묻고, 이어서 ${KO[pair[0]]}가 자기가 들은 말과 소문이 다르다고 짚는다. 마지막 줄은 현우에게 묻는다.` : '영자가 소문을 하나하나 캐묻고 아는 사람들이 엉망으로 둘러댄다. 마지막 줄은 영자가 현우에게 묻는다.',
    `${yes.length ? `${yes.map(w => KO[w]).join('와 ')}가 끼어들어 현우를 돕는다. ` : ''}종수가 도와준다고 한마디 했다가 일을 더 꼬이게 만든다. 마지막 줄은 현우에게 묻는다.`,
    '현우 말에 반응한 다음, 마지막 줄은 영자가 "그래서 언제 올라가는데?" 하고 묻는다.',
    '마지막이다. 현우 말에 각자 한마디씩 반응하고 끝낸다. 더 묻지 않는다. caught를 신중하게 정한다.'];
  for (S.v.party = 0; used < 4;) {
    const t = await typed(A, 4 - used, hints, keep, true); hush(); keep = ''; const r = await crowd(A, sys, `네 번 가운데 ${used + 1}번째 말이다. ${steps[used]} 현우가 군대에 간다고 말했으면 이 지시는 버리고 놀란 반응 두 줄만 쓴다.`, L, t, 4 - used, names); if (!r) { keep = t; continue; }
    used++; const told = r.m.broken ? TOLD.test(t) && !NOTTOLD.test(t) : r.m.told === true;
    if (told) { S.v.party = 1; return; } await rowsOut(r.rows, 'snack');
    if (r.m.rude === true) { S.v.party = 2; return; } S.v.party = r.m.caught === true ? 2 : 3; hints = Array.isArray(r.m.hints) && r.m.hints.length === 3 ? r.m.hints.map((h, i) => str(h, 30) || base[i]) : base;
  }
}

// ── 이틀의 순서
const freshTwo = () => { const s = fresh(); s.day = 17; s.step = 1; Object.assign(s.v, { 'hk.name': 1 }); for (const k of ['미주1', '서희1', '하경1', '종수1']) s.seen[k] = 1; s.two = { stage: 0, n: 0, claim: {}, echo: {}, quote: {}, heard: [], order: [], been: [], first: '', kind: '', thing: '', r1: '', r2: '' }; return s; };
const at2 = (d, slot) => { S.day = d; S.step = DAYS[d].indexOf(slot); head(); }, SHOP = { mj: '새로나 비디오', sh: '정시당', hk: '소리사' };
async function pick2(q, girls, extra = []) { show('map', LIGHT[slot()]); $('map').hidden = true; head(); text('', q); const w = await menu([...girls.map(g => [`${g === 'hk' && S.day === 18 ? '등대 언덕' : SHOP[g]}으로 간다`.replace('비디오으로', '비디오로').replace('소리사으로', '소리사로'), g, KO[g]]), ...extra], true); return w; }
const STAGES = [
  async () => { at2(17, '낮'); await scene('이틀시작'); },
  async () => { at2(17, '낮'); const w = await pick2('누구한테 먼저 갈까?', ['mj', 'sh']); S.two.a = w; S.v.second = 0; await scene(`이틀${KO[w]}17`); if (S.two.first) gossip(); },
  async () => { at2(17, '오후'); S.v.second = S.v['said.' + S.two.a] ? 1 : 0; await scene(`이틀${S.two.a === 'mj' ? '서희' : '미주'}17`); if (S.two.first) gossip(); },
  async () => { at2(17, '저녁'); await scene('이틀하경17'); gossip(); },
  async () => { at2(17, '밤'); gossip(); if (gossiping) { show('home', 'night'); text('', '저녁상을 차리는 소리가 난다.'); await Promise.race([gossiping, nap(ask ? 15000 : 45000)]); const K = KINDS[S.two.kind]; S.two.r1 ||= K.r1; S.two.r2 ||= K.r2; } await scene('이틀밤17'); },
  async () => { S.day = 18; S.step = 0; await scene('이틀아침_' + { food: '먹을것', sick: '아픈사람', money: '돈', work: '일', love: '여자', odd: '엉뚱' }[S.two.kind]); },
  ...['낮', '오후'].map((s, i) => async () => { at2(18, s); const left = GIRLS.filter(w => !S.v[w + '.told'] && !S.two.been.includes(w)); if (!left.length || S.two.home) return; const w = await pick2(i ? '한 군데 더 들를 수 있다.' : '저녁에는 세 사람이 다 모인다. 그 전에 누구한테 갈까?', left, [['아무 데도 안 간다', '']]); if (!w) { S.two.home = 1; return; } S.two.been.push(w); await scene(`이틀${KO[w]}18`); }),
  async () => { at2(18, '!라면파티'); await scene('이틀파티'); },
  async () => { at2(18, '밤'); S.v.many = +(S.two.order.length > 1); const w = S.two.order[0] || (S.v.party === 1 ? GIRLS.toSorted((a, b) => (S.v['mood.' + b] || 0) - (S.v['mood.' + a] || 0))[0] : 'js'); await scene('이틀밤_' + KO[w]); },
];
async function playTwo() {
  $('card').hidden = true; $('book').hidden = false; busy = true;
  try { while (S.two.stage < STAGES.length) { S.at = ''; save(); setBook(); await STAGES[S.two.stage](); S.two.stage++; } } catch (e) { if (e !== GONE) throw e; return title(); }
  await endTwo();
}
async function endTwo() {
  hush(); const W = S.two, c = $('card'), knew = GIRLS.filter(w => S.v['ally.' + w]).map(w => KO[w]); store.set(TWO, null); $('book').hidden = true; $('notes').hidden = true; show('title', 'dusk'); c.hidden = false; c.className = 'front two';
  c.replaceChildren(el('h1', '8월 18일까지'), ...[['현우가 한 말', W.quote[W.first] || '아무 말도 안 했다'], ['종수가 옮긴 말', W.r1], ['온 동네가 아는 말', W.r2]].flatMap(([a, b]) => [el('p', a, 'got'), el('p', b)]));
  text('', `${knew.length ? `직접 듣고 편이 된 사람: ${knew.join(', ')}` : '아무에게도 먼저 말하지 않았다.'}\n현우가 친 말: ${W.n}번\n다른 말을 치면 소문도, 아침에 찾아오는 사람도 달라진다.`); await menu([['처음 화면으로', 1]]); await title();
}
function bookTwo(h, p) {
  const W = S.two; h('내가 한 말'); let any = 0; for (const w of GIRLS) if (S.v[w + '.told']) { p(`${KO[w]}: 군대 간다고 말했다`); any = 1; } else if (W.claim[w]) { p(`${KO[w]}: ${W.claim[w]}`); any = 1; } if (!any) p('아직 없다.');
  if (S.day > 17 && W.r2) { h('동네에 도는 소문'); p(`현우가 ${W.r2}`); } h('기차'); p('23일 화요일 아침 여섯 시 사십 분');
}
async function startTwo(old) {
  if (!LIVE) { text('', '대답할 준비를 하고 있다.'); for (let i = 0; i < 40 && !LIVE; i++) await nap(200); } if (!LIVE) { await title(); text('', '지금은 대답을 받을 수 없어서 채팅판을 열지 못했다. 클로드에 로그인한 화면에서 링크를 열면 된다.'); return; }
  S = old || freshTwo(); await playTwo();
}
