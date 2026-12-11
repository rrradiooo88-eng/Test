// Dice, checks and attack maths (a light take on the d20 rules).
'use strict';
var Rules = (function () {
  function d(n) { return 1 + Math.floor(Math.random() * n); }
  function mod(score) { return Math.floor((score - 10) / 2); }
  function sign(n) { return n >= 0 ? '+' + n : '' + n; }
  // '2d6+3' -> { n, s, b }
  function parse(expr) { var m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); return { n: +m[1], s: +m[2], b: m[3] ? +m[3] : 0 }; }
  function roll(expr, crit) {
    var p = parse(expr), dice = [], n = p.n * (crit ? 2 : 1);
    for (var i = 0; i < n; i++) dice.push(d(p.s));
    var sum = dice.reduce(function (a, b) { return a + b; }, 0) + p.b;
    return { total: Math.max(0, sum), dice: dice, bonus: p.b, text: expr + (crit ? ' ×2' : '') };
  }
  function avg(expr) { var p = parse(expr); return p.n * (p.s + 1) / 2 + p.b; }
  function range(expr) { var p = parse(expr); return [p.n + p.b, p.n * p.s + p.b]; }
  // d20 with advantage state: 1 adv, -1 disadv, 0 normal
  function d20(adv) {
    var a = d(20), b = d(20), r = adv > 0 ? Math.max(a, b) : adv < 0 ? Math.min(a, b) : a;
    return { r: r, rolls: adv ? [a, b] : [a], adv: adv };
  }
  // probability that d20 + bonus >= target (nat 20 always, nat 1 never, when isAttack)
  function chance(bonus, target, adv, isAttack, blessed) {
    var p1 = 0;
    for (var r = 1; r <= 20; r++) {
      var ok;
      if (isAttack && r === 20) ok = 1; else if (isAttack && r === 1) ok = 0;
      else if (blessed) { ok = 0; for (var b = 1; b <= 4; b++) if (r + bonus + b >= target) ok += 0.25; }
      else ok = r + bonus >= target ? 1 : 0;
      p1 += ok / 20;
    }
    if (adv > 0) return 1 - (1 - p1) * (1 - p1);
    if (adv < 0) return p1 * p1;
    return p1;
  }
  function combineAdv(list) { var a = list.some(function (x) { return x > 0; }), b = list.some(function (x) { return x < 0; }); return a && b ? 0 : a ? 1 : b ? -1 : 0; }

  // hero sheet helpers
  function abilityMod(u, ab) { return mod(u.st[ab]); }
  function skillBonus(u, skill) { var ab = SKILL[skill]; return mod(u.st[ab]) + (u.prof && u.prof.indexOf(skill) >= 0 ? 2 : 0); }
  function saveBonus(u, ab) { return mod(u.st[ab]) + (u.saves && u.saves.indexOf(ab) >= 0 ? 2 : 0); }
  function spellDC(u) { return 8 + 2 + mod(u.st[u.spellAb || 'wis']); }
  function spellAtk(u) { return 2 + mod(u.st[u.spellAb || 'wis']); }
  function weaponAtk(u) { return 2 + mod(u.st[u.weapon.ab]); }
  function weaponDmg(u) { var m = mod(u.st[u.weapon.ab]); return u.weapon.dmg + (m ? sign(m) : ''); }

  return { d: d, mod: mod, sign: sign, roll: roll, avg: avg, range: range, d20: d20, chance: chance, combineAdv: combineAdv,
    abilityMod: abilityMod, skillBonus: skillBonus, saveBonus: saveBonus, spellDC: spellDC, spellAtk: spellAtk, weaponAtk: weaponAtk, weaponDmg: weaponDmg };
})();
