// Small WebAudio sound kit: synthesized effects and looping tunes.
'use strict';
var Sound = (function () {
  var ctx = null, master = null, musicGain = null, on = true, cur = null, timer = null, step = 0, nextT = 0;
  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
    } catch (e) { ctx = null; }
  }
  function resume() { init(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); }
  function tone(f, t, dur, type, vol, dest, slide) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, hp) {
    if (!ctx) return;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = hp || 800; g.gain.value = vol || 0.3;
    s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  var SFX = {
    cursor: function (t) { tone(880, t, 0.04, 'square', 0.06); },
    ok: function (t) { tone(660, t, 0.06, 'square', 0.09); tone(990, t + 0.05, 0.08, 'square', 0.08); },
    cancel: function (t) { tone(440, t, 0.07, 'square', 0.07, null, 300); },
    step: function (t) { noise(t, 0.03, 0.04, 2500); },
    talk: function (t) { tone(520 + Math.random() * 80, t, 0.03, 'triangle', 0.05); },
    hit: function (t) { noise(t, 0.12, 0.35, 600); tone(180, t, 0.12, 'square', 0.15, null, 70); },
    crit: function (t) { noise(t, 0.2, 0.45, 400); tone(240, t, 0.2, 'sawtooth', 0.2, null, 60); },
    slash: function (t) { noise(t, 0.09, 0.25, 3000); },
    fire: function (t) { noise(t, 0.45, 0.35, 300); tone(120, t, 0.4, 'sawtooth', 0.12, null, 50); },
    ice: function (t) { for (var i = 0; i < 5; i++) tone(1400 + i * 300, t + i * 0.04, 0.12, 'triangle', 0.07); },
    bolt: function (t) { noise(t, 0.3, 0.5, 1500); tone(90, t, 0.3, 'square', 0.15, null, 40); },
    heal: function (t) { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, t + i * 0.07, 0.25, 'triangle', 0.08); }); },
    miss: function (t) { tone(300, t, 0.1, 'triangle', 0.06, null, 200); },
    ready: function (t) { tone(1175, t, 0.05, 'square', 0.05); },
    enc: function (t) { for (var i = 0; i < 6; i++) tone(300 + i * 140, t + i * 0.045, 0.08, 'square', 0.08); },
    win: function (t) { [523, 523, 523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, t + [0, .12, .24, .36, .6, .8, .92, 1.1][i], .22, 'square', .09); }); },
    coin: function (t) { tone(988, t, 0.06, 'square', 0.07); tone(1319, t + 0.06, 0.18, 'square', 0.07); },
    roar: function (t) { noise(t, 0.9, 0.5, 120); tone(70, t, 0.9, 'sawtooth', 0.25, null, 35); },
    chest: function (t) { [392, 523, 659, 784].forEach(function (f, i) { tone(f, t + i * 0.08, 0.2, 'triangle', 0.09); }); },
    door: function (t) { noise(t, 0.25, 0.12, 200); },
    swing: function (t) { noise(t, 0.08, 0.16, 2600); },
    whirl: function (t) { noise(t, 0.3, 0.3, 1800); tone(300, t, 0.3, 'triangle', 0.08, null, 900); },
    charge: function (t) { tone(200, t, 0.3, 'sawtooth', 0.08, null, 700); },
    burst: function (t) { noise(t, 0.6, 0.5, 200); tone(90, t, 0.6, 'sawtooth', 0.25, null, 30); tone(600, t, 0.3, 'triangle', 0.1, null, 1200); },
    dash: function (t) { noise(t, 0.2, 0.3, 1200); },
    dodge: function (t) { noise(t, 0.12, 0.15, 700); },
    potion: function (t) { [700, 900, 1200].forEach(function (f, i) { tone(f, t + i * 0.05, 0.1, 'sine', 0.08); }); },
    portal: function (t) { for (var i = 0; i < 8; i++) tone(400 + i * 90, t + i * 0.04, 0.2, 'sine', 0.06); },
    die: function (t) { noise(t, 0.18, 0.25, 500); tone(160, t, 0.2, 'triangle', 0.1, null, 60); },
    lunge: function (t) { noise(t, 0.15, 0.2, 900); tone(220, t, 0.15, 'square', 0.06, null, 120); },
    charge2: function (t) { noise(t, 0.5, 0.25, 300); },
    smash: function (t) { noise(t, 0.3, 0.45, 150); tone(80, t, 0.3, 'square', 0.2, null, 40); },
    shoot: function (t) { tone(900, t, 0.15, 'triangle', 0.06, null, 400); },
    soot: function (t) { noise(t, 0.12, 0.08, 400); },
    hurt: function (t) { tone(220, t, 0.12, 'sawtooth', 0.12, null, 110); noise(t, 0.08, 0.2, 800); },
    block: function (t) { tone(1500, t, 0.08, 'square', 0.08); tone(1100, t + 0.03, 0.1, 'square', 0.06); },
    death: function (t) { [392, 330, 262, 196].forEach(function (f, i) { tone(f, t + i * 0.18, 0.35, 'triangle', 0.12); }); },
    gold: function (t) { tone(1319, t, 0.05, 'square', 0.05); tone(1760, t + 0.05, 0.1, 'square', 0.05); },
    pickup: function (t) { tone(660, t, 0.05, 'triangle', 0.08); tone(880, t + 0.04, 0.08, 'triangle', 0.08); },
    rare: function (t) { [784, 988, 1175].forEach(function (f, i) { tone(f, t + i * 0.07, 0.25, 'triangle', 0.09); }); },
    unique: function (t) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, t + i * 0.08, 0.4, 'triangle', 0.1); }); },
    equip: function (t) { noise(t, 0.06, 0.2, 1500); tone(500, t, 0.06, 'square', 0.05); },
    forge: function (t) { for (var i = 0; i < 3; i++) { noise(t + i * 0.12, 0.08, 0.3, 2000); tone(1800, t + i * 0.12, 0.15, 'square', 0.04); } },
    breath: function (t) { noise(t, 1.1, 0.35, 250); },
    growl: function (t) { tone(70, t, 0.5, 'sawtooth', 0.12, null, 50); },
    dice: function (t) { for (var i = 0; i < 7; i++) noise(t + i * 0.07, 0.04, 0.18 - i * 0.015, 3000 - i * 200); },
    lvl: function (t) { [659, 784, 988, 1319].forEach(function (f, i) { tone(f, t + i * 0.09, 0.25, 'square', 0.08); }); }
  };
  function play(name) { if (!on || !ctx) return; try { SFX[name] && SFX[name](ctx.currentTime + 0.005); } catch (e) {} }

  // music: [tempo, bass pattern, melody pattern] notes as semitones from A3 (null = rest)
  var SONGS = {
    title:   { bpm: 76, wave: 'triangle', scale: [0, 3, 5, 7, 10, 12, 15, 17], mel: [7, 5, 4, null, 3, 4, 5, null, 2, 1, 0, null, 1, 2, 4, null], bass: [0, null, -5, null, -7, null, -5, null] },
    village: { bpm: 92, wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], mel: [4, 3, 2, 3, 4, null, 4, null, 3, 2, 1, 2, 3, null, null, null, 4, 5, 6, 5, 4, 3, 2, null, 1, 2, 3, 2, 0, null, null, null], bass: [0, null, 4, null, -3, null, 1, null] },
    field:   { bpm: 108, wave: 'square', scale: [0, 2, 4, 5, 7, 9, 11, 12], mel: [0, 2, 4, 7, null, 6, 5, 4, 5, null, 4, 2, 1, null, 2, null, 0, 2, 4, 5, 7, 6, 5, 7, 8, null, 7, null, 5, null, null, null], bass: [0, 4, -3, 2, -2, 1, 2, 4] },
    cave:    { bpm: 70, wave: 'triangle', scale: [0, 2, 3, 5, 7, 8, 11, 12], mel: [0, null, 3, null, 2, null, 0, null, 5, null, 4, 3, 2, null, null, null], bass: [0, null, null, null, -4, null, null, null] },
    battle:  { bpm: 150, wave: 'square', scale: [0, 2, 3, 5, 7, 8, 10, 12], mel: [0, 0, 3, 0, 4, 0, 3, 2, 0, 0, 3, 0, 5, 4, 3, 2, 7, 7, 6, 5, 4, 3, 4, 5, 2, 2, 3, 4, 3, 2, 1, 0], bass: [0, 0, 0, 0, -4, -4, -2, -2] },
    boss:    { bpm: 160, wave: 'sawtooth', scale: [0, 1, 3, 5, 6, 8, 10, 12], mel: [0, 1, 0, null, 4, 3, 1, null, 0, 1, 0, null, 5, 4, 3, 1, 7, 6, 5, 4, 3, 4, 5, 6, 7, null, 5, null, 4, null, 1, null], bass: [0, 0, -2, -2, -4, -4, -5, -5] },
    boss2:   { bpm: 176, wave: 'sawtooth', scale: [0, 1, 3, 5, 6, 8, 10, 12], mel: [0, 0, 1, 0, 3, 0, 1, 0, 4, 4, 3, 1, 0, null, 7, null, 6, 5, 4, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 1, null], bass: [0, 0, 0, 0, -2, -2, -4, -5] },
    forest:  { bpm: 80, wave: 'triangle', scale: [0, 2, 3, 7, 9, 12, 14, 15], mel: [4, null, 2, 3, 4, null, null, null, 5, null, 4, 2, 1, null, null, null, 2, null, 3, 4, 2, null, 1, null, 0, null, null, null, null, null, null, null], bass: [0, null, null, null, -2, null, null, null, -4, null, null, null, -5, null, null, null] },
    camp:    { bpm: 84, wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], mel: [4, null, 3, 2, 3, null, null, null, 2, null, 1, 0, 1, null, null, null, 4, 5, 6, 5, 4, null, 3, null, 2, 1, 2, 3, 0, null, null, null], bass: [0, null, -3, null, 2, null, -5, null] },
    mine:    { bpm: 66, wave: 'triangle', scale: [0, 2, 3, 5, 7, 8, 11, 12], mel: [0, null, null, 3, null, 2, null, null, 0, null, 5, null, 4, null, null, null, 7, null, 6, null, 5, null, 3, null, 2, null, null, null, null, null, null, null], bass: [0, null, null, null, -4, null, -2, null] },
    deep:    { bpm: 72, wave: 'sawtooth', scale: [0, 1, 3, 5, 6, 8, 10, 12], mel: [0, null, 1, null, 0, null, null, null, 4, null, 3, null, 1, null, null, null], bass: [0, null, null, null, 1, null, null, null] },
    victory: { bpm: 120, wave: 'square', scale: [0, 2, 4, 5, 7, 9, 11, 12], mel: [4, 5, 6, 7, null, 7, 7, null], bass: [0, null, 4, null], once: 1 }
  };
  function hz(semi) { return 220 * Math.pow(2, semi / 12); }
  function tick() {
    if (!ctx || !cur) return;
    var s = SONGS[cur], spb = 60 / s.bpm / 2;
    while (nextT < ctx.currentTime + 0.25) {
      var m = s.mel[step % s.mel.length];
      if (m !== null && m !== undefined) tone(hz(s.scale[((m % 8) + 8) % 8] + 12 * Math.floor(m / 8)), nextT, spb * 1.7, s.wave, 0.5, musicGain);
      if (step % 2 === 0) { var b = s.bass[(step / 2) % s.bass.length]; if (b !== null && b !== undefined) tone(hz(b - 12), nextT, spb * 1.9, 'triangle', 0.7, musicGain); }
      nextT += spb; step++;
      if (s.once && step >= s.mel.length) { cur = null; return; }
    }
  }
  function music(name) {
    if (name === cur) return;
    cur = name; step = 0; if (ctx) nextT = ctx.currentTime + 0.1;
    if (!timer) timer = setInterval(function () { if (on) tick(); }, 90);
  }
  function setOn(v) { on = v; if (master) master.gain.value = v ? 0.55 : 0; if (v && ctx) nextT = ctx.currentTime + 0.1; }
  return { resume: resume, play: play, music: music, setOn: setOn, isOn: function () { return on; } };
})();
