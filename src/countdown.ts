// Pure rules for the countdown, kept apart from React so they can be tested.

/** What a Home Assistant entity state response looks like, as far as we care. */
export interface HaState {
  entity_id?: string;
  state?: string;
  attributes?: { friendly_name?: string; [key: string]: unknown };
}

/** States Home Assistant uses for "there is no value right now". */
const NO_VALUE = new Set(['', 'unknown', 'unavailable', 'none', 'null']);

/** The instant a timestamp sensor's state names, or null when it names none.
 *  Timestamp sensors report ISO 8601 with an offset ("2026-11-21T08:00:00+00:00"),
 *  so the parsed instant is exact whatever clock the display runs on. */
export function parseTarget(state: string | undefined | null): Date | null {
  if (typeof state !== 'string') return null;
  const value = state.trim();
  if (NO_VALUE.has(value.toLowerCase())) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms) : null;
}

export interface Remaining {
  done: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Time left from `now` to `target`, split into parts. Rounds up to the next
 *  whole second so the display reaches 0 exactly at the target, not a second
 *  early. */
export function remaining(target: Date, now: Date): Remaining {
  const ms = target.getTime() - now.getTime();
  if (ms <= 0) return { done: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  let total = Math.ceil(ms / 1000);
  const days = Math.floor(total / 86400);
  total -= days * 86400;
  const hours = Math.floor(total / 3600);
  total -= hours * 3600;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return { done: false, days, hours, minutes, seconds };
}

/** The base URL with no trailing slash, or null if it isn't an http(s) URL. */
export function normalizeServerUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return value;
  } catch {
    return null;
  }
}

/** Entity ids are `domain.object_id`; anything else would build a bad URL. */
export function isEntityId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(value.trim());
}

/** The friendly name of an entity, falling back to a tidied object id. */
export function entityLabel(data: HaState | null, entityId: string): string {
  const name = data?.attributes?.friendly_name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  const objectId = entityId.split('.')[1] ?? entityId;
  const words = objectId.replace(/_/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : entityId;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** How long a departure that just passed keeps the wall on the finished text
 *  before the card falls back to the empty text. */
export const JUST_LEFT_MS = 60_000;

/** The departure to count down to: the sensor's time, kept for a minute
 *  after it passes so the finished text gets its moment, then null until
 *  Home Assistant moves the sensor on to the next one. */
export function activeTarget(target: Date | null, now: Date): Date | null {
  if (!target) return null;
  return target.getTime() > now.getTime() - JUST_LEFT_MS ? target : null;
}

/** The event's name from the sensor's attributes (the `event` key by
 *  default), or null when there is none to show. */
export function eventName(data: HaState | null, key = 'event'): string | null {
  const value = data?.attributes?.[key];
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/** The same time left, rounded up to a whole minute, for a countdown that
 *  hides its seconds: 27 seconds to go reads as 1 minute, never as 00:00. */
export function roundUpToMinute(r: Remaining): Remaining {
  if (r.done || r.seconds === 0) return r;
  let { days, hours, minutes } = r;
  minutes += 1;
  if (minutes === 60) { minutes = 0; hours += 1; }
  if (hours === 24) { hours = 0; days += 1; }
  return { done: false, days, hours, minutes, seconds: 0 };
}

/** When the event itself begins (the sensor's `event_start` attribute by
 *  default), or null when the sensor doesn't say. */
export function eventStart(data: HaState | null, key = 'event_start'): Date | null {
  const value = data?.attributes?.[key];
  return typeof value === 'string' ? parseTarget(value) : null;
}

/** How urgent the countdown is, which sets its colour and label. */
export type Stage = 'calm' | 'ready' | 'go' | 'left';

/** The stage for the time left before leaving. `readyMinutes` and
 *  `goMinutes` are the thresholds; at or after the leave time it's 'left'. */
export function stageOf(msLeft: number, readyMinutes: number, goMinutes: number): Stage {
  if (msLeft <= 0) return 'left';
  if (msLeft <= goMinutes * 60_000) return 'go';
  if (msLeft <= readyMinutes * 60_000) return 'ready';
  return 'calm';
}

/** How full the ring is: 1 until the last `windowMinutes`, then draining to
 *  0 at the leave time. */
export function ringFraction(msLeft: number, windowMinutes: number): number {
  if (msLeft <= 0) return 0;
  const windowMs = Math.max(1, windowMinutes) * 60_000;
  return Math.min(1, msLeft / windowMs);
}

/** Where the trip line's leave stop sits (percent along the line). With no
 *  start time there is no second leg, so leaving is the end of the line. */
export const TRIP_LEAVE_AT = 62;

/** How far along the trip line the car is, in percent: through the last
 *  `windowMinutes` it travels from 0 to the leave stop, then on to the event
 *  over the drive time. Without a drive time it stops at the end. */
export function tripPosition(msLeft: number, windowMinutes: number, driveMs: number | null): number {
  const leaveAt = driveMs && driveMs > 0 ? TRIP_LEAVE_AT : 100;
  if (msLeft > 0) return leaveAt * (1 - ringFraction(msLeft, windowMinutes));
  if (!driveMs || driveMs <= 0) return 100;
  return leaveAt + (100 - leaveAt) * Math.min(1, -msLeft / driveMs);
}
