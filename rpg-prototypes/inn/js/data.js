// 갈림길 여관 — game data: party, abilities, monsters, objects, maps.
'use strict';

/* ---------- rules data ---------- */
var ABIL = { str: '근력', dex: '민첩', con: '건강', int: '지능', wis: '지혜', cha: '매력' };
var SKILL = { '운동': 'str', '곡예': 'dex', '손재주': 'dex', '은신': 'dex', '비전': 'int', '역사': 'int', '조사': 'int', '종교': 'int',
  '통찰': 'wis', '의술': 'wis', '지각': 'wis', '동물 조련': 'wis', '설득': 'cha', '기만': 'cha', '위협': 'cha' };
var COND = {
  prone: { name: '넘어짐', col: '#d9a35a', desc: '근접 공격은 이점, 원거리 공격은 불리. 일어나는 데 이동력 절반.' },
  asleep: { name: '잠듦', col: '#8fb4ff', desc: '행동 불가. 근접 공격은 이점이고 맞으면 치명타. 피해를 입으면 깬다.' },
  blessed: { name: '축복', col: '#ffe27a', desc: '공격 굴림과 내성 굴림에 1d4를 더한다.' },
  burning: { name: '불붙음', col: '#ff7a3a', desc: '턴 시작마다 화염 피해 1d4.' },
  down: { name: '쓰러짐', col: '#c04040', desc: 'HP 0. 치유를 받거나 동료가 일으켜 줘야 한다.' }
};

/* ---------- party ---------- */
// sheet frames: 0 front, 1 front walk, 2 back, 3 back walk, 4 side (faces right), 5 side walk, 6 attack, 7 special, 8 hurt, 9 down
var PF = { front: 0, frontWalk: 1, back: 2, backWalk: 3, side: 4, sideWalk: 5, attack: 6, special: 7, hurt: 8, down: 9 };
var HEROES = {
  kai: { name: '카이', cls: '검사', lv: 3, atlas: 'kai', face: 0, h: 1.55, col: '#7fb2ff',
    st: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 13 }, hp: 31, ac: 17, spd: 6,
    prof: ['운동', '위협', '지각', '곡예'], saves: ['str', 'con'],
    weapon: { name: '장검', ab: 'str', dmg: '1d8', type: '베기' },
    acts: ['attack', 'shove', 'secondWind', 'surge', 'dash', 'help', 'potion'], slots: {},
    bio: '떠돌이 용병. 말수는 적지만 물러서는 법이 없다. 방패로 동료를 지키는 게 습관이 됐다.' },
  lira: { name: '리라', cls: '불꽃 술사', lv: 3, atlas: 'lira', face: 1, h: 1.6, col: '#ff8a6a',
    st: { str: 8, dex: 14, con: 13, int: 16, wis: 12, cha: 10 }, hp: 20, ac: 12, spd: 6,
    prof: ['비전', '역사', '조사', '기만', '손재주'], saves: ['int', 'wis'],
    weapon: { name: '등불 지팡이', ab: 'str', dmg: '1d6', type: '타격' }, spellAb: 'int',
    acts: ['firebolt', 'missile', 'hands', 'sleep', 'ray', 'attack', 'dash', 'help', 'potion'], slots: { 1: 4, 2: 2 },
    bio: '등불 속 불꽃과 계약한 술사. 지루한 걸 못 참고, 불이 꺼지는 건 더 못 참는다.' },
  owen: { name: '오웬', cls: '태양 사제', lv: 3, atlas: 'owen', face: 2, h: 1.6, col: '#ffd36a',
    st: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 12 }, hp: 27, ac: 18, spd: 5,
    prof: ['통찰', '의술', '종교', '설득', '동물 조련'], saves: ['wis', 'cha'],
    weapon: { name: '철퇴', ab: 'str', dmg: '1d6', type: '타격' }, spellAb: 'wis',
    acts: ['attack', 'flame', 'healword', 'cure', 'bless', 'dawn', 'dash', 'help', 'potion'], slots: { 1: 4 },
    bio: '새벽 성소에서 온 순례 사제. 덩치와 달리 목소리가 부드럽다. 동물들이 이상하게 잘 따른다.' }
};
var PARTY_ORDER = ['kai', 'lira', 'owen'];

