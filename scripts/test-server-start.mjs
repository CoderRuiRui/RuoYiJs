import fs from 'node:fs';

fs.rmSync('test-results/server-e2e', { recursive: true, force: true });
process.env.PORT = '3101';
process.env.HOST = '127.0.0.1';
process.env.DATA_DIR = './test-results/server-e2e';
process.env.ADMIN_PASSWORD = 'admin123';
await import('../server/index.js');
