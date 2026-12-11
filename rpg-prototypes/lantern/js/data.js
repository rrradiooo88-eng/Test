// 등불 원정대 — game data: sprites, maps, party, enemies, items, skills.
'use strict';

/* ---------- sprites ---------- */
// face: which way each frame looks in the source art (F front, B back, L left, R right, - lying)
var SPRITES = {
  ian:  { atlas: 'spr_ian',  h: 1.25, face: 'FFBBRRRLLL-F' },
  sena: { atlas: 'spr_sena', h: 1.25, face: 'FFBBRRLLLL-F' },
  rumi: { atlas: 'spr_rumi', h: 1.25, face: 'FFBBLLLLLL-F' }
};
// frame roles inside a party sheet
var PF = { front: 0, frontWalk: 1, back: 2, backWalk: 3, side: 4, sideWalk: 5, ready: 6, attack: 7, cast: 8, hurt: 9, ko: 10, win: 11 };
// objects: atlas, frame index, world height, footprint (tiles wide, tiles deep), solid, light
var OBJ = {
  cottage: { a: 'obj1', f: 0, h: 3.0, fw: 3, fh: 2, solid: 1, win: 1 },
  shop:    { a: 'obj1', f: 1, h: 3.4, fw: 3, fh: 2, solid: 1, win: 1 },
  tower:   { a: 'obj1', f: 2, h: 4.6, fw: 2, fh: 2, solid: 1 },
  well:    { a: 'obj1', f: 3, h: 1.9, fw: 1, fh: 1, solid: 1 },
  oak:     { a: 'obj1', f: 4, h: 3.2, fw: 1, fh: 1, solid: 1, sway: .04 },
  pine:    { a: 'obj1', f: 5, h: 3.4, fw: 1, fh: 1, solid: 1, sway: .03 },
  bush:    { a: 'obj1', f: 6, h: 1.0, fw: 1, fh: 1, solid: 1, sway: .015 },
  rock:    { a: 'obj1', f: 7, h: 0.9, fw: 1, fh: 1, solid: 1 },
  fence:   { a: 'obj1', f: 8, h: 0.8, fw: 1, fh: 1, solid: 1 },
  lamp:    { a: 'obj1', f: 9, h: 2.0, fw: 1, fh: 1, solid: 1, light: [0xffb35a, 1.5, 6, 1.45] },
  crates:  { a: 'obj1', f: 10, h: 1.2, fw: 1, fh: 1, solid: 1 },
  sign:    { a: 'obj1', f: 11, h: 1.3, fw: 1, fh: 1, solid: 1 },
  cave:    { a: 'obj2', f: 0, h: 2.9, fw: 3, fh: 1, solid: 0 },
  crystal: { a: 'obj2', f: 1, h: 1.3, fw: 1, fh: 1, solid: 1, light: [0x7cc8ff, 1.6, 5.5, 0.7] },
  stalag:  { a: 'obj2', f: 2, h: 1.6, fw: 1, fh: 1, solid: 1 },
  cart:    { a: 'obj2', f: 3, h: 1.1, fw: 1, fh: 1, solid: 1 },
  chest:   { a: 'obj2', f: 4, h: 0.9, fw: 1, fh: 1, solid: 1 },
  chestOpen:{ a: 'obj2', f: 5, h: 1.05, fw: 1, fh: 1, solid: 1 },
  fire:    { a: 'obj2', f: 6, h: 0.9, fw: 1, fh: 1, solid: 1, light: [0xff9440, 1.8, 6, 0.6] },
  stall:   { a: 'obj2', f: 7, h: 1.9, fw: 2, fh: 1, solid: 1 },
  grass:   { a: 'obj2', f: 8, h: 0.75, fw: 1, fh: 1, solid: 0, sway: .04 },
  shroom:  { a: 'obj2', f: 9, h: 0.8, fw: 1, fh: 1, solid: 0, light: [0x6fb4ff, 0.8, 3.5, 0.5] },
  beam:    { a: 'obj2', f: 10, h: 1.7, fw: 1, fh: 1, solid: 1 },
  save:    { a: 'obj2', f: 11, h: 1.5, fw: 1, fh: 1, solid: 1, light: [0x9fe6ff, 1.6, 5, 1.1] }
};
var NPCS = { elder: 0, shopkeep: 1, innkeep: 2, boy: 3, maker: 4, guard: 5, fisher: 6, girl: 7 };
var FACES = { ian: 0, sena: 1, rumi: 2, elder: 3, shopkeep: 4, boss: 5 };