/* ---------- actions ---------- */
// cost: action | bonus | free ; target: enemy | ally | self | point | cone | none
var ACTS = {
  attack: { name: '무기 공격', icon: 'i6', cost: 'action', target: 'enemy', range: 1.5, kind: 'weapon', desc: '들고 있는 무기로 공격한다.' },
  shove: { name: '밀쳐 넘기기', icon: 'g-shove', cost: 'action', target: 'enemy', range: 1.5, kind: 'shove', desc: '운동 대결에서 이기면 대상이 넘어진다. 넘어진 적은 근접 공격에 약해진다.' },
  secondWind: { name: '숨 고르기', icon: 'g-wind', cost: 'bonus', target: 'self', heal: '1d10+3', uses: 1, desc: 'HP를 1d10+3 회복한다. 휴식마다 한 번.' },
  surge: { name: '기세 몰이', icon: 'g-surge', cost: 'free', target: 'self', uses: 1, desc: '이번 턴에 행동을 하나 더 얻는다. 휴식마다 한 번.' },
  dash: { name: '질주', icon: 'g-dash', cost: 'action', target: 'self', desc: '이번 턴 이동력을 두 배로 늘린다.' },
  help: { name: '일으키기', icon: 'g-help', cost: 'action', target: 'down', range: 1.5, desc: '쓰러진 동료를 HP 1로 일으킨다.' },
  potion: { name: '회복 물약', icon: 'i0', cost: 'bonus', target: 'allyNear', range: 1.5, heal: '2d4+2', item: 'potion', desc: '자신이나 곁의 동료에게 물약을 먹인다. 2d4+2 회복.' },
  firebolt: { name: '불꽃 화살', icon: 'g-fire', cost: 'action', target: 'enemy', range: 12, kind: 'spellAtk', dmg: '1d10', type: '화염', desc: '주문 공격. 1d10 화염 피해. 마음껏 쓸 수 있다.' },
  missile: { name: '마법 화살', icon: 'g-missile', cost: 'action', target: 'enemy', range: 12, slot: 1, kind: 'auto', dmg: '1d4+1', n: 3, type: '역장', desc: '빗나가지 않는 화살 세 발. 발마다 1d4+1. 1레벨 슬롯.' },
  hands: { name: '타오르는 손', icon: 'g-hands', cost: 'action', target: 'cone', range: 3, slot: 1, kind: 'save', save: 'dex', dmg: '3d6', type: '화염', half: 1, desc: '부채꼴 3칸에 불길. 민첩 내성 실패 시 3d6, 성공 시 절반. 1레벨 슬롯.' },
  sleep: { name: '잠', icon: 'g-sleep', cost: 'action', target: 'point', range: 9, radius: 2, slot: 1, kind: 'sleep', pool: '5d8', desc: '반경 2칸 안의 생물을 HP가 낮은 순서대로 재운다(합계 5d8). 1레벨 슬롯.' },
  ray: { name: '작열 광선', icon: 'g-ray', cost: 'action', target: 'enemy', range: 12, slot: 2, kind: 'spellAtk', n: 3, dmg: '2d6', type: '화염', desc: '광선 세 줄기, 각각 주문 공격 2d6 화염. 2레벨 슬롯.' },
  flame: { name: '성스러운 불꽃', icon: 'g-flame', cost: 'action', target: 'enemy', range: 12, kind: 'save', save: 'dex', dmg: '1d8', type: '광휘', noCover: 1, desc: '민첩 내성 실패 시 1d8 광휘. 엄폐를 무시한다. 마음껏 쓸 수 있다.' },
  healword: { name: '치유의 말', icon: 'g-heal', cost: 'bonus', target: 'ally', range: 12, slot: 1, heal: '1d4+3', desc: '멀리 있는 동료를 1d4+3 치유한다. 쓰러진 동료도 일으킨다. 1레벨 슬롯.' },
  cure: { name: '치유의 손길', icon: 'g-cure', cost: 'action', target: 'ally', range: 1.5, slot: 1, heal: '1d8+3', desc: '닿은 동료를 1d8+3 치유한다. 1레벨 슬롯.' },
  bless: { name: '축복', icon: 'g-bless', cost: 'action', target: 'allies', range: 6, slot: 1, desc: '주변 동료 셋까지 공격과 내성에 +1d4. 전투 끝까지. 1레벨 슬롯.' },
  dawn: { name: '새벽의 광휘', icon: 'g-dawn', cost: 'action', target: 'aura', radius: 3, uses: 1, kind: 'save', save: 'con', dmg: '2d10+3', type: '광휘', half: 1, desc: '반경 3칸의 적이 건강 내성. 실패 시 2d10+3 광휘, 성공 시 절반. 휴식마다 한 번.' }
};

