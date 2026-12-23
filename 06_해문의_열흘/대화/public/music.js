'use strict';
// 음악과 주변 소리를 그 자리에서 만들어 낸다. 음은 미디 번호, 길이는 여덟분음표 단위다.
const SONGS = {
  town: { bpm: 92, ch: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62], [57, 60, 64, 67]],
    mel: '72:3 71:1 69:2 67:2|71:3 67:1 64:4|65:2 69:2 72:2 74:2|71:6 0:2|72:3 74:1 76:2 72:2|74:3 71:1 67:4|67:2 71:2 74:2 71:2|72:6 0:2' },
  shop: { bpm: 104, ch: [[48, 52, 55, 59], [57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [52, 55, 59, 62], [53, 57, 60, 64], [55, 59, 62, 65]],
    mel: '67:2 0:1 72:1 71:2 67:2|69:3 67:1 64:4|65:2 0:1 69:1 72:2 69:2|71:4 0:4|67:2 0:1 72:1 76:2 74:2|71:3 72:1 74:4|72:2 69:2 65:2 69:2|67:6 0:2' },
  night: { bpm: 66, ch: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65], [57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [52, 56, 59, 62]],
    mel: '76:3 74:1 72:4|69:6 0:2|67:4 71:2 72:2|74:6 0:2|76:4 79:2 76:2|72:4 69:4|74:2 72:2 69:2 65:2|71:6 0:2' },
};
const MOOD = { video: 'shop', watch: 'shop', record: 'shop', snack: 'shop', barber: 'shop' };
let song = 'town', atSea = false, atBug = false, bus, amb, tick, when8 = 0, step = 0;
function mood(place, t) {
  if (place) { song = t === 'night' || t === 'dawn' || t === 'dark' || t === 'rain' ? 'night' : MOOD[place] || 'town'; atSea = /pier|hill|beach/.test(place); atBug = t === 'day' && /station|school|pier|crossing|platform/.test(place); }
  if (!bus) return; const n = ac.currentTime;
  bus.gain.setTargetAtTime(music ? .16 : 0, n, .3); amb.sea.gain.setTargetAtTime(music && atSea ? .1 : 0, n, .6); amb.bug.gain.setTargetAtTime(music && atBug ? .012 : 0, n, .6);
}
function tone(c, out, kind, m, t, len, v) {
  const o = c.createOscillator(), g = c.createGain(); o.type = kind; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.connect(g); g.connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(v * .35, t + len * .7); g.gain.linearRampToValueAtTime(0, t + len); o.start(t); o.stop(t + len + .02);
}
function beat(c, out, sg, i, t) { // 여덟분음표 하나
  const e = 30 / sg.bpm, bar = (i >> 3) % 8, k = i % 8, ch = sg.ch[bar];
  tone(c, out, 'triangle', ch[[0, 1, 2, 3, 2, 1, 2, 3][k]] + 12, t, e * 1.6, .16);
  if (k === 0 || k === 5) tone(c, out, 'triangle', ch[0] - 12, t, e * (k ? 2.4 : 4), .5);
  if ((i >> 6) % 3 === 2) return; // 세 바퀴에 한 번은 반주만
  let p = 0; for (const x of sg.mel.split('|')[bar].split(' ')) { const [m, l] = x.split(':').map(Number); if (p === k && m) { tone(c, out, 'square', m, t, e * l, .1); tone(c, out, 'sine', m, t + .004, e * l, .22); } p += l; }
}
function noise(c, lp, hz, rate, depth) { // 파도와 매미
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = lp ? 'lowpass' : 'bandpass'; f.frequency.value = hz; f.Q.value = lp ? .5 : 9;
  a.gain.value = 1 - depth; l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(a.gain); s.connect(f); f.connect(a); a.connect(g); g.gain.value = 0; g.connect(c.destination); s.start(); l.start(); return g;
}
function bgm() {
  if (bus) return; bus = ac.createGain(); bus.gain.value = 0; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.connect(bus); bus.connect(ac.destination);
  amb = { sea: noise(ac, true, 600, .12, .45), bug: noise(ac, false, 5200, 11, .4) }; when8 = ac.currentTime + .2; mood(); let cur = song;
  tick = setInterval(() => {
    if (ac.state !== 'running') return; if (when8 < ac.currentTime) when8 = ac.currentTime + .05; if (cur !== song) { cur = song; step = 0; }
    while (when8 < ac.currentTime + 1.2) { if (music && cur) beat(ac, f, SONGS[cur], step, when8); step++; when8 += 30 / SONGS[cur].bpm; }
  }, 300);
}
