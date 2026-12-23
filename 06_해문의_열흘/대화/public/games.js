'use strict';
// 가게 일 세 가지. 끝나면 잘한 정도를 숫자로 돌려준다.
const GAME = {
  async mj() { // 손님 말을 듣고 비디오 찾기
    const Q = [
      ['손님', '남자가 막 뛰어다녀. 비가 오는데 뛰어. 근데 마지막에 여자가 안 와.', [['소나기 정거장', '떠나는 여자를 붙잡으러 한 남자가 빗속을 달린다', 1], ['달려라 강 형사', '사흘 밤낮으로 범인을 쫓는 형사 이야기'], ['우산 도둑', '비 오는 날마다 우산이 사라지는 동네의 소동']]],
      ['세탁소', '개가 나와. 근데 개가 주인공은 아니야. 애들이랑 볼 건데 저번엔 애가 울었어, 무서워서.', [['명견 번개', '도둑 잡는 개 번개의 대활약'], ['지하실의 그 집', '이사 온 가족. 개만 지하실을 보고 짖는다'], ['할아버지의 목장', '할아버지와 손자, 그리고 늙은 개가 보내는 여름', 1]]],
      ['약국', '우리 딸이 무섭다고 했는데 보니까 울고 있더라고. 할머니가 나온대.', [['우물가의 여인', '한밤중 우물에서 들려오는 웃음소리'], ['막차 마중', '세상을 떠난 할머니가 밤마다 정류장에서 손자를 기다린다', 1], ['할머니는 태권왕', '칠순 할머니가 불량배를 물리치는 대소동']]],
    ];
    let good = 0;
    for (const [who, t, xs] of Q) {
      await line({ who, t }); text(who, t); const a = [...xs].sort(() => Math.random() - .5);
      if (await menu(a.map(([n, d, y]) => [n, y || 0, d]), true)) { good++; await line({ who, t: ['어, 이거야! 이거!', '맞아, 맞아. 이거 찾았어.', '그래, 이 할머니!'][good - 1] }); }
      else await line({ who, t: '이거 아닌 것 같은데... 일단 줘 봐.' });
    }
    return good;
  },
  async sh(lv) { // 뜯은 순서를 보고 거꾸로 끼우기
    const parts = ['유리', '바늘', '문자판', '톱니바퀴', '태엽', ...(lv > 1 ? ['추'] : [])], order = [parts[0], parts[1], parts[2], ...parts.slice(3).sort(() => Math.random() - .5)];
    for (const [i, x] of order.entries()) { text('서희', `${['첫 번째', '두 번째', '세 번째', '네 번째', '다섯 번째', '여섯 번째'][i]}, ${x}.`); $('act').className = ''; $('act').replaceChildren(...order.slice(0, i + 1).map(y => el('div', y, y === x ? 'part on' : 'part'))); await nap(1150); }
    let clean = 1; const need = [...order].reverse(), done = [];
    while (need.length) {
      text('서희', done.length ? `${done.join(', ')}. 다음은?` : '이제 거꾸로. 제일 나중에 뺀 것부터.');
      const c = await menu([...need].sort().map(x => [x, x])); if (c === need[0]) done.push(need.shift()); else { clean = 0; await line({ who: '서희', t: '아니야. 그건 나중에.' }); }
    }
    return clean;
  },
  async hk() { // 들려준 가락을 똑같이 누르기
    const N = ['도', '레', '미', '파', '솔'], F = [72, 74, 76, 77, 79], who = S.v['hk.name'] ? '하경' : '점원', H = who === '하경'; let good = 0;
    const beep = i => { if (ac) tone(ac, vol, 'triangle', F[i], ac.currentTime + .02, .42, .3); };
    for (const tune of [[0, 2, 4], [4, 4, 2, 1], [0, 1, 2, 4, 2]]) {
      const keys = N.map((n, i) => { const b = el('button', n, 'key'); b.dataset.i = i; return b; }); $('act').className = 'keys'; $('act').replaceChildren(...keys);
      text(who, H ? '들어 봐.' : '들어 보세요.'); await nap(700); for (const i of tune) { beep(i); keys[i].classList.add('on'); await nap(430); keys[i].classList.remove('on'); await nap(130); }
      text(who, H ? '자, 눌러 봐.' : '자, 눌러 보세요.'); let hit = true;
      for (const want of tune) { const i = await new Promise(r => keys.forEach((b, j) => { b.onclick = () => { audio(); r(j); }; })); beep(i); keys[i].classList.add('on'); setTimeout(() => keys[i].classList.remove('on'), 200); if (i !== want) { hit = false; break; } }
      await nap(450); $('act').replaceChildren(); if (hit) good++; await line({ who: '할아버지', t: hit ? ['그려, 그려. 그다음은?', '맞어. 그렇게 가는 거여.', '딴 따단 딴! 그려!'][good - 1] : '아녀, 거기가 아녀.' });
    }
    return good;
  },
};