/* ---------- monsters ---------- */
var MON = {
  bat: { name: '그을음 박쥐', a: 'mon1', fr: [0, 1, 2], h: 0.95, fly: 0.55, hp: 11, ac: 13, spd: 8, st: { str: 6, dex: 16, con: 12, int: 3, wis: 12, cha: 4 },
    atk: [{ name: '물기', reach: 1.5, hit: 5, dmg: '1d6+3', type: '화염' }], ai: 'melee', xp: 25 },
  wolf: { name: '이끼 늑대', a: 'mon1', fr: [3, 4, 5], h: 1.3, hp: 17, ac: 13, spd: 8, st: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    atk: [{ name: '물기', reach: 1.5, hit: 4, dmg: '2d4+2', type: '찌르기', trip: 11 }], ai: 'melee', pack: 1, xp: 50 },
  skel: { name: '해골 광부', a: 'mon2', fr: [0, 1, 2], h: 1.5, hp: 16, ac: 13, spd: 6, st: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 },
    atk: [{ name: '곡괭이', reach: 1.5, hit: 4, dmg: '1d8+2', type: '찌르기' }], ai: 'melee', vuln: '타격', xp: 50 },
  cultist: { name: '잿불 신도', a: 'mon2', fr: [3, 4, 5], h: 1.55, hp: 24, ac: 12, spd: 6, st: { str: 10, dex: 14, con: 12, int: 10, wis: 13, cha: 14 },
    atk: [{ name: '잿불 화살', reach: 10, hit: 5, dmg: '2d6', type: '화염', ranged: 1 }, { name: '단검', reach: 1.5, hit: 4, dmg: '1d4+2', type: '찌르기' }],
    burst: { name: '잿불 폭발', range: 8, radius: 1, save: 'dex', dc: 13, dmg: '3d6', type: '화염' }, ai: 'caster', xp: 100 },
  wyrm: { name: '그을음 용', a: 'boss', fr: [0, 1, 2], h: 3.8, size: 2, hp: 110, ac: 15, spd: 5, st: { str: 19, dex: 12, con: 18, int: 12, wis: 13, cha: 14 },
    atk: [{ name: '물기', reach: 2.6, hit: 7, dmg: '2d10+4', type: '찌르기' }], tail: { name: '꼬리 쓸기', radius: 2.6, save: 'str', dc: 15, dmg: '1d10+4' },
    breath: { name: '그을음 숨결', range: 5, save: 'dex', dc: 14, dmg: '6d6', type: '화염' }, ai: 'boss', boss: 1, xp: 700 }
};

