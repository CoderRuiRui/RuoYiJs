import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const required = ['index.html'];
const files = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(path.relative(dist, full).replaceAll('\\', '/'));
  }
}

if (!fs.existsSync(dist)) throw new Error('dist 不存在，请先运行 npm run build');
walk(dist);
for (const file of required) if (!files.includes(file)) throw new Error(`缺少 ${file}`);
if (!files.some((file) => file.endsWith('.wasm'))) throw new Error('dist 缺少 SQLite WASM');
if (!files.some((file) => file.includes('db.worker'))) throw new Error('dist 缺少数据库 Worker');
if (files.some((file) => /\.(java|class|jar)$/i.test(file))) throw new Error('dist 包含 Java 产物');

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const scriptMatch = html.match(/src="([^"]+\.js)"/);
if (!scriptMatch) throw new Error('index.html 缺少入口脚本');
const entry = fs.readFileSync(path.join(dist, scriptMatch[1].replace(/^\.\//, '')), 'utf8');
if (/sqlite3InitModule|installOpfsSAHPoolVfs|OpfsSAHPoolDb/.test(entry)) throw new Error('主线程入口包含 SQLite 初始化代码');

console.log(`静态产物校验通过：${files.length} 个文件`);
for (const file of files.sort()) console.log(file);
