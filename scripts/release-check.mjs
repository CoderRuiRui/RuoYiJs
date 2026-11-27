import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dist = path.resolve('dist');
if (!fs.existsSync(dist)) throw new Error('dist 不存在');
const files = [];
const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
};
walk(dist);
const hash = crypto.createHash('sha256');
for (const file of files.sort()) hash.update(path.relative(dist, file));
hash.update(fs.readFileSync(path.join(dist, 'index.html')));
console.log(JSON.stringify({
  checkedAt: new Date().toISOString(),
  fileCount: files.length,
  totalBytes: files.reduce((sum, file) => sum + fs.statSync(file).size, 0),
  distHash: hash.digest('hex'),
  rollback: '导出 admin.sqlite → 部署旧 dist → 打开验证 → 必要时导入备份'
}, null, 2));
