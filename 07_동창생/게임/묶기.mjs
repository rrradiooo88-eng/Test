// 게임을 묶는다: node 묶기.mjs. 먼저 목소리_만들기.py로 목소리를 만들어 둔다
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const here = import.meta.dirname, f = n => path.join(here, n), py = process.env.PY || 'python3';
const r = spawnSync(py, ['-c', `import sys,json;sys.path.insert(0,${JSON.stringify(here)});m=__import__('목소리_만들기');print(json.dumps({k:m.path(*v) for k,v in m.lines().items()}))`], { maxBuffer: 1e8 }); if (r.status) throw Error(String(r.stderr));
const map = JSON.parse(r.stdout), keys = Object.keys(map), no = keys.filter(k => !fs.existsSync(map[k])); if (no.length) console.log(`목소리 ${no.length}개가 아직 없다`, no.slice(0, 3));
const txt = ['대본', '대본2_동창', '대본3_연상', '대본4_큰일'].map(n => fs.readFileSync(f(n + '.txt'), 'utf8')), pics = fs.readdirSync(f('그림')).filter(x => x.endsWith('.webp')).map(x => x.slice(0, -5)), b64 = p => fs.readFileSync(p).toString('base64'), safe = s => s.replaceAll('</', '<\\/'), have = keys.filter(k => fs.existsSync(map[k]));
const page = pack => fs.readFileSync(f('index.html'), 'utf8').replace('url(Galmuri9.woff2)', () => `url(data:font/woff2;base64,${b64(f('Galmuri9.woff2'))})`).replace('<script src="town.js">', m => `<script>window.PACK=${safe(JSON.stringify(pack))}</script>${m}`).replace(/<script src="(\w+\.js)"><\/script>/g, (_, n) => `<script>${safe(fs.readFileSync(f(n), 'utf8'))}</script>`);
const out = f('../동창생.html'); fs.writeFileSync(out, page({ txt, voice: Object.fromEntries(have.map(k => [k, b64(map[k])])), pics: Object.fromEntries(pics.map(k => [k, `data:image/webp;base64,${b64(f('그림/' + k + '.webp'))}`])) }));
const web = f('.링크판'), where = {}; fs.rmSync(web, { recursive: true, force: true }); for (const d of ['pics', 'voice']) fs.mkdirSync(path.join(web, d), { recursive: true });
for (let i = 0, n = 0; i < have.length; i += 40, n++) { const part = have.slice(i, i + 40); part.forEach(k => where[k] = n); fs.writeFileSync(path.join(web, 'voice', n + '.json'), JSON.stringify(Object.fromEntries(part.map(k => [k, b64(map[k])])))); }
for (const k of pics) fs.copyFileSync(f(`그림/${k}.webp`), path.join(web, 'pics', k + '.webp'));
fs.writeFileSync(path.join(web, 'index.html'), page({ txt, voice: where, pics: Object.fromEntries(pics.map(k => [k, `pics/${k}.webp`])) }));
console.log(`목소리 ${have.length}개, 그림 ${pics.length}장, 파일 하나판 ${(fs.statSync(out).size / 1e6).toFixed(1)}MB, 목소리 묶음 ${fs.readdirSync(path.join(web, 'voice')).length}개`);
