/** Check-ins saved without connection wait here and are sent later (SPEC §1.3). */

import { api, ApiError } from './api';
import type { CheckinBody } from './types';

const KEY = 'mejorate.queue';

interface QueuedCheckin {
  date: string;
  body: CheckinBody;
}

function read(): QueuedCheckin[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as QueuedCheckin[];
  } catch {
    return [];
  }
}

function write(items: QueuedCheckin[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function enqueueCheckin(date: string, body: CheckinBody): void {
  const items = read().filter((item) => item.date !== date); // newest wins
  items.push({ date, body });
  write(items);
}

export function pendingCount(): number {
  return read().length;
}

/** Sends what is pending. Returns how many were sent. */
export async function flushQueue(): Promise<number> {
  let sent = 0;
  for (const item of read()) {
    try {
      await api(`/checkins/${item.date}`, 'PUT', item.body);
      sent += 1;
      write(read().filter((other) => other.date !== item.date));
    } catch (error) {
      if (error instanceof ApiError && error.isNetwork) break; // still offline
      // Rejected by the server (e.g. logged out): drop it so it does not block the queue.
      write(read().filter((other) => other.date !== item.date));
    }
  }
  return sent;
}