/* ---------- maps ---------- */
function grid(w, h, fill) { var g = []; for (var y = 0; y < h; y++) { g.push([]); for (var x = 0; x < w; x++) g[y].push(fill); } return g; }
function rect(g, x0, y0, x1, y1, t) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (g[y] && g[y][x] !== undefined) g[y][x] = t; }
function line(g, pts, t) {
  for (var i = 1; i < pts.length; i++) {
    var a = pts[i - 1], b = pts[i], x = a[0], y = a[1];
    rect(g, x, y, x, y, t);
    while (x !== b[0] || y !== b[1]) { x += Math.sign(b[0] - x); y += Math.sign(b[1] - y); rect(g, x, y, x, y, t); }
  }
}
function blob(g, cx, cy, rx, ry, t) { for (var y = cy - ry; y <= cy + ry; y++) for (var x = cx - rx; x <= cx + rx; x++) { var d = ((x - cx) / (rx + .5)) ** 2 + ((y - cy) / (ry + .5)) ** 2; if (d <= 1) rect(g, x, y, x, y, t); } }

var MAPS = {};
(function () {
  /* 등불골: village. # raised grass block, . grass, : dirt, = cobblestone, ~ water */
  var g = grid(24, 18, '.');
  rect(g, 0, 0, 23, 0, '#'); rect(g, 0, 17, 23, 17, '#'); rect(g, 0, 0, 0, 17, '#'); rect(g, 23, 0, 23, 17, '#');
  rect(g, 1, 1, 4, 1, '#'); rect(g, 19, 1, 22, 2, '#');
  rect(g, 20, 3, 22, 16, '~'); rect(g, 19, 9, 19, 13, '~');
  blob(g, 11, 6, 4, 3, '=');
  line(g, [[2, 5], [7, 5]], ':'); line(g, [[15, 5], [18, 5]], ':'); line(g, [[11, 9], [11, 16]], ':'); line(g, [[12, 9], [12, 17]], ':'); line(g, [[11, 17], [11, 17]], ':');
  line(g, [[5, 13], [10, 13]], ':'); line(g, [[13, 12], [16, 12]], ':');
  MAPS.village = {
    name: '등불골', sub: '등불을 만드는 마을', g: g, sky: [0x23324f, 0x8a5a6a], fog: [0x2b3550, 14, 34], light: 'dusk',
    music: 'village', encounter: null,
    objs: [
      ['cottage', 2, 3], ['shop', 15, 3], ['cottage', 2, 12], ['tower', 10, 6], ['well', 7, 9], ['stall', 14, 10],
      ['lamp', 7, 3], ['lamp', 15, 7], ['lamp', 6, 8], ['lamp', 13, 14], ['lamp', 10, 15],
      ['oak', 18, 8], ['oak', 4, 16], ['pine', 1, 2], ['pine', 6, 1], ['pine', 16, 1], ['pine', 21, 17], ['pine', 1, 10],
      ['bush', 6, 16], ['bush', 17, 15], ['bush', 1, 15], ['rock', 18, 14], ['crates', 18, 4], ['crates', 5, 10],
      ['fence', 7, 16], ['fence', 8, 16], ['fence', 15, 16], ['fence', 16, 16], ['sign', 9, 16],
      ['grass', 3, 7], ['grass', 9, 12], ['grass', 17, 11], ['grass', 2, 9], ['grass', 14, 15], ['fire', 16, 13]
    ],
    npcs: [
      { id: 'elder', k: 'elder', x: 4, y: 5, face: 'front' },
      { id: 'shopkeep', k: 'shopkeep', x: 17, y: 5, face: 'front' },
      { id: 'innkeep', k: 'innkeep', x: 5, y: 13, face: 'front' },
      { id: 'boy', k: 'boy', x: 13, y: 9, face: 'front', wander: 2 },
      { id: 'maker', k: 'maker', x: 8, y: 7, face: 'front' },
      { id: 'guard', k: 'guard', x: 13, y: 16, face: 'front' },
      { id: 'fisher', k: 'fisher', x: 18, y: 12, face: 'front' },
      { id: 'girl', k: 'girl', x: 9, y: 11, face: 'front', wander: 3 }
    ],
    exits: [{ x: 11, y: 17, to: 'field', tx: 12, ty: 1, dir: 'down', need: 'stage1' }, { x: 12, y: 17, to: 'field', tx: 13, ty: 1, dir: 'down', need: 'stage1' }],
    start: [11, 11]
  };

  /* 반딧불 들판: field */
  g = grid(28, 20, '.');
  rect(g, 0, 0, 27, 0, '#'); rect(g, 0, 19, 27, 19, '#'); rect(g, 0, 0, 0, 19, '#'); rect(g, 27, 0, 27, 19, '#');
  rect(g, 1, 1, 3, 2, '#'); rect(g, 24, 15, 26, 18, '#'); rect(g, 20, 1, 21, 2, '#'); rect(g, 25, 1, 26, 2, '#');
  line(g, [[12, 0], [12, 5], [23, 5], [23, 0]], ':'); line(g, [[13, 0], [13, 4]], ':');
  line(g, [[12, 5], [6, 5], [6, 14], [4, 14]], ':');
  blob(g, 18, 13, 3, 2, '~'); blob(g, 21, 11, 1, 1, '~');
  MAPS.field = {
    name: '반딧불 들판', sub: '마을 밖 저녁 들판', g: g, sky: [0x2d3d63, 0xb26a5a], fog: [0x384464, 16, 40], light: 'dusk',
    music: 'field', encounter: { rate: [14, 26], groups: [['moth', 'moth'], ['wolf'], ['cap', 'moth'], ['cap', 'cap', 'moth'], ['wolf', 'cap'], ['moth', 'wolf', 'moth']] },
    objs: [
      ['cave', 22, 0], ['sign', 14, 6], ['fire', 9, 7],
      ['oak', 3, 4], ['oak', 9, 2], ['oak', 16, 8], ['oak', 25, 7], ['oak', 2, 17], ['oak', 10, 16],
      ['pine', 4, 1], ['pine', 18, 2], ['pine', 1, 9], ['pine', 26, 12], ['pine', 15, 17], ['pine', 22, 17], ['pine', 8, 10],
      ['bush', 3, 11], ['bush', 11, 12], ['bush', 20, 8], ['bush', 24, 13], ['bush', 13, 18],
      ['rock', 5, 7], ['rock', 15, 11], ['rock', 22, 15], ['rock', 9, 18], ['rock', 25, 3],
      ['chest', 3, 14, 'charm'], ['chest', 25, 10, 'ether'],
      ['grass', 7, 3], ['grass', 10, 9], ['grass', 14, 14], ['grass', 19, 9], ['grass', 3, 16], ['grass', 21, 3], ['grass', 17, 16], ['grass', 12, 10], ['grass', 8, 15], ['grass', 24, 9]
    ],
    npcs: [],
    exits: [{ x: 12, y: 0, to: 'village', tx: 11, ty: 16, dir: 'up' }, { x: 13, y: 0, to: 'village', tx: 12, ty: 16, dir: 'up' }, { x: 23, y: 0, to: 'cave', tx: 10, ty: 17, dir: 'up' }],
    start: [12, 1]
  };

  /* 수정 갱도: cave. R raised rock, , cave floor */
  g = grid(21, 20, 'R');
  rect(g, 8, 14, 13, 18, ','); rect(g, 10, 19, 10, 19, ',');
  rect(g, 10, 10, 11, 13, ','); rect(g, 3, 4, 17, 9, ','); rect(g, 2, 6, 2, 8, ',');
  rect(g, 8, 1, 12, 3, ','); rect(g, 14, 10, 17, 12, ','); rect(g, 15, 13, 17, 13, ',');
  MAPS.cave = {
    name: '수정 갱도', sub: '불 꺼진 옛 광산', g: g, sky: [0x05070d, 0x10182a], fog: [0x070b16, 8, 26], light: 'cave',
    music: 'cave', encounter: { rate: [12, 22], groups: [['bat', 'bat'], ['skel'], ['crawler'], ['bat', 'skel'], ['bat', 'bat', 'bat'], ['skel', 'bat']] },
    objs: [
      ['crystal', 3, 4], ['crystal', 17, 4], ['crystal', 8, 14], ['crystal', 13, 18], ['crystal', 17, 11], ['crystal', 12, 1],
      ['stalag', 5, 8], ['stalag', 15, 6], ['stalag', 3, 9], ['cart', 13, 14], ['beam', 13, 9], ['beam', 8, 4],
      ['shroom', 9, 17], ['shroom', 4, 6], ['shroom', 16, 9], ['shroom', 16, 12],
      ['save', 12, 16], ['chest', 2, 7, 'phoenix'], ['chest', 16, 13, 'potion']
    ],
    npcs: [{ id: 'boss', k: 'boss', x: 10, y: 2, face: 'front' }],
    exits: [{ x: 10, y: 19, to: 'field', tx: 23, ty: 1, dir: 'down' }],
    start: [10, 17]
  };
})();

