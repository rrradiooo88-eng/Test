// 심연 채굴장 — data: hero, monsters, items, affixes, skills.
'use strict';

// Ian's sheet: which way each frame looks (F front, B back, L left, R right, - lying)
var HERO_FACE = 'FFBBRRRLLL-F';
var HF = { front: 0, frontWalk: 1, back: 2, backWalk: 3, side: 4, sideWalk: 5, ready: 6, attack: 7, cast: 8, hurt: 9, ko: 10, win: 11 };

// monsters: atlas, frames [idle, attack, hurt], art faces right (R) or front (F), size in tiles
var MONSTERS = {
  bat:     { name: '잿불 박쥐', a: 'mon2', fr: [3, 4, 5], face: 'R', h: 0.85, fly: 0.55, r: 0.3, hp: 16, dmg: [3, 5], spd: 4.4, atk: 0.9, range: 0.75, wind: 0.25, exp: 7, ai: 'flutter', armor: 2 },
  cap:     { name: '버섯 꼬마', a: 'mon2', fr: [0, 1, 2], face: 'F', h: 0.95, r: 0.34, hp: 28, dmg: [4, 7], spd: 2.1, atk: 1.3, range: 0.85, wind: 0.35, exp: 9, ai: 'melee', armor: 4, deathCloud: 1 },
  moth:    { name: '등불나방', a: 'mon1', fr: [0, 1, 2], face: 'F', h: 1.0, fly: 0.6, r: 0.36, hp: 20, dmg: [4, 6], spd: 2.6, atk: 2.4, range: 5.5, wind: 0.5, exp: 10, ai: 'caster', armor: 2 },
  wolf:    { name: '이끼 늑대', a: 'mon1', fr: [3, 4, 5], face: 'R', h: 1.0, r: 0.42, hp: 38, dmg: [6, 9], spd: 3.5, atk: 1.6, range: 2.6, wind: 0.45, exp: 13, ai: 'lunge', armor: 5 },
  skel:    { name: '해골 광부', a: 'mon3', fr: [0, 1, 2], face: 'R', h: 1.35, r: 0.36, hp: 52, dmg: [9, 14], spd: 2.3, atk: 1.9, range: 1.05, wind: 0.6, exp: 17, ai: 'smash', armor: 8 },
  crawler: { name: '수정 갑충', a: 'mon3', fr: [3, 4, 5], face: 'R', h: 0.95, r: 0.5, hp: 80, dmg: [8, 12], spd: 1.8, atk: 2.6, range: 5, wind: 0.7, exp: 21, ai: 'charge', armor: 18 },
  boss:    { name: '그을음 군주', a: 'boss', fr: [0, 1, 2, 3], face: 'R', h: 3.0, r: 1.2, hp: 1500, dmg: [16, 24], spd: 2.0, atk: 1.8, range: 2.2, wind: 0.7, exp: 600, ai: 'boss', armor: 20 }
};
// which monsters appear on each floor (index = floor-1, last entry used for deeper floors)
var FLOOR_MOBS = [['bat', 'cap', 'moth'], ['bat', 'cap', 'moth', 'wolf'], ['bat', 'wolf', 'moth', 'skel'], ['wolf', 'skel', 'crawler', 'bat', 'moth'], ['bat'], ['skel', 'crawler', 'wolf', 'moth', 'bat', 'cap']];
var FLOOR_NAMES = ['얕은 갱도', '버섯 굴', '무너진 채굴장', '수정 동굴', '그을음 심장부'];
var CHAMP_AFFIX = [
  { name: '빠른', spd: 1.45, atk: 0.7 }, { name: '단단한', hp: 1.6, armor: 2 }, { name: '흡혈하는', leech: 0.5 }, { name: '불타는', fire: 1 }
];

