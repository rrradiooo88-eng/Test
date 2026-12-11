// 갈림길 여관 — dialogue graph. Each node: lines, optional act(G), choices.
// choice: { t, go | end, need(G), check:{ skill, dc, adv(G) }, pass, fail, act(G), once }
'use strict';
var STORY = {
  /* ---------- arrival ---------- */
  arrival: { lines: [
    ['sys', '밤. 세 갈래 길이 만나는 곳, 갈림길.'],
    ['kai', '등불탑이… 꺼져 있네. 이 길은 밤새 불이 켜져 있다고 들었는데.'],
    ['lira', '불 꺼진 등불만큼 쓸쓸한 것도 없지. …잠깐, 탑 주위로 뭔가 날아다녀.'],
    ['doyun', '거기 여행자들! 물러서요, 그을음 박쥐예요! 사흘째 저것들이…!'],
    ['owen', '도망칠 순 없겠군. 둘 다, 준비해.']
  ], act: function (G) { G.fight('bats', 'batsWon'); } },
  batsWon: { lines: [
    ['doyun', '휴… 고마워요. 등불이 꺼진 뒤로 밤마다 저것들이 탑을 맴돌아요.'],
    ['owen', '등불은 왜 꺼진 겁니까?'],
    ['doyun', '저도 잘 몰라요. 여관 하나 씨나 마루 할머니께 물어보세요. 여관은 저기, 탑 서쪽이에요.']
  ], act: function (G) { G.quest('main', '여관 주인 하나에게 등불탑 이야기를 듣는다'); G.toast('주변 사람을 눌러 대화할 수 있다'); } },

  /* ---------- the inn ---------- */
  hana: { bg: 'interior', first: 'hanaFirst', lines: [['hana', '갈림길 여관에 어서 오세요. 오늘은 뭘 드릴까요?']], choices: [
    { t: '쉬어 가고 싶어요. (HP와 주문 모두 회복)', go: 'hanaRest' },
    { t: '회복 물약을 살게요. (25냥)', need: function (G) { return G.gold() >= 25; }, act: function (G) { G.gold(-25); G.give('potion', 1); }, go: 'hanaBuy' },
    { t: '토비를 데려왔어요.', need: function (G) { return G.flag('tobySaved') && !G.flag('tobyThanks'); }, go: 'hanaToby' },
    { t: '등불 심장을 찾았어요.', need: function (G) { return G.has('heart') && !G.flag('hanaHeart'); }, go: 'hanaHeart' },
    { t: '다녀올게요.', end: true }
  ] },
  hanaFirst: { bg: 'interior', lines: [
    ['hana', '어서 오세요, 갈림길 여관이에요! …어머, 박쥐랑 싸우셨어요? 앉으세요, 차부터 내올게요.'],
    ['lira', '차는 고맙지만 이야기가 더 급해요. 탑 불은 왜 꺼진 거예요?'],
    ['hana', '사흘 전 밤이었어요. 탑 꼭대기의 "등불 심장"이 감쪽같이 사라졌어요. 그날부터 북쪽 옛 갱도에서 검댕이 피어올라요.'],
    ['hana', '그리고… 우리 토비가요. 자기가 탑을 다시 밝히겠다고 동쪽 숲으로 기름을 구하러 갔는데, 어제부터 소식이 없어요.'],
    ['kai', '숲이라면 동쪽 길이죠. 찾아볼게요.'],
    ['hana', '정말요? …고마워요. 숲엔 늑대가 많아요. 등불 이야기는 마루 할머니가 저보다 훨씬 잘 아세요. 여관 앞에 계실 거예요.']
  ], act: function (G) { G.set('metHana'); G.quest('main', '등불 심장을 되찾고 등불탑을 다시 밝힌다'); G.quest('toby', '동쪽 숲에서 하나의 아들 토비를 찾는다'); }, go: 'hana' },
  hanaRest: { bg: 'interior', lines: [['hana', '2층 끝방 쓰세요. 이불은 방금 말렸어요.'], ['sys', '따뜻한 침대에서 하룻밤을 쉬었다. HP와 주문 슬롯, 기술이 모두 회복됐다.']], act: function (G) { G.rest(); }, go: 'hana' },
  hanaBuy: { bg: 'interior', lines: [['hana', '여기요. 쓴맛이 좀 있지만 효과는 확실해요.']], go: 'hana' },
  hanaToby: { bg: 'interior', lines: [
    ['hana', '토비가 들어오자마자 안아 줬어요. …그리고 엄청 혼냈죠.'],
    ['hana', '정말 고마워요. 이건 제가 모아 둔 거예요. 사양하지 마세요.'],
    ['sys', '금화 60냥과 회복 물약 2개를 받았다.']
  ], act: function (G) { G.set('tobyThanks'); G.gold(60); G.give('potion', 2); }, go: 'hana' },
  hanaHeart: { bg: 'interior', lines: [['hana', '그게… 등불 심장이에요? 세상에. 어서 보라에게 가져가 주세요. 탑 아래에서 기다리고 있어요.']], act: function (G) { G.set('hanaHeart'); }, go: 'hana' },

  /* ---------- elder ---------- */
  maru: { first: 'maruFirst', lines: [['maru', '또 왔구먼. 이 늙은이에게 더 물어볼 게 있나?']], choices: [
    { t: '[역사] 그 약속에 대한 기록이 남아 있나요?', check: { skill: '역사', dc: 12 }, pass: 'maruLorePass', fail: 'maruLoreFail', once: 'maruLore' },
    { t: '용을 다시 재울 방법이 있나요?', go: 'maruSleep', once: 'maruSleepQ' },
    { t: '누가 심장을 가져갔을까요?', go: 'maruWho', once: 'maruWhoQ' },
    { t: '고맙습니다.', end: true }
  ] },
  maruFirst: { lines: [
    ['maru', '젊은이들, 이 늙은이 얘기 좀 들어 보겠나. 저 탑의 불은 그냥 불이 아니야.'],
    ['maru', '아주 먼 옛날 갱도 깊은 곳에 "그을음 용"이 살았지. 사람들은 용과 약속을 했어. 용이 산의 불을 지켜 주면, 우리는 등불로 그 잠을 달래 주기로.'],
    ['lira', '그럼 등불 심장이… 용을 잠재우는 열쇠였던 거네요.'],
    ['maru', '그래. 불이 꺼진 지 사흘. 용이 뒤척이는 소리가 땅 밑에서 들려.']
  ], act: function (G) { G.set('lore'); }, go: 'maru' },
  maruLorePass: { lines: [
    ['maru', '오호, 그 옛 문장을 아는구먼. 그래, 용은 원래 갈림길의 수호자였어. 빛을 먹고 살지. 빛이 끊기면 굶주려서 미쳐 가.'],
    ['maru', '그리고 기억해 두게. 그을음은 해의 빛에 약해. 사제의 빛이라면 그 비늘을 깊이 태울 수 있을 거야.'],
    ['sys', '그을음 용의 약점을 알아냈다. 광휘 피해가 두 배로 들어간다.']
  ], act: function (G) { G.set('weak'); }, go: 'maru' },
  maruLoreFail: { lines: [['maru', '글쎄… 기억이 가물가물하구먼. 미안하네, 나이가 들어서.']], go: 'maru' },
  maruSleep: { lines: [
    ['maru', '심장을 되찾아 탑에 올리고, 보라에게 기름을 넣게 하게. 탑이 다시 타오르면 용은 잠들 거야.'],
    ['maru', '혹시 깨어난 용과 마주치거든… 해의 노래를 불러 주게. 오래된 자장가처럼. 심장을 품에 안고서.'],
    ['sys', '용을 노래로 재울 수 있을지도 모른다. (용 앞에서 종교 판정에 이점)']
  ], act: function (G) { G.set('sleepHint'); }, go: 'maru' },
  maruWho: { lines: [['maru', '사흘 전 밤, 문 영감이 늦게까지 탑 근처를 서성였다더군. 연못가에서 밤낚시하는 그 영감 말이야.']], act: function (G) { G.set('suspectMoon'); G.quest('heart', '연못가의 문 영감에게 그날 밤 일을 묻는다'); }, go: 'maru' },

  /* ---------- smith ---------- */
  dor: { lines: [['dor', '하! 박쥐 잡은 게 당신들이야? 좋아, 좋아. 이 도르랑 팔씨름 한 판 어때? 이기면 30냥!']], choices: [
    { t: '[운동] 팔씨름이라면 자신 있지.', check: { skill: '운동', dc: 14 }, pass: 'dorWin', fail: 'dorLose', once: 'arm' },
    { t: '갱도에 대해 아는 게 있어?', go: 'dorMine' },
    { t: '나중에.', end: true }
  ] },
  dorWin: { lines: [['dor', '크하하! 손목이 끊어지는 줄 알았네! 약속은 약속이지. 여기 30냥!']], act: function (G) { G.gold(30); }, go: 'dor' },
  dorLose: { lines: [['dor', '아직 멀었구먼! 대신 이건 공짜로 알려 주지. 해골한텐 칼보다 망치야. 뼈는 두들겨야 부서져.']], go: 'dor' },
  dorMine: { lines: [['dor', '북쪽 옛 갱도는 철문으로 잠가 뒀어. 열쇠는 원래 문 영감이 갖고 있었지. 그 영감, 젊을 땐 광부였거든.']], act: function (G) { G.set('suspectMoon'); }, go: 'dor' },

  doyun: { lines: [['doyun', '탑 근처는 제가 지킬게요. 북쪽 갱도는 철문으로 잠겨 있어요. 열쇠는… 글쎄요.']] },
  miu: { lines: [['miu', '우리 솜이는 밤마다 탑 쪽을 보고 울어요. 불이 꺼진 뒤로 계속요.']], choices: [
    { t: '[동물 조련] 고양이를 쓰다듬는다.', check: { skill: '동물 조련', dc: 10 }, pass: 'miuPass', fail: 'miuFail', once: 'cat' },
    { t: '불은 곧 다시 켜질 거야.', end: true }
  ] },
  miuPass: { lines: [['miu', '와, 솜이가 골골거려요! 솜이가 좋아하는 사람은 착한 사람이에요. 이거 가져가요, 아빠가 숨겨 둔 거예요.'], ['sys', '회복 물약을 받았다.']], act: function (G) { G.give('potion', 1); } },
  miuFail: { lines: [['sys', '솜이가 하악질을 하고 미유 품으로 파고들었다.'], ['miu', '솜이가 낯을 가려요…']] },

  /* ---------- tinkerer ---------- */
  bora: { lines: [['bora', '탑을 다시 켤 수 있냐고? 당연하지! 내가 이 탑 톱니 하나하나 다 닦았거든.']], choices: [
    { t: '심장과 기름을 가져왔어. 불을 켜 줘!', need: function (G) { return G.has('heart') && G.has('oil'); }, go: 'relight' },
    { t: '무엇이 필요하지?', go: 'boraNeed' },
    { t: '또 올게.', end: true }
  ] },
  boraNeed: { lines: [function (G) {
    if (G.has('heart')) return ['bora', '심장은 됐고… 기름! 토비가 말하던 반딧불 기름이 있어야 불이 오래 가. 토비는 동쪽 숲에 갔어.'];
    if (G.has('oil')) return ['bora', '기름은 최고급이네! 근데 심장 수정이 없으면 불을 붙여도 금방 꺼져. 심장을 찾아 줘.'];
    return ['bora', '두 가지야. 탑 꼭대기에 끼울 "등불 심장", 그리고 오래 타는 기름. 토비가 반딧불 기름을 구하러 숲에 갔는데…'];
  }], go: 'bora' },
  relight: { lines: [
    ['bora', '심장, 확인! 기름, 확인! 자, 다들 물러서!'],
    ['sys', '보라가 탑 꼭대기로 올라가 심장을 끼우고 기름을 붓는다. 톱니가 맞물리는 소리.']
  ], act: function (G) { G.relight(); } },

  /* ---------- the fisherman ---------- */
  moon: { first: 'moonFirst', lines: [['moon', '또 너희냐. 고기 다 도망가잖아.']], choices: [
    { t: '[통찰] (그의 표정을 살핀다)', need: function (G) { return !G.flag('confess'); }, check: { skill: '통찰', dc: 12 }, pass: 'moonLie', fail: 'moonBlank', once: 'moonInsight' },
    { t: '토비가 그날 밤 탑에서 내려오는 당신을 봤대요.', need: function (G) { return G.flag('tobyTold') && !G.flag('confess'); }, go: 'moonConfess' },
    { t: '[설득] 마을이 위험해요. 진실을 말해 주세요.', need: function (G) { return !G.flag('confess'); }, check: { skill: '설득', dc: 15, adv: function (G) { return G.flag('moonLie'); } }, pass: 'moonConfess', fail: 'moonNo', once: 'moonPers' },
    { t: '[위협] 검댕이 마을까지 내려오면 당신 낚싯대도 끝이야.', need: function (G) { return !G.flag('confess'); }, check: { skill: '위협', dc: 14, adv: function (G) { return G.flag('moonLie'); } }, pass: 'moonConfess', fail: 'moonAngry', once: 'moonInt' },
    { t: '50냥이면 기억이 날까요?', need: function (G) { return !G.flag('confess') && G.gold() >= 50; }, act: function (G) { G.gold(-50); }, go: 'moonConfess' },
    { t: '방해해서 미안해요.', end: true }
  ] },
  moonFirst: { lines: [['moon', '허허, 밤낚시는 이 맛이지. 뭐야, 젊은이들. 등불 심장? 그게 뭔데. 난 몰라, 낚시나 하는 늙은이야.']], go: 'moon' },
  moonLie: { lines: [['owen', '(손끝이 떨리고, 탑 쪽은 한 번도 쳐다보지 않는군. 뭔가 숨기고 있어.)'], ['sys', '문 영감이 거짓말을 하고 있다. (설득과 위협에 이점)']], act: function (G) { G.set('moonLie'); }, go: 'moon' },
  moonBlank: { lines: [['owen', '(…잘 모르겠군. 그냥 성격이 고약한 노인일지도.)']], go: 'moon' },
  moonNo: { lines: [['moon', '진실? 진실은 오늘 입질이 없다는 거야. 저리 가.']], go: 'moon' },
  moonAngry: { lines: [['moon', '협박이냐? 흥, 이 나이 먹고 무서울 게 뭐 있어!']], go: 'moon' },
  moonConfess: { lines: [
    ['moon', '……그래. 내가 했어.'],
    ['moon', '두건 쓴 녀석이 찾아왔지. 심장을 가져다주면 금화 한 자루를 준다고. 빚이 있었어. 노름빚이.'],
    ['moon', '녀석은 심장을 들고 옛 갱도로 들어갔어. 철문은… 내가 열어 줬지. 이 열쇠로.'],
    ['moon', '가져가. 이 늙은이가 할 수 있는 건 이것뿐이야. …미안하네.'],
    ['sys', '갱도 열쇠를 받았다.']
  ], act: function (G) { G.set('confess'); G.give('key', 1); G.quest('heart', '옛 갱도(마을 북쪽)로 들어가 두건 쓴 자에게서 심장을 되찾는다'); } },

  /* ---------- the mine gate ---------- */
  gate: { lines: [['sys', '녹슨 철문이 갱도 입구를 막고 있다. 자물쇠가 단단히 채워져 있다.']], choices: [
    { t: '열쇠로 연다.', need: function (G) { return G.has('key'); }, go: 'gateOpen' },
    { t: '[손재주] 자물쇠를 딴다.', check: { skill: '손재주', dc: 15 }, pass: 'gateOpen', fail: 'gatePickFail', once: 'gatePick' },
    { t: '[운동] 억지로 비틀어 연다.', check: { skill: '운동', dc: 16 }, pass: 'gateOpen', fail: 'gateForceFail', once: 'gateForce' },
    { t: '돌아간다.', end: true }
  ] },
  gateOpen: { lines: [['sys', '철문이 끼익 소리를 내며 열렸다. 차가운 바람과 함께 매캐한 검댕 냄새가 밀려 나온다.']], act: function (G) { G.openGate(); } },
  gatePickFail: { lines: [['sys', '자물쇠 안에서 무언가 뚝 부러졌다. 이제 이 방법으로는 열 수 없다.']], go: 'gate' },
  gateForceFail: { lines: [['sys', '철문은 꿈쩍도 하지 않는다. 어깨만 얼얼하다.']], go: 'gate' },

  /* ---------- the forest ---------- */
  wolves: { lines: [
    ['toby', '사, 살려 주세요! 늑대들이 안 가요!'],
    ['sys', '바위 언덕 위에 소년이 웅크리고 있다. 그 아래, 이끼 덮인 늑대들이 이를 드러내고 으르렁거린다.'],
    ['lira', '늑대 눈이 이상해. 그을음에 물든 것 같아.']
  ], choices: [
    { t: '[동물 조련] 진정해라… 우린 너희 사냥감이 아니야.', check: { skill: '동물 조련', dc: 13 }, pass: 'wolvesCalm', fail: 'wolvesFight' },
    { t: '[위협] 방패를 두드리며 크게 소리친다.', check: { skill: '위협', dc: 14 }, pass: 'wolvesFlee', fail: 'wolvesFight' },
    { t: '무기를 뽑는다!', go: 'wolvesFight' }
  ] },
  wolvesCalm: { lines: [['sys', '오웬의 낮은 목소리에 늑대들의 귀가 하나둘 내려간다. 우두머리가 마지막으로 코를 킁킁거리더니, 무리를 이끌고 숲 속으로 사라졌다.']], act: function (G) { G.dismiss('wolves'); G.after('tobyForest'); } },
  wolvesFlee: { lines: [['sys', '카이가 방패를 검으로 두드리며 고함치자, 늑대들이 움찔하더니 꼬리를 말고 흩어졌다.']], act: function (G) { G.dismiss('wolves'); G.after('tobyForest'); } },
  wolvesFight: { lines: [['sys', '늑대들이 일제히 달려든다!']], act: function (G) { G.fight('wolves', 'tobyForest'); } },
  tobyForest: { lines: [
    ['toby', '고, 고맙습니다! 저 토비예요. 여관집 아들이요.'],
    ['toby', '이거… 반딧불 버섯에서 짠 기름이에요. 이걸로 탑을 다시 밝히려고 했어요.'],
    ['sys', '등불 기름을 받았다.'],
    ['toby', '그리고요, 아무한테도 말 못 했는데… 불이 꺼진 그날 밤에 봤어요. 문 영감님이 탑 꼭대기에서 뭔가 반짝이는 걸 들고 내려오는 거요!'],
    ['toby', '전 먼저 집에 갈게요! 엄마가 걱정하실 거야.']
  ], act: function (G) { G.give('oil', 1); G.set('tobySaved'); G.set('tobyTold'); G.quest('toby', '토비를 구했다. 여관의 하나에게 알린다', true); G.moveToby(); } },
  toby: { lines: [['toby', '엄마가 엄청 혼냈어요. 그래도 꼭 안아 주셨어요! 헤헤.']] },

  /* ---------- the mine ---------- */
  hall: { lines: [
    ['cult', '여기까지 오다니. 등불지기들이 보냈나? 늦었다.'],
    ['cult', '이 심장을 군주께 바치면, 그분이 깨어나 썩어 빠진 갈림길을 깨끗이 태우실 것이다!'],
    ['sys', '두건 쓴 자의 손에서 호박색 수정이 맥박처럼 빛난다. 주위의 해골 광부들이 덜그럭거리며 일어선다.']
  ], choices: [
    { t: '[기만] 군주께서 이미 깨어나 우리를 보내셨다. 심장은 우리가 전하지.', check: { skill: '기만', dc: 14 }, pass: 'cultFlee', fail: 'cultFight' },
    { t: '[설득] 용이 깨어나면 너부터 태울 거야. 그만둬.', check: { skill: '설득', dc: 16 }, pass: 'cultFlee', fail: 'cultFight' },
    { t: '[위협] 심장을 내려놓고 꺼져. 지금.', check: { skill: '위협', dc: 15 }, pass: 'cultFlee', fail: 'cultFight' },
    { t: '말은 필요 없다.', go: 'cultFight' }
  ] },
  cultFlee: { lines: [['cult', '…정, 정말인가? 그럼… 그럼 난…!'], ['sys', '신도는 심장을 떨어뜨리고 어둠 속으로 달아났다. 하지만 해골들은 멈추지 않는다.']], act: function (G) { G.cultFlees(); G.fight('hallSkel', 'hallWon'); } },
  cultFight: { lines: [['cult', '어리석은 것들! 군주의 이름으로!']], act: function (G) { G.fight('hall', 'hallWon'); } },
  hallWon: { lines: [
    ['sys', '등불 심장을 되찾았다.'],
    ['lira', '따뜻해… 살아 있는 것처럼 뛰고 있어.'],
    ['owen', '들리나? 저 깊은 곳에서… 숨소리.']
  ], act: function (G) { G.give('heart', 1); G.quest('heart', '등불 심장을 되찾았다. 탑 아래의 보라에게 가져간다', true); G.quest('main', '등불탑을 다시 밝힌다. 갱도 깊은 곳에서 무언가 깨어나고 있다'); } },
  lair: { lines: [
    ['sys', '갱도 맨 끝, 수정이 빛나는 동굴. 검은 연기가 똬리를 틀고 있다. 두 개의 불씨 같은 눈이 떠진다.'],
    ['wyrm', '……빛 냄새. 심장의 냄새로구나.'],
    ['wyrm', '작은 것들아. 그 심장을 내게 다오. 나는 굶주렸다. 사흘을… 어둠 속에서…']
  ], choices: [
    { t: '[종교] (심장을 품고) 해의 자장가를 부른다.', need: function (G) { return G.has('heart'); }, check: { skill: '종교', dc: 15, adv: function (G) { return G.flag('sleepHint'); } }, pass: 'wyrmSleep', fail: 'wyrmRage' },
    { t: '옛 약속을 기억해? 심장을 줄 테니 산으로 돌아가.', need: function (G) { return G.has('heart') && G.flag('lore'); }, go: 'pactAsk' },
    { t: '물러서지 않겠다!', go: 'wyrmFight' }
  ] },
  pactAsk: { lines: [['sys', '심장을 용에게 넘기면 갈림길의 등불은 다시 켜지지 않는다. 정말 넘기겠는가?']], choices: [
    { t: '심장을 내민다.', go: 'pact' },
    { t: '…아니, 다시 생각하자.', go: 'lair' }
  ] },
  pact: { lines: [
    ['wyrm', '……기억한다. 작은 것들과의 약속을.'],
    ['sys', '용이 심장을 삼키자, 검은 비늘 사이로 호박색 빛이 번진다. 용은 갱도 천장을 뚫고 밤하늘로 날아올랐다.'],
    ['wyrm', '빛은 내가 가져간다. 다시는 너희 길에 내려오지 않으마.']
  ], act: function (G) { G.ending('pact'); } },
  wyrmSleep: { lines: [
    ['sys', '오웬의 낮은 노래가 동굴을 채운다. 품속의 심장이 노래에 맞춰 천천히 빛난다.'],
    ['wyrm', '……따뜻하구나… 오래된… 노래…'],
    ['sys', '그을음 용이 똬리를 풀고 깊은 잠에 빠져들었다.'],
    ['lira', '잠들었어. 이제 탑에 불만 켜면 돼. 다시는 깨지 않게.']
  ], act: function (G) { G.set('wyrm', 'sleeping'); G.sleepWyrm(); G.quest('main', '그을음 용이 잠들었다. 탑 아래의 보라에게 심장과 기름을 건넨다'); } },
  wyrmRage: { lines: [['wyrm', '노래 따위로…! 나는 굶주렸다고 했다!']], act: function (G) { G.fight('lair', 'wyrmSlain'); } },
  wyrmFight: { lines: [['wyrm', '그렇다면 빼앗을 뿐!']], act: function (G) { G.fight('lair', 'wyrmSlain'); } },
  wyrmSlain: { lines: [
    ['sys', '그을음 용이 길게 울부짖고는, 검은 재가 되어 흩어졌다.'],
    ['kai', '……끝났다.'],
    ['owen', '오래된 수호자였다지. 편히 쉬기를.'],
    ['lira', '가자. 탑에 불을 켜러.']
  ], act: function (G) { G.set('wyrm', 'slain'); G.quest('main', '그을음 용을 쓰러뜨렸다. 탑 아래의 보라에게 심장과 기름을 건넨다'); } },

  south: { lines: [['kai', '우리가 왔던 길이다. 일을 끝내기 전엔 돌아갈 수 없지.']] },
  noKey: { lines: [['sys', '철문이 잠겨 있다.']] }
};

var ENDINGS = {
  light: { title: '다시 켜진 등불', text: '등불탑이 다시 타오르자 땅 밑의 숨소리는 잦아들었다. 그을음 용은 오래된 약속 속으로 다시 잠들었고, 갈림길의 밤은 다시 따뜻해졌다. 여관 하나 씨는 그날 밤 숙박비를 받지 않았다.' },
  slayer: { title: '용을 쓰러뜨린 밤', text: '갈림길은 다시 밝아졌다. 하지만 산의 불을 지키던 오래된 수호자도 함께 사라졌다. 여관에선 오래도록 그 밤 이야기가 오갔고, 이야기 속 용은 해마다 조금씩 더 커졌다.' },
  pact: { title: '어둠과의 약속', text: '심장을 삼킨 용은 산 너머로 날아갔다. 갈림길의 등불은 다시 켜지지 않았지만, 검댕도 다시 내려오지 않았다. 사람들은 이제 저마다 작은 등불을 들고 세 갈래 길을 걷는다.' }
};
