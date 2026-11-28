export class EventHub {
  constructor(limit = 200) {
    this.limit = limit;
    this.sequence = 0;
    this.queues = new Map();
    this.history = [];
    this.targetHistory = new Map();
  }

  publish(type, payload = {}, targetTokenHash = '') {
    const event = { seq: ++this.sequence, type, payload };
    if (targetTokenHash) {
      const queue = this.targetHistory.get(targetTokenHash) || [];
      queue.push(event);
      if (queue.length > this.limit) queue.splice(0, queue.length - this.limit);
      this.targetHistory.set(targetTokenHash, queue);
    } else {
      this.history.push(event);
      if (this.history.length > this.limit) this.history.splice(0, this.history.length - this.limit);
    }
    for (const [tokenHash, queue] of this.queues) {
      if (targetTokenHash && tokenHash !== targetTokenHash) continue;
      queue.push(event);
      if (queue.length > this.limit) queue.splice(0, queue.length - this.limit);
    }
    return event;
  }

  list(tokenHash, after = 0) {
    let queue = this.queues.get(tokenHash);
    if (!queue) {
      queue = [];
      this.queues.set(tokenHash, queue);
      const backlog = this.history.concat(this.targetHistory.get(tokenHash) || []).sort((a, b) => a.seq - b.seq);
      return { events: backlog.filter((event) => event.seq > Number(after || 0)), nextSeq: this.sequence };
    }
    return { events: queue.filter((event) => event.seq > Number(after || 0)), nextSeq: this.sequence };
  }

  remove(tokenHash) {
    this.queues.delete(tokenHash);
    this.targetHistory.delete(tokenHash);
  }

  reset() {
    this.queues.clear();
    this.history = [];
    this.targetHistory.clear();
  }
}
