// 일레븐랩스 실시간 대화 음성. 글을 받는 대로 보내고, 돌아오는 소리 조각을 바로 넘긴다.
export function openVoice({ base, key, model, voice, signal, onAudio }) {
  const url = `${base}/v1/text-to-dialogue/multi-stream-input?model_id=${model}&output_format=pcm_24000&language_code=ko`;
  const ws = new WebSocket(url, { headers: { 'xi-api-key': key } });
  const id = 'reply', wait = [];
  let first = true, chars = 0, flushed = false, settled = false, finish, fail;
  const done = new Promise((a, b) => { finish = a; fail = b; });
  done.catch(() => {});
  const end = err => { if (settled) return; settled = true; err ? fail(err) : finish(); try { ws.close(); } catch {} };
  const send = o => { const s = JSON.stringify({ context_id: id, ...o }); ws.readyState === 1 ? ws.send(s) : wait.push(s); };
  ws.onopen = () => { ws.send(JSON.stringify({ context_id: id, voices: [voice] })); wait.splice(0).forEach(s => ws.send(s)); };
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.error) return end(new Error(`음성 서버: ${m.message || m.error}`));
    if (m.audio) onAudio(m.audio);
    if (m.is_final === true) end();
  };
  ws.onerror = () => end(new Error('음성 서버에 연결하지 못했습니다. 열쇠와 네트워크를 확인하세요.'));
  ws.onclose = () => end(new Error('음성이 끝나기 전에 연결이 끊겼습니다.'));
  signal.addEventListener('abort', () => end(), { once: true });
  const timer = setTimeout(() => end(new Error('음성 서버가 30초 동안 끝내지 못했습니다.')), 30000);
  done.finally(() => clearTimeout(timer)).catch(() => {});
  return {
    done,
    say(text) {
      send({ inputs: [{ text, voice_id: voice, new_turn: first }] }); first = false; chars += text.length;
      // 기본값은 마흔 자쯤 모일 때까지 기다린다. 첫 문장이 끝나면 바로 만들라고 재촉한다.
      if (!flushed && chars >= 6 && /[.!?~…]\s*$/.test(text)) { flushed = true; send({ flush: true }); }
    },
    close() { chars ? send({ close_context: true }) : end(); },
  };
}
