export function createError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function normalizeError(error, operation = 'unknown') {
  const message = String(error?.message || '未知错误');
  let code = error?.code || 'INTERNAL';
  if (/UNIQUE constraint failed/i.test(message)) code = 'CONSTRAINT';
  else if (/FOREIGN KEY constraint failed/i.test(message)) code = 'CONSTRAINT';
  else if (/NOT NULL constraint failed/i.test(message)) code = 'CONSTRAINT';
  else if (/database is locked|SQLITE_BUSY/i.test(message)) code = 'BUSY';
  else if (/cannot start a transaction within a transaction/i.test(message)) code = 'TRANSACTION_ACTIVE';
  return {
    operation,
    code,
    message,
    sqliteCode: Number(error?.sqliteCode || error?.resultCode || 0) || undefined
  };
}