/* ---------- party ---------- */
var PARTY_BASE = {
  ian:  { name: '이안', job: '등불지기 검사', hp: 64, mp: 14, atk: 16, def: 10, mag: 6, mdef: 7, spd: 11, gr: { hp: 11, mp: 2, atk: 3, def: 2, mag: 1, mdef: 1, spd: 1 }, eq: { wpn: 'oldsword', arm: 'tunic', acc: null } },
  sena: { name: '세나', job: '불꽃 마법사', hp: 44, mp: 34, atk: 8, def: 6, mag: 17, mdef: 11, spd: 9, gr: { hp: 7, mp: 5, atk: 1, def: 1, mag: 3, mdef: 2, spd: 1 }, eq: { wpn: 'twig', arm: 'tunic', acc: null } },
  rumi: { name: '루미', job: '방울 치유사', hp: 50, mp: 30, atk: 9, def: 8, mag: 13, mdef: 13, spd: 10, gr: { hp: 8, mp: 4, atk: 1, def: 1, mag: 2, mdef: 2, spd: 1 }, eq: { wpn: 'bellstick', arm: 'tunic', acc: null } }
};
var EXP_NEXT = [0, 24, 60, 110, 180, 270, 380, 520, 700, 920];

/* ---------- skills ---------- */
// kind: phys/mag/heal/cure/revive ; el: element ; tgt: one/all/ally/allies/dead
var SKILLS = {
  lightcut: { name: '등불 베기', mp: 4, kind: 'phys', pow: 1.5, el: 'light', tgt: 'one', icon: 12, fx: 'light', desc: '빛을 실은 일격. 그림자 몬스터에게 강하다' },
  spin:     { name: '회전 베기', mp: 8, kind: 'phys', pow: 0.95, el: null, tgt: 'all', icon: 4, fx: 'spin', desc: '적 전체를 벤다' },
  wick:     { name: '심지 일격', mp: 12, kind: 'phys', pow: 2.6, el: 'light', tgt: 'one', icon: 12, fx: 'light', desc: '온 힘을 실은 빛의 일격' },
  fire:     { name: '불꽃', mp: 5, kind: 'mag', pow: 1.8, el: 'fire', tgt: 'one', icon: 12, fx: 'fire', desc: '불 속성 공격' },
  frost:    { name: '서리', mp: 5, kind: 'mag', pow: 1.8, el: 'ice', tgt: 'one', icon: 13, fx: 'ice', desc: '얼음 속성 공격' },
  bolt:     { name: '번개', mp: 7, kind: 'mag', pow: 2.0, el: 'thunder', tgt: 'one', icon: 14, fx: 'bolt', desc: '번개 속성 공격' },
  storm:    { name: '불꽃 폭풍', mp: 14, kind: 'mag', pow: 1.35, el: 'fire', tgt: 'all', icon: 12, fx: 'fire', desc: '적 전체에 불 속성 공격' },
  heal:     { name: '치유', mp: 4, kind: 'heal', pow: 2.2, tgt: 'ally', icon: 15, fx: 'heal', desc: '아군 한 명의 HP 회복' },
  cure:     { name: '해독', mp: 3, kind: 'cure', tgt: 'ally', icon: 15, fx: 'heal', desc: '독과 잠을 푼다' },
  chime:    { name: '맑은 종소리', mp: 10, kind: 'heal', pow: 1.45, tgt: 'allies', icon: 15, fx: 'heal', desc: '아군 전체 HP 회복' },
  revive:   { name: '소생', mp: 16, kind: 'revive', pow: 0.5, tgt: 'dead', icon: 3, fx: 'heal', desc: '쓰러진 아군을 일으킨다' }
};
var LEARN = { ian: [[1, 'lightcut'], [3, 'spin'], [6, 'wick']], sena: [[1, 'fire'], [1, 'frost'], [3, 'bolt'], [5, 'storm']], rumi: [[1, 'heal'], [1, 'cure'], [3, 'chime'], [5, 'revive']] };

