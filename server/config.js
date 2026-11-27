import path from 'node:path';

const production = process.env.NODE_ENV === 'production';

export const config = Object.freeze({
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 3000),
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  databaseFile: path.resolve(process.env.DATA_DIR || './data', 'admin.sqlite'),
  lockFile: path.resolve(process.env.DATA_DIR || './data', 'admin.sqlite.lock'),
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  adminPassword: process.env.ADMIN_PASSWORD || (production ? '' : 'admin123'),
  production,
  jsonLimit: process.env.MAX_JSON_BODY || '16mb',
  binaryLimit: Number(process.env.MAX_DB_BYTES || 64 * 1024 * 1024)
});

if (production && !config.adminPassword) {
  throw new Error('生产环境必须设置 ADMIN_PASSWORD');
}
