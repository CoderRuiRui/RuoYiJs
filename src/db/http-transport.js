import { MessageType } from './protocol.js';

function decodeTypedArrays(value) {
  if (Array.isArray(value)) return value.map(decodeTypedArrays);
  if (value && typeof value === 'object') {
    if (value.__ruoyiType === 'Uint8Array' && typeof value.base64 === 'string') {
      return Uint8Array.from(atob(value.base64), (char) => char.charCodeAt(0));
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeTypedArrays(item)]));
  }
  return value;
}

function errorMessage(id, type, error) {
  return {
    id,
    type: MessageType.ERROR,
    payload: {
      operation: type,
      code: error?.code || 'NETWORK',
      message: error?.message || '网络请求失败'
    }
  };
}

export class HttpTransport {
  constructor({ baseURL = '', getToken = () => '', onMessage = () => {}, onError = () => {} } = {}) {
    this.baseURL = baseURL.replace(/\/$/, '');
    this.getToken = getToken;
    this.onmessage = onMessage;
    this.onmessageerror = onError;
    this.closed = false;
    this.eventSeq = 0;
    this.eventTimer = null;
  }

  start() {
    this.closed = false;
    this.eventTimer = setInterval(() => this.pollEvents(), 3000);
    this.pollEvents();
  }

  close() {
    this.closed = true;
    if (this.eventTimer) clearInterval(this.eventTimer);
    this.eventTimer = null;
  }

  headers(extra = {}) {
    const token = this.getToken();
    return token ? { ...extra, authorization: `Bearer ${token}` } : extra;
  }

  emit(message) {
    this.onmessage?.({ data: message });
  }

  async pollEvents() {
    if (this.closed) return;
    const token = this.getToken();
    if (!token) return;
    try {
      const response = await fetch(`${this.baseURL}/api/events?after=${this.eventSeq}`, { headers: this.headers(), cache: 'no-store' });
      if (!response.ok) return;
      const data = decodeTypedArrays(await response.json());
      this.eventSeq = Number(data.nextSeq || this.eventSeq);
      for (const event of data.events || []) this.emit({ type: event.type, payload: event.payload });
    } catch {}
  }

  async postMessage(request) {
    if (this.closed) return;
    const { id, type, payload = {} } = request;
    try {
      if (type === MessageType.DB_EXPORT) {
        const response = await fetch(`${this.baseURL}/api/database/export`, { headers: this.headers() });
        if (!response.ok) throw new Error(`导出失败: ${response.status}`);
        const data = new Uint8Array(await response.arrayBuffer());
        this.emit({ id, type: MessageType.RESULT, payload: { operation: type, data } });
        return;
      }
      if (type === MessageType.DB_IMPORT) {
        const bytes = payload.bytes instanceof Uint8Array ? payload.bytes : Uint8Array.from(payload.bytes || []);
        const response = await fetch(`${this.baseURL}/api/database/import`, {
          method: 'POST',
          headers: this.headers({ 'content-type': 'application/x-sqlite3' }),
          body: bytes
        });
        const result = decodeTypedArrays(await response.json());
        if (!response.ok) throw new Error(result.message || `导入失败: ${response.status}`);
        this.emit({ id, type: MessageType.RESULT, payload: { operation: type, data: result.payload?.data || result.data } });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35000);
      try {
        const response = await fetch(`${this.baseURL}/api/rpc`, {
          method: 'POST',
          headers: this.headers({ 'content-type': 'application/json' }),
          body: JSON.stringify(request),
          signal: controller.signal
        });
        const result = decodeTypedArrays(await response.json());
        this.emit(result.id ? result : { ...result, id });
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      this.emit(errorMessage(id, type, error));
      this.onmessageerror?.(error);
    }
  }
}