/* ---------- items ---------- */
var ITEMS = {
  potion:   { name: '회복약', icon: 0, kind: 'heal', hp: 70, price: 30, tgt: 'ally', desc: 'HP 70 회복' },
  ether:    { name: '마나약', icon: 1, kind: 'mp', mp: 25, price: 60, tgt: 'ally', desc: 'MP 25 회복' },
  herb:     { name: '해독초', icon: 2, kind: 'cure', price: 20, tgt: 'ally', desc: '독과 잠을 푼다' },
  phoenix:  { name: '불사조 깃털', icon: 3, kind: 'revive', price: 160, tgt: 'dead', desc: '쓰러진 아군을 HP 절반으로 일으킨다' },
  oldsword: { name: '낡은 검', icon: 4, slot: 'wpn', who: 'ian', atk: 3, price: 0 },
  steel:    { name: '강철 검', icon: 4, slot: 'wpn', who: 'ian', atk: 9, price: 140, desc: '공격 +9' },
  twig:     { name: '나무 지팡이', icon: 5, slot: 'wpn', who: 'sena', atk: 1, mag: 3, price: 0 },
  ember:    { name: '불씨 지팡이', icon: 5, slot: 'wpn', who: 'sena', atk: 2, mag: 8, price: 150, desc: '마력 +8' },
  bellstick:{ name: '방울 막대', icon: 6, slot: 'wpn', who: 'rumi', atk: 2, mag: 2, price: 0 },
  silverbell:{ name: '은방울 지팡이', icon: 6, slot: 'wpn', who: 'rumi', atk: 3, mag: 7, price: 140, desc: '마력 +7' },
  tunic:    { name: '여행자 옷', icon: 8, slot: 'arm', def: 2, mdef: 1, price: 0 },
  vest:     { name: '가죽 조끼', icon: 8, slot: 'arm', def: 6, mdef: 1, price: 90, desc: '방어 +6' },
  cape:     { name: '별자수 망토', icon: 9, slot: 'arm', def: 3, mdef: 6, price: 110, desc: '방어 +3, 마법 방어 +6' },
  ring:     { name: '호박석 반지', icon: 11, slot: 'acc', spd: 4, mag: 2, price: 0, desc: '속도 +4, 마력 +2' },
  scarf:    { name: '호박색 목도리', icon: 10, slot: 'acc', def: 2, hp: 20, price: 100, desc: '최대 HP +20, 방어 +2' },
  charm:    { name: '등불 부적', icon: 12, key: 1, desc: '꼬마 토비가 잃어버린 부적' },
  wick:     { name: '황금 심지', icon: 12, key: 1, desc: '큰 등불의 심지. 따뜻하게 빛난다' }
};
var SHOP = ['potion', 'ether', 'herb', 'phoenix', 'steel', 'ember', 'silverbell', 'vest', 'cape', 'scarf'];

