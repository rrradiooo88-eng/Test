// 가짜 언어 모델과 가짜 음성 서버를 띄워 전체 흐름을 확인한다. 모델을 받지 않아도 돌아간다.
import http from 'node:http'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const nap = t => new Promise(r => setTimeout(r, t));
let asked, aborted = false, slow = false; const heard = [];
const llm = http.createServer(async (q, r) => {
  let s = ''; for await (const c of q) s += c; asked = JSON.parse(s); r.on('close', () => { if (!r.writableEnded) aborted = true; });
  r.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const t of ['[sm', 'ile]뭐', '야. ', '[laughs]밥은 ', '먹(웃', '으며)었어? ', '*안* 먹었으면', ' 떡볶이나 먹으러 가자.', ...(slow ? Array(50).fill(' 응') : [])]) { if (r.destroyed) return; r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`); await nap(60); }
  r.end('data: [DONE]\n\n');
});
const tts = http.createServer(async (q, r) => {
  if (q.url === '/v1/health') return r.end('{}');
  let s = ''; for await (const c of q) s += c; heard.push(JSON.parse(s)); await nap(80);
  const n = 8820, w = Buffer.alloc(44 + n * 2);
  w.write('RIFF', 0); w.writeUInt32LE(36 + n * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(44100, 24); w.writeUInt32LE(88200, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) w.writeInt16LE(Math.sin(i / 16) * 6000 | 0, 44 + i * 2);
  r.end(w);
});
const [lp, tp] = [await listen(llm), await listen(tts)];
const app = spawn(process.execPath, ['server.mjs'], { cwd: fileURLToPath(new URL('.', import.meta.url)), env: { ...process.env, PORT: process.env.KEEP || '0', LLM_URL: `http://127.0.0.1:${lp}/v1`, LLM_MODEL: 'fake', TTS_URL: `http://127.0.0.1:${tp}` } });
app.stderr.pipe(process.stderr);
const base = await new Promise(r => app.stdout.on('data', d => { const m = /http:\S+/.exec(d); m && r(m[0].replace('localhost', '127.0.0.1')); }));
const post = (o, x = {}) => fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o), ...x });
try {
  const ev = (await (await post({ who: 'mj', text: '나 왔어', day: 15, history: [{ role: 'system', content: '몰래' }, { role: 'assistant', content: '뭐야' }] })).text()).trim().split('\n').map(JSON.parse);
  const txt = ev.filter(e => e.t === 'text').map(e => e.v).join('');
  assert.equal(txt, '뭐야. 밥은 먹었어? 안 먹었으면 떡볶이나 먹으러 가자.'); assert.equal(ev[0].v, 'smile');
  assert(ev.findIndex(e => e.t === 'audio') < ev.findIndex(e => e.t === 'textend'), '글이 다 나오기 전에 소리가 나와야 한다');
  assert.deepEqual(heard.map(h => h.text), ['뭐야.', '<laugh> 밥은 먹었어?', '안 먹었으면 떡볶이나 먹으러 가자.']);
  assert(heard.every(h => h.voice === 'F1' && h.lang === 'ko')); assert.equal(ev.find(e => e.t === 'audio').rate, 44100); assert(!ev.some(e => e.t === 'err'));
  assert.equal(asked.messages.filter(m => m.role === 'system').length, 1); assert.match(asked.messages[0].content, /8월 15일/);
  const n = heard.length, quiet = await (await post({ who: 'sh', text: '안녕', voice: false })).text(); assert(!/"audio"/.test(quiet)); assert.equal(heard.length, n);
  assert.equal((await post({ who: '__proto__', text: 'x' })).status, 400); assert.equal((await fetch(base + '/..%2fserver.mjs')).status, 404);
  assert.equal((await post({ who: 'mj', text: 'x' }, { headers: { 'content-type': 'text/plain' } })).status, 415);
  await new Promise(r => { tts.close(r); tts.closeAllConnections(); });
  const mute = (await (await post({ who: 'mj', text: '소리 없이' })).text()).trim().split('\n').map(JSON.parse);
  assert(mute.some(e => e.t === 'text')); assert(mute.some(e => e.t === 'err' && /음성/.test(e.v)), '음성이 꺼져도 글은 나와야 한다');
  slow = true; const c = new AbortController(), r = await post({ who: 'mj', text: '끊기' }, { signal: c.signal }); await r.body.getReader().read(); c.abort(); await nap(300); assert(aborted, '말을 끊으면 언어 모델도 멈춰야 한다'); slow = false;
  console.log('모두 통과', JSON.stringify(ev.at(-1).ms));
  if (process.env.KEEP) { await new Promise(r => tts.listen(tp, '127.0.0.1', r)); console.log(base); await nap(+process.env.HOLD || 60000); }
} finally { app.kill(); process.exit(process.exitCode); }