/* ---------- objects ---------- */
// a: atlas, f: frame, h: world height, fw/fh: footprint in tiles, solid, cover (gives half cover), light
var OBJ = {
  inn:      { a: 'bld', f: 0, h: 4.6, fw: 4, fh: 3, solid: 1, light: [0xffb35a, 2.4, 7, 1.6, 0, 0.9, 2.2] },
  cottage:  { a: 'bld', f: 1, h: 3.3, fw: 3, fh: 2, solid: 1, light: [0xffb35a, 1.4, 5, 1.2, 0, 0.8, 1.4] },
  towerOff: { a: 'bld', f: 2, h: 6.2, fw: 2, fh: 2, solid: 1, tilt: 0.62 },
  towerOn:  { a: 'bld', f: 3, h: 6.2, fw: 2, fh: 2, solid: 1, tilt: 0.62, light: [0xffd27a, 6, 26, 6.4, 0, 0, 5], calm: 1, glow: 0.7 },
  well:     { a: 'bld', f: 4, h: 2.0, fw: 1, fh: 1, solid: 1, cover: 1 },
  forge:    { a: 'bld', f: 5, h: 3.2, fw: 3, fh: 2, solid: 1, light: [0xff8a3a, 2.6, 7, 0.9, 0.6, 0.3, 1.6] },
  oak:      { a: 'props', f: 0, h: 3.4, fw: 1, fh: 1, solid: 1, sway: .03 },
  pine:     { a: 'props', f: 1, h: 3.8, fw: 1, fh: 1, solid: 1, sway: .025 },
  bush:     { a: 'props', f: 2, h: 1.1, fw: 1, fh: 1, solid: 1, cover: 1, sway: .02 },
  rock:     { a: 'props', f: 3, h: 1.1, fw: 1, fh: 1, solid: 1, cover: 1 },
  fence:    { a: 'props', f: 4, h: 0.95, fw: 1, fh: 1, solid: 1, cover: 1 },
  crates:   { a: 'props', f: 5, h: 1.3, fw: 1, fh: 1, solid: 1, cover: 1 },
  lamp:     { a: 'props', f: 6, h: 2.6, fw: 1, fh: 1, solid: 1, light: [0xffb35a, 1.8, 6, 2.2, 0.25, 0, 0.9] },
  sign:     { a: 'props', f: 7, h: 1.8, fw: 1, fh: 1, solid: 1 },
  chest:    { a: 'props', f: 8, h: 0.85, fw: 1, fh: 1, solid: 1, cover: 1 },
  chestOpen:{ a: 'props', f: 9, h: 0.95, fw: 1, fh: 1, solid: 1, cover: 1 },
  fire:     { a: 'props', f: 10, h: 1.0, fw: 1, fh: 1, solid: 1, light: [0xff9440, 2.4, 7, 0.8] },
  cave:     { a: 'props', f: 11, h: 3.2, fw: 3, fh: 1, solid: 0, z: 0 },
  cart:     { a: 'props', f: 12, h: 1.15, fw: 1, fh: 1, solid: 1, cover: 1 },
  stalag:   { a: 'props', f: 13, h: 2.0, fw: 1, fh: 1, solid: 1, cover: 1 },
  crystal:  { a: 'props', f: 14, h: 1.5, fw: 1, fh: 1, solid: 1, cover: 1, light: [0x7cc8ff, 2.0, 6, 0.9], calm: 1, glow: 0.5 },
  shroom:   { a: 'props', f: 15, h: 0.9, fw: 1, fh: 1, solid: 0, light: [0x6fb4ff, 1.0, 4, 0.5], calm: 1, glow: 0.5 }
};
var ITEMS = {
  potion: { name: '회복 물약', icon: 0, desc: '2d4+2 회복. 전투 중에는 보조 행동.' },
  oil: { name: '등불 기름', icon: 2, desc: '토비가 숲에서 모은, 스스로 빛나는 기름. 등불탑을 밝히는 데 필요하다.' },
  heart: { name: '등불 심장', icon: 3, desc: '등불탑에서 사라졌던 호박색 수정. 손에 쥐면 따뜻하다.' },
  key: { name: '갱도 열쇠', icon: 4, desc: '옛 갱도 철문의 열쇠. 녹이 슬었다.' },
  letter: { name: '신도의 편지', icon: 9, desc: '"심장을 먹이면 군주께서 깨어나 길을 태우시리라." 서명은 잿불.' }
};

/* ---------- speakers ---------- */
// face index in faces.jpg (6 x 2 grid)
var WHO = {
  kai: { name: '카이', face: 0 }, lira: { name: '리라', face: 1 }, owen: { name: '오웬', face: 2 }, hana: { name: '하나', face: 3 },
  moon: { name: '문 영감', face: 4 }, wyrm: { name: '그을음 용', face: 5 }, maru: { name: '마루 할머니', face: 6 }, dor: { name: '도르', face: 7 },
  doyun: { name: '경비병 도윤', face: 8 }, bora: { name: '보라', face: 9 }, toby: { name: '토비', face: 10 }, cult: { name: '잿불 신도', face: 11 },
  miu: { name: '미유', face: -1 }, sys: { name: '', face: -1 }
};

