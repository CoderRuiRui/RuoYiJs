import { MessageType, createRequest } from './protocol.js';

export function runWorkerSmoke() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../workers/db.worker.js', import.meta.url), { type: 'module' });
    const request = createRequest('smoke.init');
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error('Worker 烟雾测试超时'));
    }, 15000);

    worker.onmessage = ({ data }) => {
      if (data.id !== request.id) return;
      clearTimeout(timeout);
      worker.terminate();
      if (data.type === MessageType.ERROR) {
        reject(new Error(data.payload?.message || 'Worker 烟雾测试失败'));
      } else {
        resolve(data.payload?.data || {});
      }
    };
    worker.onerror = (event) => {
      clearTimeout(timeout);
      worker.terminate();
      reject(new Error(event.message || 'Worker 加载失败'));
    };
    worker.postMessage(request);
  });
}
