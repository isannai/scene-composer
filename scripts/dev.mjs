// 서버(5181)와 화면(5180)을 같이 띄움. Ctrl+C 하면 둘 다 꺼짐
import { spawn } from 'node:child_process';

const run = (name, dir) => {
  const p = spawn('npm', ['--prefix', dir, 'run', 'dev'], { stdio: ['ignore', 'pipe', 'pipe'], shell: true });
  const tag = s => s.toString().split(/\r?\n/).filter(Boolean).forEach(l => console.log(`[${name}] ${l}`));
  p.stdout.on('data', tag); p.stderr.on('data', tag);
  p.on('exit', c => { console.log(`[${name}] 종료 (${c})`); process.exit(c ?? 0); });
  return p;
};
const kids = [run('server', 'server/nodejs'), run('web', 'web')];
const stop = () => { for (const k of kids) k.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
