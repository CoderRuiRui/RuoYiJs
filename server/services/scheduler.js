export function createScheduler(runtime, eventHub) {
  let enabled = runtime.db.selectValue("SELECT value FROM app_meta WHERE key = 'scheduler_enabled'") !== '0';
  let taskRunning = false;
  let metricRunning = false;
  let stopped = false;
  let lastRun = null;

  function persist() {
    runtime.db.prepare("INSERT INTO app_meta(key, value) VALUES ('scheduler_enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind([enabled ? '1' : '0']).stepFinalize();
  }

  function status() {
    return { enabled, lastRun };
  }

  async function tick() {
    if (!enabled || stopped || taskRunning) return;
    taskRunning = true;
    try {
      lastRun = runtime.schedulerTick();
      eventHub.publish('scheduler.status', { enabled, lastRun });
    } finally {
      taskRunning = false;
    }
  }

  async function sample() {
    if (stopped || metricRunning) return;
    metricRunning = true;
    try {
      const snapshot = runtime.sampleMetrics({ storageUsage: 0, queueLength: runtime.queueLength });
      eventHub.publish('metrics.sampled', snapshot);
      const events = runtime.evaluateAlerts();
      if (events.length) eventHub.publish('alert.triggered', { events });
      return snapshot;
    } finally {
      metricRunning = false;
    }
  }

  const taskTimer = setInterval(tick, 5000);
  const metricTimer = setInterval(sample, 30000);
  tick();
  sample();

  return {
    status,
    pause() { enabled = false; persist(); eventHub.publish('scheduler.status', status()); return status(); },
    resume() { enabled = true; persist(); eventHub.publish('scheduler.status', status()); tick(); return status(); },
    sampleNow: sample,
    stop() { stopped = true; clearInterval(taskTimer); clearInterval(metricTimer); }
  };
}
