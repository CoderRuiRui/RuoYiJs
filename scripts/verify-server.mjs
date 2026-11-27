import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE smoke(id INTEGER PRIMARY KEY, value TEXT)');
db.prepare('INSERT INTO smoke(value) VALUES (?)').run('ok');
const value = db.prepare('SELECT value FROM smoke').get().value;
db.close();
if (value !== 'ok') throw new Error('node:sqlite smoke failed');

const files = [
  'server/index.js', 'server/app.js', 'server/config.js',
  'server/db/node-sqlite-adapter.js', 'server/db/open-database.js', 'server/db/sql-loader.js',
  'server/services/runtime.js', 'server/services/rpc.js', 'server/services/scheduler.js',
  'server/services/events.js', 'server/services/presence.js',
  'server/workers/sql-console.worker.js'
];
for (const file of files) {
  if (!fs.existsSync(file)) throw new Error(`缺少 ${file}`);
  const result = spawnSync(process.execPath, ['--check', path.resolve(file)], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`语法检查失败: ${file}`);
}
if (!fs.existsSync('dist/index.html')) throw new Error('dist 不存在，请先构建');
console.log(`服务端校验通过：${files.length} 个文件，node:sqlite 可用`);
