// 준비부터 실행까지 한 번에. 처음에는 모델을 받느라 오래 걸리고, 다음부터는 바로 켜진다.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DEFAULT_MODEL } from './characters.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url)), win = process.platform === 'win32';
const model = process.env.LLM_MODEL || DEFAULT_MODEL, venv = path.join(dir, '.venv');
const bin = n => path.join(venv, win ? 'Scripts' : 'bin', n + (win ? '.exe' : ''));
const run = (c, a) => spawnSync(c, a, { stdio: 'inherit', cwd: dir }).status === 0;
const has = (c, a) => spawnSync(c, a, { stdio: 'ignore' }).status === 0;
const up = u => fetch(u, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);
const nap = t => new Promise(r => setTimeout(r, t));
const wait = async (u, sec) => { for (let i = 0; i < sec; i++) { if (await up(u)) return true; await nap(1000); } return false; };
const kids = [], quit = m => { if (m) console.error('\n' + m); kids.forEach(k => k.kill()); process.exit(m ? 1 : 0); };
process.on('SIGINT', () => quit()); process.on('SIGTERM', () => quit()); process.on('SIGHUP', () => quit());

const OLLAMA = 'http://127.0.0.1:11434', TTS = 'http://127.0.0.1:7788';
if (!has('ollama', ['--version'])) quit('올라마가 없습니다. https://ollama.com/download 에서 설치한 뒤 다시 실행해 주세요.');
if (!await up(OLLAMA)) { kids.push(spawn('ollama', ['serve'], { stdio: 'ignore' })); if (!await wait(OLLAMA, 20)) quit('올라마를 켜지 못했습니다.'); }
if (!has('ollama', ['show', model])) { console.log(`대답 모델(${model})을 받습니다. 처음 한 번만 걸립니다.`); if (!run('ollama', ['pull', model])) quit('대답 모델을 받지 못했습니다.'); }

if (!await up(TTS + '/v1/health')) {
  if (!existsSync(bin('supertonic'))) {
    console.log('음성 프로그램을 설치합니다. 처음 한 번만 걸립니다.');
    const pkg = 'supertonic[serve]==1.3.1';
    if (has('uv', ['--version'])) { // 맥 실행 파일은 파이썬까지 알아서 받는 도구를 쓴다
      if (!run('uv', ['venv', '-q', '--clear', '--python', '3.12', venv]) || !run('uv', ['pip', 'install', '-q', '--python', bin('python'), pkg])) quit('음성 프로그램을 설치하지 못했습니다.');
    } else {
      const py = [['py', ['-3']], ['python3', []], ['python', []]].find(([c, a]) => has(c, [...a, '-c', 'import sys;sys.exit(sys.version_info<(3,9))']));
      if (!py) quit('파이썬 3.9 이상이 없습니다. https://www.python.org/downloads 에서 설치한 뒤 다시 실행해 주세요.');
      if (!run(py[0], [...py[1], '-m', 'venv', venv]) || !run(bin('python'), ['-m', 'pip', 'install', '-q', pkg])) quit('음성 프로그램을 설치하지 못했습니다.');
    }
  }
  console.log('음성 프로그램을 켭니다. 처음에는 음성 모델 400MB를 받습니다.');
  kids.push(spawn(bin('supertonic'), ['serve', '--log-level', 'warning'], { stdio: 'inherit' }));
  if (!await wait(TTS + '/v1/health', 900)) quit('음성 프로그램을 켜지 못했습니다.');
}
// 첫 대답이 늦지 않게 모델을 미리 올려 둔다
await fetch(OLLAMA + '/api/generate', { method: 'POST', body: JSON.stringify({ model, keep_alive: '30m' }) }).catch(() => {});
const app = spawn(process.execPath, ['server.mjs'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }); kids.push(app);
app.on('exit', () => quit('대화 서버가 꺼졌습니다.'));
app.stdout.once('data', d => {
  const u = String(d).trim(); console.log(`\n준비됐습니다: ${u}\n끄려면 이 창을 닫으세요.`);
  if (!process.env.NO_OPEN) spawn(win ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open', win ? ['/c', 'start', '', u] : [u], { stdio: 'ignore' }).on('error', () => {});
});
