export const SQLITE_HEADER = 'SQLite format 3\0';

export function hasSqliteHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16) return false;
  return new TextDecoder().decode(bytes.slice(0, 16)) === SQLITE_HEADER;
}

export function toDownloadBlob(bytes) {
  return new Blob([bytes], { type: 'application/x-sqlite3' });
}
