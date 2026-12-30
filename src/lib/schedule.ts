/**
 * When each device re-reads a whole collection. The shop's devices take different
 * days, so they never all download everything at once.
 */
export interface Slot {
  /** This device's place in the order the shop's devices were first seen. */
  index: number;
  count: number;
}

const DAY = 24 * 60 * 60 * 1000;
// Day 4 after 1 January 1970 was a Monday.
const MONDAY = 4;

/** Days between two full reads: five with exactly two devices, otherwise a week. */
export const periodOf = (count: number) => (count === 2 ? 5 : 7);

/** 0 is Monday. Seven devices take Monday to Sunday; fewer are spread across the period. */
export function offsetOf({ index, count }: Slot) {
  const period = periodOf(count);
  return count >= period ? index % period : Math.floor((index * period) / Math.max(1, count));
}

const localDay = (time: number) =>
  Math.floor((time - new Date(time).getTimezoneOffset() * 60_000) / DAY);

export function fullReadDue(fullAt: number, slot: Slot, now = Date.now()) {
  const period = periodOf(slot.count);
  // A device that was closed on its day catches up the next time it opens.
  const since = (((localDay(now) - MONDAY - offsetOf(slot)) % period) + period) % period;
  const missed = localDay(fullAt) < localDay(now) - since;
  // Never twice within two days, even when a new device changes the order.
  return (missed && now - fullAt >= 2 * DAY) || now - fullAt >= 2 * period * DAY;
}
