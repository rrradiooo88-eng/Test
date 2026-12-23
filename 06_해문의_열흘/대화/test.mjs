// 가짜 언어 모델과 가짜 음성 서버를 띄워 전체 흐름을 확인한다. 열쇠와 비용이 들지 않는다.
import http from 'node:http'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict';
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
const tts = http.createServer(); let url, key;
tts.on('upgrade', (q, k) => {
  url = q.url; key = q.headers['xi-api-key'];
  k.write('HTTP/1.1 101 x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const send = o => { const d = Buffer.from(JSON.stringify(o)); const h = d.length < 126 ? Buffer.from([129, d.length]) : Buffer.from([129, 126, d.length >> 8, d.length & 255]); k.write(Buffer.concat([h, d])); };
  let b = Buffer.alloc(0); k.on('error', () => {});
  k.on('data', c => { b = Buffer.concat([b, c]); while (b.length > 5) {
    let n = b[1] & 127, o = 2; if (n === 126) { if (b.length < 8) return; n = b.readUInt16BE(2); o = 4; } if (b.length < o + 4 + n) return;
    const op = b[0] & 15, m = b.subarray(o, o + 4), p = Buffer.from(b.subarray(o + 4, o + 4 + n).map((v, i) => v ^ m[i & 3])); b = b.subarray(o + 4 + n);
    if (op === 8) { k.end(); return; } if (op !== 1) continue;
    const j = JSON.parse(p); heard.push(j);
    const a = Buffer.alloc(4800); for (let i = 0; i < 2400; i++) a.writeInt16LE(Math.sin(i / 9) * 6000 | 0, i * 2);
    if (j.flush || j.close_context) send({ context_id: j.context_id, audio: a.toString('base64'), is_final_audio_for_turn: true });
    if (j.close_context) send({ context_id: j.context_id, is_final: true });
  } });
});
const [lp, tp] = [await listen(llm), await listen(tts)];
const app = spawn(process.execPath, ['server.mjs'], { cwd: fileURLToPath(new URL('.', import.meta.url)), env: { ...process.env, PORT: process.env.KEEP || '0', LLM_URL: `http://127.0.0.1:${lp}/v1`, LLM_MODEL: 'fake', ELEVENLABS_API_KEY: 'k', VOICE_MJ: 'v1', VOICE_SH: '', VOICE_HK: '', ELEVEN_URL: `ws://127.0.0.1:${tp}` } });
app.stderr.pipe(process.stderr);
const base = await new Promise(r => app.stdout.on('data', d => { const m = /http:\S+/.exec(d); m && r(m[0].replace('localhost', '127.0.0.1')); }));
const post = (o, x = {}) => fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o), ...x });
try {
  const ev = (await (await post({ who: 'mj', text: '나 왔어', day: 15, history: [{ role: 'system', content: '몰래' }, { role: 'assistant', content: '뭐야' }] })).text()).trim().split('\n').map(JSON.parse);
  const txt = ev.filter(e => e.t === 'text').map(e => e.v).join('');
  assert.equal(txt, '뭐야. 밥은 먹었어? 안 먹었으면 떡볶이나 먹으러 가자.'); assert.equal(ev[0].v, 'smile');
  assert(ev.findIndex(e => e.t === 'audio') < ev.findIndex(e => e.t === 'textend'), '글이 다 나오기 전에 소리가 나와야 한다');
  assert.equal(heard[0].voices[0], 'v1'); assert.equal(heard.flatMap(h => h.inputs || []).map(i => i.text).join(''), '뭐야. [laughs] 밥은 먹었어? 안 먹었으면 떡볶이나 먹으러 가자.');
  assert.equal(key, 'k'); assert.match(url, /multi-stream-input\?model_id=eleven_v4_turbo/); assert(!ev.some(e => e.t === 'err'));
  assert.equal(asked.messages.filter(m => m.role === 'system').length, 1); assert.match(asked.messages[0].content, /8월 15일/);
  const n = heard.length, quiet = await (await post({ who: 'sh', text: '안녕' })).text(); assert(!/"audio"/.test(quiet)); assert.equal(heard.length, n);
  assert.equal((await post({ who: '__proto__', text: 'x' })).status, 400); assert.equal((await fetch(base + '/..%2fserver.mjs')).status, 404);
  assert.equal((await post({ who: 'mj', text: 'x' }, { headers: { 'content-type': 'text/plain' } })).status, 415);
  slow = true; const c = new AbortController(), r = await post({ who: 'mj', text: '끊기' }, { signal: c.signal }); await r.body.getReader().read(); c.abort(); await nap(300); assert(aborted, '말을 끊으면 언어 모델도 멈춰야 한다'); slow = false;
  console.log('모두 통과', JSON.stringify(ev.at(-1).ms));
  if (process.env.KEEP) { console.log(base); await nap(+process.env.HOLD || 60000); }
} finally { app.kill(); process.exit(process.exitCode); }
