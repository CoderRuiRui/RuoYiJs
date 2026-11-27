function parseField(value, min, max) {
  const values = new Set();
  for (const part of String(value).split(',')) {
    if (part === '*') {
      for (let number = min; number <= max; number += 1) values.add(number);
      continue;
    }
    const stepMatch = part.match(/^(\*|\d+(?:-\d+)?)\/(\d+)$/);
    if (stepMatch) {
      const base = stepMatch[1];
      const step = Number(stepMatch[2]);
      const start = base === '*' ? min : Number(base.split('-')[0]);
      const end = base === '*' ? max : Number(base.split('-')[1] || base);
      for (let number = start; number <= end; number += step) values.add(number);
      continue;
    }
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      for (let number = Number(range[1]); number <= Number(range[2]); number += 1) values.add(number);
      continue;
    }
    const number = Number(part);
    if (Number.isInteger(number) && number >= min && number <= max) values.add(number);
  }
  return values;
}

export function nextCronRun(expression, from = new Date()) {
  const fields = String(expression || '').trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const minutes = parseField(fields[0], 0, 59);
  const hours = parseField(fields[1], 0, 23);
  const days = parseField(fields[2], 1, 31);
  const months = parseField(fields[3], 1, 12);
  const weekdays = parseField(fields[4], 0, 6);
  if (![minutes, hours, days, months, weekdays].every((field) => field.size)) return null;
  const cursor = new Date(from);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  for (let index = 0; index < 366 * 24 * 60; index += 1) {
    const monthMatch = months.has(cursor.getMonth() + 1);
    const dayMatch = days.has(cursor.getDate());
    const weekdayMatch = weekdays.has(cursor.getDay());
    const calendarMatch = fields[2] === '*' || fields[4] === '*'
      ? dayMatch && weekdayMatch
      : dayMatch || weekdayMatch;
    if (monthMatch && calendarMatch && hours.has(cursor.getHours()) && minutes.has(cursor.getMinutes())) {
      return cursor;
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return null;
}

export function shouldRunJob(job, now, lastRun) {
  if (!lastRun) return false;
  if (!job.cron_expression) return now.getTime() - lastRun.getTime() >= 60000;
  const next = nextCronRun(job.cron_expression, lastRun);
  return Boolean(next && now.getTime() >= next.getTime());
}
