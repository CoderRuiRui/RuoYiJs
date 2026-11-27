import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['server/index.js'], { stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT || '3000' } }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'server', '--host', '127.0.0.1'], { stdio: 'inherit' })
];

function stop() {
  for (const child of children) child.kill();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const child of children) child.on('exit', (code) => {
  stop();
  if (code) process.exitCode = code;
});
