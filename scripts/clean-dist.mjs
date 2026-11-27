import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
fs.mkdirSync(dist, { recursive: true });

function removeFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) removeFiles(full);
    else fs.unlinkSync(full);
  }
}

removeFiles(dist);
for (const entry of fs.readdirSync(dist, { withFileTypes: true })) {
  if (entry.isDirectory()) fs.rmdirSync(path.join(dist, entry.name));
}
