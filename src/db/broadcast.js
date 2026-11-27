const CHANNEL_NAME = 'ruoyi-static:admin.sqlite';

export class DbBroadcast {
  constructor(onMessage) {
    this.id = crypto.randomUUID();
    this.channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);
    this.onMessage = onMessage;
    if (this.channel) this.channel.onmessage = ({ data }) => {
      if (data?.source === this.id) return;
      this.onMessage?.(data);
    };
  }

  publish(change) {
    this.channel?.postMessage({ ...change, source: this.id });
  }

  close() {
    this.channel?.close();
    this.channel = null;
  }
}
