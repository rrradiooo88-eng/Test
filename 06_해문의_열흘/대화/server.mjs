import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CAST, DEFAULT_MODEL, systemPrompt } from './characters.mjs';
import { ReplyParser } from './parser.mjs';
import { openVoice } from './voice.mjs';

const E = process.env, DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.js': 'text/javascript' };
// 대답은 올라마, 목소리는 수퍼토닉. 둘 다 내 컴퓨터에서 돌아서 돈이 들지 않는다.
const LLM_URL = (E.LLM_URL || 'http://127.0.0.1:11434/v1').replace(/\/$/, '');
const LLM_MODEL = E.LLM_MODEL || DEFAULT_MODEL;
const LLM_EXTRA = { temperature: 0.8, reasoning_effort: 'none', ...JSON.parse(E.LLM_EXTRA || '{}') };
const TTS_URL = (E.TTS_URL || 'http://127.0.0.1:7788').replace(/\/$/, '');
const TTS_STEPS = Number(E.TTS_STEPS || 8);
const ttsUp = () => fetch(`${TTS_URL}/v1/health`, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

async function* llm(messages, signal, extra) {
  const r = await fetch(`${LLM_URL}/chat/completions`, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: LLM_MODEL, messages, stream: true, ...LLM_EXTRA, ...extra }),
  });
  if (!r.ok) throw new Error(`언어 모델이 ${r.status} 오류를 냈습니다: ${(await r.text()).slice(0, 200)}`);
  let buf = ''; const dec = new TextDecoder();
  for await (const c of r.body) {
    buf += dec.decode(c, { stream: true });
    const lines = buf.split('\n'); buf = lines.pop();
    for (const l of lines) {
      if (!l.startsWith('data:')) continue;
      const d = l.slice(5).trim(); if (d === '[DONE]') return;
      const j = JSON.parse(d); if (j.error) throw new Error(`언어 모델: ${j.error.message || j.error}`);
      const t = j.choices?.[0]?.delta?.content; if (t) yield t;
    }
  }
}

async function body(req) {
  let s = ''; req.setEncoding('utf8');
  for await (const c of req) { s += c; if (s.length > 60000) throw new Error('보낸 내용이 너무 깁니다.'); }
  return JSON.parse(s);
}

async function chat(req, res, warm) {
  // JSON만 받는다. 다른 사이트가 사용자의 브라우저를 빌려 몰래 부르는 일을 막는다.
  if (!/^application\/json/.test(req.headers['content-type'] || '')) { res.writeHead(415).end(); return; }
  let b; try { b = await body(req); } catch { res.writeHead(400).end(); return; }
  const who = b.who, text = String(b.text || '').trim().slice(0, 300);
  if (!Object.hasOwn(CAST, who) || !(text || warm)) { res.writeHead(400).end(); return; }
  const day = Math.min(22, Math.max(14, Number(b.day) || 14));
  const past = (Array.isArray(b.history) ? b.history : []).slice(-24).filter(m => m && ['user', 'assistant'].includes(m.role)).map(m => ({ role: m.role, content: String(m.content).slice(0, 600) }));
  const messages = [{ role: 'system', content: systemPrompt(who, { day, told: !!b.told }) }, ...past, { role: 'user', content: text }];

  if (warm) { // 인물 앞에 섰을 때 설정을 미리 읽혀 두면 첫 대답이 빨라진다
    res.writeHead(204).end(); messages.pop();
    try { for await (const _ of llm([...messages, { role: 'user', content: '.' }], AbortSignal.timeout(90000), { max_tokens: 1 })); } catch {}
    return;
  }
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const out = o => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n'); };
  const stop = new AbortController(); res.on('close', () => stop.abort());
  const t0 = performance.now(), ms = {}; const mark = k => { ms[k] ??= Math.round(performance.now() - t0); };

  const c = CAST[who];
  const voice = b.voice === false ? null : openVoice({
    url: TTS_URL, voice: c.voice, speed: c.speed, steps: TTS_STEPS, signal: stop.signal,
    onAudio: (v, rate) => { mark('audio'); out({ t: 'audio', v, rate }); },
  });
  try {
    const p = new ReplyParser(({ show, say, expr }) => {
      if (expr) out({ t: 'expr', v: expr });
      if (show) { mark('text'); out({ t: 'text', v: show }); }
      if (say) voice?.say(say);
    });
    for await (const t of llm(messages, stop.signal)) p.push(t);
    out({ t: 'textend' });
  } catch (e) {
    if (!stop.signal.aborted) out({ t: 'err', v: e.cause ? '올라마가 꺼져 있습니다. 올라마를 켜고 다시 말을 걸어 주세요.' : e.message });
  }
  if (voice) { try { await voice.end(); } catch (e) { out({ t: 'err', v: e.message }); } }
  out({ t: 'done', ms }); res.end();
}

http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && p === '/api/chat') return await chat(req, res);
    if (req.method === 'POST' && p === '/api/warm') return await chat(req, res, true);
    if (p === '/api/cast') {
      const voice = await ttsUp();
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(Object.entries(CAST).map(([id, c]) => ({ id, name: c.name, place: c.place, hello: c.hello, voice }))));
    }
    const f = path.join(DIR, p === '/' ? 'index.html' : p);
    if (!f.startsWith(DIR + path.sep)) throw 0;
    const d = await readFile(f);
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(d);
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
}).listen(Number(E.PORT ?? 8790), E.HOST || '127.0.0.1', function () {
  console.log(`http://localhost:${this.address().port}`);
});
