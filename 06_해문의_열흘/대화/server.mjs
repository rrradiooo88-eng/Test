import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CAST, systemPrompt } from './characters.mjs';
import { ReplyParser } from './parser.mjs';
import { openVoice } from './voice.mjs';

const E = process.env, DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.js': 'text/javascript' };
const LLM_URL = (E.LLM_URL || 'http://localhost:11434/v1').replace(/\/$/, '');

async function* llm(messages, signal) {
  const r = await fetch(`${LLM_URL}/chat/completions`, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', ...(E.LLM_KEY && { authorization: `Bearer ${E.LLM_KEY}` }) },
    body: JSON.stringify({ model: E.LLM_MODEL, messages, stream: true, ...JSON.parse(E.LLM_EXTRA || '{}') }),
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

async function chat(req, res) {
  // JSON만 받는다. 다른 사이트가 사용자의 브라우저를 빌려 몰래 부르는 일을 막는다.
  if (!/^application\/json/.test(req.headers['content-type'] || '')) { res.writeHead(415).end(); return; }
  let b; try { b = await body(req); } catch { res.writeHead(400).end(); return; }
  const who = b.who, text = String(b.text || '').trim().slice(0, 300);
  if (!Object.hasOwn(CAST, who) || !text) { res.writeHead(400).end(); return; }
  const day = Math.min(22, Math.max(14, Number(b.day) || 14));
  const past = (Array.isArray(b.history) ? b.history : []).slice(-24).filter(m => m && ['user', 'assistant'].includes(m.role)).map(m => ({ role: m.role, content: String(m.content).slice(0, 600) }));
  const messages = [{ role: 'system', content: systemPrompt(who, { day, told: !!b.told }) }, ...past, { role: 'user', content: text }];

  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const out = o => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n'); };
  const stop = new AbortController(); res.on('close', () => stop.abort());
  const t0 = performance.now(), ms = {}; const mark = k => { ms[k] ??= Math.round(performance.now() - t0); };

  const voiceId = E[CAST[who].voice];
  let voice = null;
  if (b.voice !== false && E.ELEVENLABS_API_KEY && voiceId)
    voice = openVoice({ // 언어 모델이 첫 글자를 내기 전에 음성 연결부터 열어 둔다
      base: E.ELEVEN_URL || 'wss://api.elevenlabs.io', key: E.ELEVENLABS_API_KEY, model: E.TTS_MODEL || 'eleven_v4_turbo', voice: voiceId, signal: stop.signal,
      onAudio: a => { mark('audio'); out({ t: 'audio', v: a }); },
    });
  // 음성은 문장이나 어절 단위로 묶어 보낸다
  let pend = '';
  const speak = last => {
    if (!voice) return;
    const cut = last ? pend.length : Math.max(...[...pend.matchAll(/[\s.!?~…]/g)].map(m => m.index + 1), 0);
    if (cut) { const s = pend.slice(0, cut); pend = pend.slice(cut); if (s.trim()) voice.say(s); }
  };
  try {
    const p = new ReplyParser(({ show, say, expr }) => {
      if (expr) out({ t: 'expr', v: expr });
      if (show) { mark('text'); out({ t: 'text', v: show }); }
      if (say) { pend += say; speak(false); }
    });
    for await (const t of llm(messages, stop.signal)) p.push(t);
    speak(true);
    out({ t: 'textend' });
  } catch (e) {
    if (!stop.signal.aborted) out({ t: 'err', v: e.cause ? `언어 모델(${LLM_URL})에 연결하지 못했습니다.` : e.message });
  }
  if (voice) { voice.close(); try { await voice.done; } catch (e) { out({ t: 'err', v: e.message }); } }
  out({ t: 'done', ms }); res.end();
}

http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && p === '/api/chat') return await chat(req, res);
    if (p === '/api/cast') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(Object.entries(CAST).map(([id, c]) => ({ id, name: c.name, place: c.place, hello: c.hello, voice: !!(E.ELEVENLABS_API_KEY && E[c.voice]) }))));
    }
    const f = path.join(DIR, p === '/' ? 'index.html' : p);
    if (!f.startsWith(DIR + path.sep)) throw 0;
    const d = await readFile(f);
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(d);
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
}).listen(Number(E.PORT ?? 8790), E.HOST || '127.0.0.1', function () {
  console.log(`http://localhost:${this.address().port}`);
  if (!E.LLM_MODEL) console.log('LLM_MODEL이 비어 있습니다. .env를 채워 주세요.');
  if (!E.ELEVENLABS_API_KEY) console.log('ELEVENLABS_API_KEY가 없어 글로만 대답합니다.');
});
