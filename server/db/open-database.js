import fs from 'node:fs';
import path from 'node:path';
import { NodeSqliteAdapter } from './node-sqlite-adapter.js';

function removeLock(lockFile) {
  try { fs.unlinkSync(lockFile); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function acquireLock(lockFile) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  try {
    const fd = fs.openSync(lockFile, 'wx');
    fs.writeFileSync(fd, String(process.pid));
    fs.closeSync(fd);
    return;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(fs.readFileSync(lockFile, 'utf8').trim());
    try {
      process.kill(pid, 0);
      throw new Error(`数据库已被进程 ${pid} 占用`);
    } catch (checkError) {
      if (checkError.code === 'ESRCH') {
        fs.unlinkSync(lockFile);
        return acquireLock(lockFile);
      }
      throw checkError;
    }
  }
}

export function openServerDatabase({ file, lockFile }) {
  acquireLock(lockFile);
  const db = new NodeSqliteAdapter(file);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA synchronous = NORMAL');
  } catch (error) {
    db.close();
    removeLock(lockFile);
    throw error;
  }
  const store = {
    db,
    file,
    lockFile,
    close() {
      this.db.close();
      removeLock(this.lockFile);
    }
  };
  return store;
}

export function readDatabaseFile(store) {
  store.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  return new Uint8Array(fs.readFileSync(store.file));
}