/* ---------- maps ---------- */
function makeGrid(w, h, fill) { var g = []; for (var y = 0; y < h; y++) { var r = []; for (var x = 0; x < w; x++) r.push(fill); g.push(r); } return g; }
function rect(g, x0, y0, x1, y1, c) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (g[y] && g[y][x] !== undefined) g[y][x] = c; }
function border(g, c) { var h = g.length, w = g[0].length; for (var x = 0; x < w; x++) { g[0][x] = c; g[h - 1][x] = c; } for (var y = 0; y < h; y++) { g[y][0] = c; g[y][w - 1] = c; } }

var MAPS = {
  village: function () {
    var g = makeGrid(34, 27, '.'); border(g, '#');
    rect(g, 1, 1, 5, 2, '#'); rect(g, 28, 1, 32, 2, '#'); rect(g, 1, 24, 4, 25, '#'); rect(g, 30, 23, 32, 25, '#');
    rect(g, 16, 1, 18, 9, ':'); rect(g, 12, 9, 22, 15, '='); rect(g, 22, 11, 33, 13, ':'); rect(g, 16, 15, 18, 26, ':');
    rect(g, 8, 12, 11, 13, '='); rect(g, 3, 18, 7, 21, '~'); rect(g, 4, 17, 6, 22, '~'); rect(g, 2, 4, 5, 7, '^');
    return { id: 'village', kind: 'village', name: '갈림길', sub: '세 갈래 길이 만나는 곳', g: g, music: 'village',
      start: [17, 23],
      props: [
        ['inn', 9, 11], ['cottage', 25, 7], ['forge', 25, 20], ['towerOff', 17.5, 12, 'tower'], ['well', 21, 16], ['cave', 17, 1],
        ['fence', 16, 3, 'gate'], ['fence', 17, 3, 'gate'], ['fence', 18, 3, 'gate'],
        ['lamp', 12, 9], ['lamp', 22, 15], ['lamp', 15, 16], ['lamp', 22, 10], ['lamp', 19, 24], ['sign', 20, 16],
        ['oak', 3, 5], ['oak', 4, 11], ['oak', 29, 5], ['oak', 30, 17], ['oak', 11, 22], ['pine', 2, 9], ['pine', 7, 3], ['pine', 10, 4], ['pine', 23, 3], ['pine', 31, 9], ['pine', 31, 20], ['pine', 26, 24], ['pine', 7, 24],
        ['bush', 6, 13], ['bush', 13, 6], ['bush', 21, 6], ['bush', 28, 15], ['bush', 12, 18], ['rock', 9, 16], ['rock', 24, 15], ['rock', 14, 4],
        ['crates', 12, 12], ['crates', 27, 19], ['fence', 21, 19], ['fence', 22, 19], ['fence', 23, 22], ['fire', 13, 20], ['shroom', 8, 17], ['shroom', 2, 15]
      ],
      npcs: [['hana', 11, 13], ['maru', 6, 12], ['dor', 23, 21], ['doyun', 20, 13], ['bora', 15, 13], ['moon', 9, 20], ['miu', 21, 8], ['toby', 14, 14, 'tobyHome']],
      exits: [{ x0: 16, y0: 1, x1: 18, y1: 2, to: 'mine', at: [14.5, 27], need: 'gateOpen' }, { x0: 33, y0: 11, x1: 33, y1: 13, to: 'forest', at: [2, 12] }, { x0: 16, y0: 26, x1: 18, y1: 26, msg: 'south' }],
      hidden: [{ x: 10, y: 16, dc: 12, id: 'stone', text: '우물가 돌 밑에서 오래된 금화 주머니를 찾았다.', gold: 30 }],
      triggers: [{ id: 'arrival', x: 17, y: 18, r: 3.2, once: 1 }]
    };
  },
  forest: function () {
    var g = makeGrid(34, 25, '.'); border(g, '#');
    rect(g, 0, 11, 12, 13, ':'); rect(g, 12, 9, 14, 13, ':'); rect(g, 15, 0, 16, 24, '~'); rect(g, 15, 10, 16, 12, ':'); rect(g, 17, 10, 21, 12, ':');
    rect(g, 26, 6, 30, 9, '^'); rect(g, 28, 10, 30, 10, '^'); rect(g, 2, 2, 6, 4, '^'); rect(g, 20, 18, 24, 20, '^');
    g[11][0] = ':'; g[12][0] = ':'; g[13][0] = ':';
    return { id: 'forest', kind: 'forest', name: '반딧불 숲', sub: '갈림길 동쪽', g: g, music: 'forest',
      start: [2, 12],
      props: [
        ['pine', 2, 7], ['pine', 4, 16], ['pine', 7, 5], ['pine', 9, 19], ['pine', 11, 3], ['pine', 12, 16], ['pine', 3, 21], ['pine', 7, 22], ['pine', 13, 21],
        ['pine', 19, 3], ['pine', 23, 2], ['pine', 31, 3], ['pine', 32, 13], ['pine', 26, 22], ['pine', 31, 21], ['pine', 18, 21], ['oak', 6, 9], ['oak', 20, 6], ['oak', 25, 16], ['oak', 30, 15],
        ['bush', 8, 14], ['bush', 10, 8], ['bush', 22, 8], ['bush', 27, 13], ['bush', 19, 15], ['bush', 30, 18], ['bush', 32, 17], ['rock', 24, 11], ['rock', 21, 14], ['rock', 29, 12], ['rock', 5, 13],
        ['shroom', 3, 10], ['shroom', 9, 11], ['shroom', 13, 7], ['shroom', 18, 8], ['shroom', 23, 15], ['shroom', 28, 5], ['shroom', 25, 19], ['shroom', 31, 10], ['shroom', 11, 14], ['fire', 4, 3]
      ],
      npcs: [['toby', 28, 7, 'tobyForest']],
      exits: [{ x0: 0, y0: 11, x1: 0, y1: 13, to: 'village', at: [31.5, 12] }],
      hidden: [{ x: 32, y: 19, dc: 13, id: 'fchest', text: '덤불 뒤에 숨겨진 사냥꾼의 상자를 찾았다.', chest: 1 }],
      triggers: [{ id: 'wolves', x: 23, y: 11, r: 6.5, once: 1 }],
      encounters: { wolves: [['wolf', 23, 9], ['wolf', 24, 13], ['wolf', 26, 11], ['bat', 21, 10]] }
    };
  },
  mine: function () {
    var g = makeGrid(30, 30, 'R');
    rect(g, 13, 23, 16, 29, ','); rect(g, 6, 13, 23, 22, ','); rect(g, 16, 14, 21, 16, '^'); rect(g, 13, 8, 16, 12, ','); rect(g, 4, 1, 25, 8, ',');
    rect(g, 4, 1, 6, 2, 'R'); rect(g, 23, 1, 25, 2, 'R'); rect(g, 6, 20, 9, 22, ','); rect(g, 7, 22, 8, 22, 'R');
    return { id: 'mine', kind: 'mine', name: '옛 갱도', sub: '갈림길 북쪽', g: g, music: 'mine',
      start: [14.5, 27],
      props: [
        ['crystal', 13, 24], ['crystal', 16, 26], ['stalag', 7, 14], ['stalag', 22, 21], ['cart', 11, 16], ['crates', 9, 20], ['crates', 18, 19], ['cart', 14, 19], ['crystal', 22, 14], ['crystal', 6, 18],
        ['chest', 7, 21, 'mchest'], ['stalag', 12, 10], ['crystal', 16, 9],
        ['crystal', 5, 4], ['crystal', 24, 4], ['stalag', 8, 2], ['stalag', 21, 3], ['crystal', 10, 7], ['crystal', 19, 7], ['shroom', 7, 6], ['shroom', 22, 6], ['shroom', 6, 15], ['shroom', 20, 22]
      ],
      npcs: [],
      exits: [{ x0: 13, y0: 29, x1: 16, y1: 29, to: 'village', at: [17, 4.5] }],
      hidden: [{ x: 23, y: 22, dc: 14, id: 'mstash', text: '무너진 버팀목 사이에서 광부의 비상 꾸러미를 찾았다.', item: 'potion', n: 2 }],
      triggers: [{ id: 'hall', x: 14.5, y: 20, r: 3.2, once: 1 }, { id: 'lair', x: 14.5, y: 9.5, r: 2.2, once: 1 }],
      encounters: { hall: [['skel', 9, 16], ['skel', 12, 14], ['cultist', 19, 15], ['skel', 20, 19]], lair: [['wyrm', 14.5, 3.5]] }
    };
  }
};
