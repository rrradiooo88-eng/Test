// 내 컴퓨터에서 도는 수퍼토닉 3 음성. 대답을 문장으로 끊어, 첫 문장이 끝나는 즉시 소리를 만든다.
const TAGS = { laughs: '<laugh>', giggles: '<laugh>', sighs: '<sigh>' };

// wav 파일에서 16비트 소리 알맹이만 꺼낸다
export function readWav(b) {
  let rate = 44100;
  for (let p = 12; p + 8 <= b.length;) {
    const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      rate = b.readUInt32LE(p + 12);
      if (b.readUInt16LE(p + 10) !== 1 || b.readUInt16LE(p + 22) !== 16) throw new Error('음성 형식이 16비트 한 채널이 아닙니다.');
    }
    if (id === 'data') return { rate, pcm: b.subarray(p + 8, Math.min(b.length, p + 8 + n)) };
    p += 8 + n + (n & 1);
  }
  throw new Error('음성 파일을 읽지 못했습니다.');
}

export async function synth({ url, text, voice, speed, steps, signal }) {
  const r = await fetch(`${url}/v1/tts`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, voice, lang: 'ko', speed, steps, response_format: 'wav' }) });
  if (!r.ok) throw Object.assign(new Error(`음성 프로그램이 ${r.status} 오류를 냈습니다: ${(await r.text()).slice(0, 160)}`), { reply: true });
  return Buffer.from(await r.arrayBuffer());
}

export function openVoice({ url, voice, speed, steps, signal, onAudio }) {
  let buf = '', chain = Promise.resolve();
  const make = text => { // 앞 문장이 끝난 뒤에 다음 문장을 만든다. 순서가 섞이지 않고 컴퓨터도 덜 버겁다.
    chain = chain.then(async () => {
      if (signal.aborted) return;
      let w;
      try { w = await synth({ url, text, voice, speed, steps, signal }); }
      catch (e) { if (signal.aborted) return; throw e.reply ? e : new Error('음성 프로그램이 꺼져 있습니다. 글로만 대답합니다.'); }
      const { rate, pcm } = readWav(w);
      if (!signal.aborted) onAudio(pcm.toString('base64'), rate);
    });
    chain.catch(() => {});
  };
  const clean = s => s.replace(/\[(\w+)\]\s*/g, (_, t) => (TAGS[t] ? TAGS[t] + ' ' : '')).trim();
  const flush = s => { const t = clean(s); if (/[가-힣a-z0-9]/i.test(t.replace(/<\w+>/g, ''))) make(t); };
  return {
    say(text) {
      buf += text;
      for (let m; (m = /^[\s\S]*?[.!?~…]+["'”’]?(?=\s)/.exec(buf));) { flush(m[0]); buf = buf.slice(m[0].length); }
    },
    end() { flush(buf); buf = ''; return chain; },
  };
}
