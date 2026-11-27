import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
for (const file of ['README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'SECURITY.md']) {
  fs.copyFileSync(path.join(root, file), path.join(dist, file));
}