/* ---------- enemies ---------- */
// sheet: atlas + first frame (idle, attack, hurt follow). weak/resist multipliers by element
var ENEMIES = {
  moth:   { name: '등불나방', a: 'mon1', f: 0, h: 1.0, hp: 34, atk: 11, def: 4, mag: 10, mdef: 6, spd: 9, exp: 9, gold: 8, el: { ice: 1.5, fire: 1.25 }, fly: 1,
            acts: [['attack', 3], ['dust', 2]] },
  wolf:   { name: '이끼 늑대', a: 'mon1', f: 3, h: 1.05, hp: 50, atk: 15, def: 6, mag: 4, mdef: 4, spd: 12, exp: 14, gold: 11, el: { fire: 1.5 },
            acts: [['attack', 3], ['bite', 2]] },
  cap:    { name: '버섯 꼬마', a: 'mon2', f: 0, h: 0.95, hp: 38, atk: 12, def: 7, mag: 9, mdef: 5, spd: 7, exp: 10, gold: 10, el: { fire: 1.5 },
            acts: [['attack', 3], ['spore', 2]] },
  bat:    { name: '잿불 박쥐', a: 'mon2', f: 3, h: 0.85, hp: 34, atk: 14, def: 5, mag: 8, mdef: 6, spd: 14, exp: 12, gold: 9, el: { ice: 1.5, fire: 0.5, light: 1.5 }, fly: 1,
            acts: [['attack', 3], ['drain', 2]] },
  skel:   { name: '해골 광부', a: 'mon3', f: 0, h: 1.3, hp: 72, atk: 20, def: 10, mag: 4, mdef: 6, spd: 8, exp: 24, gold: 18, el: { light: 2, fire: 1.25 },
            acts: [['attack', 3], ['smash', 2]] },
  crawler:{ name: '수정 갑충', a: 'mon3', f: 3, h: 0.95, hp: 82, atk: 18, def: 18, mag: 4, mdef: 6, spd: 7, exp: 26, gold: 20, el: { thunder: 1.75, fire: 0.75 },
            acts: [['attack', 2], ['charge', 2]] },
  boss:   { name: '심지삼킴이', a: 'boss', f: 0, h: 2.6, hp: 950, atk: 28, def: 14, mag: 26, mdef: 12, spd: 11, exp: 0, gold: 300, el: { ice: 1.5, fire: 0.25, light: 1.25 }, boss: 1,
            acts: [['attack', 3], ['blackfire', 2], ['tail', 2]] }
};
// enemy techniques
var ETECH = {
  attack:   { name: null, kind: 'phys', pow: 1.0, tgt: 'one' },
  dust:     { name: '잠 가루', kind: 'status', st: 'sleep', chance: 0.45, tgt: 'one', fx: 'dust' },
  bite:     { name: '물어뜯기', kind: 'phys', pow: 1.35, tgt: 'one' },
  spore:    { name: '독 포자', kind: 'mag', pow: 0.8, st: 'poison', chance: 0.6, tgt: 'one', fx: 'spore' },
  drain:    { name: '흡혈', kind: 'phys', pow: 1.0, drain: 1, tgt: 'one' },
  smash:    { name: '곡괭이 내려찍기', kind: 'phys', pow: 1.6, tgt: 'one' },
  charge:   { name: '수정 돌진', kind: 'phys', pow: 1.4, tgt: 'one' },
  blackfire:{ name: '검은 불꽃', kind: 'mag', pow: 1.3, tgt: 'one', fx: 'blackfire' },
  tail:     { name: '꼬리 후려치기', kind: 'phys', pow: 0.75, tgt: 'all' },
  inhale:   { name: '숨을 깊이 들이쉰다', kind: 'charge', tgt: 'none' },
  sootstorm:{ name: '검댕 폭풍', kind: 'mag', pow: 1.25, st: 'poison', chance: 0.5, tgt: 'all', fx: 'blackfire' },
  flametail:{ name: '불길 꼬리', kind: 'mag', pow: 0.95, tgt: 'all', fx: 'blackfire' }
};
var EL_NAME = { fire: '불', ice: '얼음', thunder: '번개', light: '빛' };
