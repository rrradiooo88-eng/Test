// 게임을 파일 하나로 묶는다: node 묶기.mjs (음성 프로그램이 켜져 있고 ffmpeg가 있어야 한다)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';
import { CAST, EXTRA_VOICE } from './characters.mjs'; import { synth } from './voice.mjs';
const here = import.meta.dirname, pub = f => path.join(here, 'public', f), url = process.env.TTS_URL || 'http://127.0.0.1:7788', keep = path.join(here, '.목소리');
const SPEAK = { 미주: 'mj', 서희: 'sh', 하경: 'hk', 점원: 'hk', 방송: 'hk', 종수: 'js', 어머니: 'mom' };
const txt = fs.readFileSync(pub('장면.txt'), 'utf8'), jobs = new Map();
for (const l of txt.split('\n')) {
  const m = /^\s*(미주|서희|하경|점원|방송|종수|어머니): (?:\[\w+\] )?(.*)/.exec(l); if (!m) continue;
  for (const d of m[2].includes('{내일}') ? ['내일', '오늘'] : ['']) { const t = m[2].replaceAll('{내일}', d).replace(/\([^)]*\)/g, '').replace(/^\.\.\./, '').trim(); if (/[가-힣]/.test(t)) jobs.set(SPEAK[m[1]] + t, [SPEAK[m[1]], t]); }
}
fs.mkdirSync(keep, { recursive: true }); const voice = {}, list = [...jobs]; let made = 0;
await Promise.all([0, 1].map(async () => {
  while (list.length) {
    const [k, [who, text]] = list.shift(), v = CAST[who] || EXTRA_VOICE[who], f = path.join(keep, crypto.createHash('md5').update(v.voice + v.speed + text).digest('hex') + '.mp3');
    if (!fs.existsSync(f)) { const wav = await synth({ url, text, voice: v.voice, speed: v.speed, steps: 8 }); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-b:a', '40k', f], { input: wav }); if (r.status) throw Error(String(r.stderr)); made++; }
    voice[k] = fs.readFileSync(f).toString('base64');
  }
}));
const b64 = f => fs.readFileSync(pub(f)).toString('base64'), safe = s => s.replaceAll('</', '<\\/');
const pack = { txt, voice, img: Object.fromEntries(Object.keys(CAST).map(k => [k, `data:image/webp;base64,${b64(k + '.webp')}`])) };
let h = fs.readFileSync(pub('index.html'), 'utf8').replace('url(Galmuri9.woff2)', () => `url(data:font/woff2;base64,${b64('Galmuri9.woff2')})`);
h = h.replace('<script src="pixel.js">', m => `<script>window.PACK=${safe(JSON.stringify(pack))}</script>${m}`).replace(/<script src="(\w+\.js)"><\/script>/g, (_, f) => `<script>${safe(fs.readFileSync(pub(f), 'utf8'))}</script>`);
const out = path.join(here, '..', '해문의_열흘.html'); fs.writeFileSync(out, h); console.log(`목소리 ${jobs.size}개(새로 ${made}개), ${(fs.statSync(out).size / 1e6).toFixed(1)}MB`);