/* ---------- skills ---------- */
var SKILLS = [
  { id: 'whirl', name: '회전 베기', key: 'Q', lv: 1, mp: 12, cd: 1.2, icon: 4, desc: '주위의 적을 모두 베고 밀어낸다 (무기 피해 150%)' },
  { id: 'burst', name: '등불 폭발', key: 'E', lv: 3, mp: 22, cd: 6, icon: 12, desc: '등불을 터뜨려 큰 불꽃 피해를 주고 1.5초 기절시킨다 (220%)' },
  { id: 'dash',  name: '돌진 베기', key: 'R', lv: 5, mp: 10, cd: 3, icon: 14, desc: '앞으로 돌진하며 지나는 적을 벤다 (170%)' }
];

/* ---------- items ---------- */
// slot keys: wpn, off, body, cloak, neck, ring
var SLOT_NAME = { wpn: '무기', off: '방패', body: '갑옷', cloak: '망토', neck: '목도리', ring: '반지' };
var BASES = [
  { id: 'dagger', name: '광부 단검', slot: 'wpn', icon: 4, lv: 1, dmg: [2, 5], spd: 1.15 },
  { id: 'short',  name: '짧은 검', slot: 'wpn', icon: 4, lv: 1, dmg: [3, 7] },
  { id: 'mace',   name: '방울 철퇴', slot: 'wpn', icon: 6, lv: 2, dmg: [5, 9], spd: 0.92 },
  { id: 'long',   name: '갱도 장검', slot: 'wpn', icon: 4, lv: 3, dmg: [6, 12] },
  { id: 'staff',  name: '불씨 지팡이', slot: 'wpn', icon: 5, lv: 3, dmg: [4, 8], mp: 20, skill: 25 },
  { id: 'knight', name: '기사의 검', slot: 'wpn', icon: 4, lv: 5, dmg: [10, 18] },
  { id: 'buckler', name: '나무 방패', slot: 'off', icon: 7, lv: 1, armor: 6, block: 10 },
  { id: 'kite',   name: '철 방패', slot: 'off', icon: 7, lv: 4, armor: 14, block: 18 },
  { id: 'tunic',  name: '여행자 옷', slot: 'body', icon: 8, lv: 1, armor: 5 },
  { id: 'vest',   name: '가죽 조끼', slot: 'body', icon: 8, lv: 2, armor: 10 },
  { id: 'mail',   name: '사슬 갑옷', slot: 'body', icon: 8, lv: 4, armor: 20 },
  { id: 'cape',   name: '여행자 망토', slot: 'cloak', icon: 9, lv: 1, armor: 3 },
  { id: 'starcape', name: '별자수 망토', slot: 'cloak', icon: 9, lv: 3, armor: 7 },
  { id: 'scarf',  name: '털실 목도리', slot: 'neck', icon: 10, lv: 1 },
  { id: 'ring',   name: '호박석 반지', slot: 'ring', icon: 11, lv: 1 }
];
// affix: stat key, korean prefix (magic name), label template, roll range at item level 1 and growth per level
var AFFIXES = [
  { k: 'dmgFlat', pre: '날카로운', t: '공격력 +{v}', r: [1, 3], g: 0.6, slots: 'wpn ring neck' },
  { k: 'dmgPct', pre: '잔혹한', t: '공격력 +{v}%', r: [10, 25], g: 3, slots: 'wpn' },
  { k: 'ias', pre: '재빠른', t: '공격 속도 +{v}%', r: [6, 12], g: 1, slots: 'wpn ring neck off' },
  { k: 'crit', pre: '예리한', t: '치명타 확률 +{v}%', r: [2, 5], g: 0.4, slots: 'wpn ring neck' },
  { k: 'hp', pre: '튼튼한', t: '최대 HP +{v}', r: [8, 16], g: 4, slots: 'body cloak neck off ring' },
  { k: 'armor', pre: '단단한', t: '방어도 +{v}', r: [4, 9], g: 2, slots: 'body cloak off' },
  { k: 'leech', pre: '흡혈귀의', t: 'HP 흡수 {v}%', r: [2, 4], g: 0.3, slots: 'wpn ring' },
  { k: 'ms', pre: '바람의', t: '이동 속도 +{v}%', r: [5, 10], g: 0.5, slots: 'cloak neck' },
  { k: 'regen', pre: '생명의', t: '초당 HP 회복 +{v}', r: [1, 2], g: 0.3, slots: 'body neck ring' },
  { k: 'mp', pre: '별빛의', t: '최대 MP +{v}', r: [6, 12], g: 2, slots: 'neck ring wpn' },
  { k: 'str', pre: '장사의', t: '힘 +{v}', r: [2, 5], g: 0.6, slots: 'wpn body ring neck' },
  { k: 'vit', pre: '곰의', t: '활력 +{v}', r: [2, 5], g: 0.6, slots: 'body cloak ring neck off' },
  { k: 'dex', pre: '여우의', t: '민첩 +{v}', r: [2, 5], g: 0.6, slots: 'wpn cloak ring neck' },
  { k: 'gold', pre: '탐욕의', t: '금화 획득 +{v}%', r: [15, 35], g: 3, slots: 'ring neck' },
  { k: 'fire', pre: '불타는', t: '불 피해 +{v}', r: [2, 5], g: 1, slots: 'wpn ring' },
  { k: 'light', pre: '등불의', t: '빛 반경 +{v}%', r: [10, 25], g: 1, slots: 'neck cloak off' },
  { k: 'thorns', pre: '가시의', t: '받은 근접 피해 반사 {v}', r: [2, 5], g: 1, slots: 'body off' }
];
var RARE_A = ['그을음', '심연', '잿불', '수정', '광부', '어스름', '등불', '갱도', '박쥐', '해골'];
var RARE_B = { wpn: ['송곳니', '물림', '비명', '맹세', '흉터'], off: ['성벽', '등껍질', '수호'], body: ['껍질', '외피', '옷깃'], cloak: ['날개', '그림자', '장막'], neck: ['고리', '매듭', '숨결'], ring: ['눈', '고리', '약속'] };
var UNIQUES = [
  { name: '첫 등불의 검', base: 'knight', fixed: { dmgPct: 60, fire: 12, light: 40, crit: 6 }, lore: '등불골을 세운 첫 등불지기의 검. 날에서 은은한 빛이 난다.' },
  { name: '광부왕의 조끼', base: 'vest', fixed: { armor: 30, hp: 60, regen: 4, thorns: 8 }, lore: '갱도가 무너진 날에도 광부왕은 살아 나왔다.' },
  { name: '박쥐 여왕의 반지', base: 'ring', fixed: { leech: 6, ias: 18, dex: 8 }, lore: '끼면 귓가에 날갯짓 소리가 들린다.' },
  { name: '잿빛 나그네 망토', base: 'starcape', fixed: { ms: 18, armor: 14, vit: 10, light: 20 }, lore: '바람이 불지 않아도 끝자락이 흔들린다.' }
];
var RARITY = [
  { name: '일반', cls: 'r0', col: '#e8e4da', beam: 0xdcd6c8 },
  { name: '마법', cls: 'r1', col: '#7fb0ff', beam: 0x5f95ff },
  { name: '희귀', cls: 'r2', col: '#ffe066', beam: 0xffd23f },
  { name: '전설', cls: 'r3', col: '#ff9f43', beam: 0xff8a1f }
];
var POTIONS = {
  hp: { name: '회복약', icon: 0, price: 25, desc: 'HP 60% 회복 (단축키 1)' },
  mp: { name: '마나약', icon: 1, price: 30, desc: 'MP 70% 회복 (단축키 2)' },
  tp: { name: '귀환 깃털', icon: 3, price: 40, desc: '야영지로 돌아가는 문을 연다 (단축키 T)' }
};
var EXP_FOR = function (lv) { return Math.round(60 * Math.pow(lv, 1.55)); };
