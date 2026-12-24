// 게임을 파일 하나로 묶는다: node 묶기.mjs (음성 프로그램이 켜져 있고 ffmpeg가 있어야 한다)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';
import { CAST, EXTRA_VOICE } from './characters.mjs'; import { synth } from './voice.mjs';
const here = import.meta.dirname, pub = f => path.join(here, 'public', f), url = process.env.TTS_URL || 'http://127.0.0.1:7788', keep = path.join(here, '.목소리');
const src = fs.readFileSync(pub('game.js'), 'utf8') + fs.readFileSync(pub('games.js'), 'utf8');
const SPEAK = Function(`return {${/const SPEAK = \{(.*?)\};/.exec(src)[1]}}`)(), names = Object.keys(SPEAK).join('|');
const txt = fs.readdirSync(pub('대본')).sort().map(f => fs.readFileSync(pub('대본/' + f), 'utf8')).join('\n'), jobs = new Map();
const add = (who, line) => { if (/\{(?!내일)/.test(line)) return; for (const d of line.includes('{내일}') ? ['내일', '오늘'] : ['']) { const t = line.replaceAll('{내일}', d).replace(/\([^)]*\)/g, '').replace(/^\.\.\./, '').trim(); if (/[가-힣]/.test(t)) jobs.set(SPEAK[who] + t, [SPEAK[who], t]); } };
for (const l of txt.split('\n')) { const m = new RegExp(`^\\s*(${names}): (?:\\[\\w+\\] )?(.*)`).exec(l); if (m) for (const t of m[2].split(" // ")) add(m[1], t); }
// 가게 일에 나오는 말은 games.js 안에 있다
for (const m of src.matchAll(/\['(손님|세탁소|약국)', '([^']+)'/g)) add(m[1], m[2]);
for (const t of ['어, 이거야! 이거!', '맞아, 맞아. 이거 찾았어.', '그래, 이 할머니!', '이거 아닌 것 같은데... 일단 줘 봐.']) for (const w of ['손님', '세탁소']) add(w, t);
for (const t of ['그려, 그려. 그다음은?', '맞어. 그렇게 가는 거여.', '딴 따단 딴! 그려!', '아녀, 거기가 아녀.']) add('할아버지', t);
add('서희', '아니야. 그건 나중에.'); add('점원', '땡. 천오백 원입니다.'); add('점원', '땡. 하나 더 사셔야겠네요.');
if (process.env.COUNT) { const no = [...jobs.values()].filter(([w, t]) => { const v = CAST[w] || EXTRA_VOICE[w]; return !fs.existsSync(path.join(keep, crypto.createHash('md5').update(v.voice + v.speed + t).digest('hex') + '.mp3')); }); console.log(`목소리 ${jobs.size}개 가운데 ${no.length}개가 아직 없다`); process.exit(); }
fs.mkdirSync(keep, { recursive: true }); const voice = {}, list = [...jobs]; let made = 0;
await Promise.all([0, 1].map(async () => {
  while (list.length) {
    const [k, [who, text]] = list.shift(), v = CAST[who] || EXTRA_VOICE[who], f = path.join(keep, crypto.createHash('md5').update(v.voice + v.speed + text).digest('hex') + '.mp3');
    if (!fs.existsSync(f)) { const wav = await synth({ url, text, voice: v.voice, speed: v.speed, steps: 8 }); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-b:a', '40k', f], { input: wav }); if (r.status) throw Error(String(r.stderr)); made++; }
    voice[k] = fs.readFileSync(f).toString('base64');
  }
}));
const b64 = f => fs.readFileSync(pub(f)).toString('base64'), safe = s => s.replaceAll('</', '<\\/');
if (process.env.VOICE_ONLY) process.exit();
const names2 = JSON.parse(fs.readFileSync(pub('그림/목록.json'), 'utf8')), page = pack => fs.readFileSync(pub('index.html'), 'utf8').replace('url(Galmuri9.woff2)', () => `url(data:font/woff2;base64,${b64('Galmuri9.woff2')})`)
  .replace('<script src="pixel.js">', m => `<script>window.PACK=${safe(JSON.stringify(pack))}</script>${m}`).replace(/<script src="(\w+\.js)"><\/script>/g, (_, f) => `<script>${safe(fs.readFileSync(pub(f), 'utf8'))}</script>`);
// 내려받아 여는 판: 파일 하나에 다 넣는다
const out = path.join(here, '..', '해문의_열흘.html'); fs.writeFileSync(out, page({ txt, voice, pics: Object.fromEntries(names2.map(k => [k, `data:image/webp;base64,${b64('그림/' + k + '.webp')}`])) }));
// 링크로 여는 판: 그림과 목소리를 나눠 둔다. 목소리는 대본에 나오는 순서로 45개씩
const web = path.join(here, '.링크판'), where = {}, ks = [...jobs.keys()]; fs.rmSync(web, { recursive: true, force: true }); for (const d of ['pics', 'voice']) fs.mkdirSync(path.join(web, d), { recursive: true });
for (let i = 0, n = 0; i < ks.length; i += 45, n++) { const part = ks.slice(i, i + 45); part.forEach(k => where[k] = n); fs.writeFileSync(path.join(web, 'voice', n + '.json'), JSON.stringify(Object.fromEntries(part.map(k => [k, voice[k]])))); }
for (const k of names2) fs.copyFileSync(pub(`그림/${k}.webp`), path.join(web, 'pics', k + '.webp'));
const brain = ['characters.mjs', 'parser.mjs'].map(f => fs.readFileSync(path.join(here, f), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n');
const link = page({ txt, voice: where, pics: Object.fromEntries(names2.map(k => [k, `pics/${k}.webp`])) })
  .replace('<script>window.PACK=', m => `<script>window.BRAIN=(()=>{${safe(brain)}\nreturn{systemPrompt,ReplyParser}})()</script>${m}`)
  .replace('결말은 네 가지다.', '하고 싶은 말을 직접 써서 인물과 이야기할 수도 있고, 그 대답은 클로드가 만든다. 결말은 네 가지다.');
if (!link.includes('window.BRAIN=') || !link.includes('클로드가 만든다')) throw Error('링크판에 자유 대화를 넣지 못했다');
fs.writeFileSync(path.join(web, 'index.html'), link);
console.log(`목소리 ${jobs.size}개(새로 ${made}개), 그림 ${names2.length}장, 파일 하나판 ${(fs.statSync(out).size / 1e6).toFixed(1)}MB`);
