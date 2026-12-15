/**
 * How far the open seasons have come, and how long the rest will take on this device. Each day is worked out in full,
 * which takes one to a few seconds, so the time left is measured from the days just seen and never promised before.
 */
const THAW = 90;
const WINTER = 365;
/** Days looked back on, and the fewest that make an estimate. */
const KEPT = 12;
const ENOUGH = 4;
/** A longer gap than this is a pause, a hidden page or a slept computer, not a day's work. */
const LONGEST_MS = 30_000;

export const OPEN_DAYS = WINTER - THAW;

/** Days gone since the thaw, of `OPEN_DAYS`. */
export function daysGone(yearProgress: number): number {
  return Math.max(0, Math.min(OPEN_DAYS, Math.round(yearProgress * WINTER) - THAW));
}

export class DayPace {
  private day = -1;
  private at = 0;
  private took: number[] = [];

  /** A day was shown. `running` is false while the player holds the clock or answers something. */
  note(day: number, now: number, running: boolean): void {
    if (!running) {
      this.day = -1;
      return;
    }
    if (day === this.day) return;
    const ms = (now - this.at) / (day - this.day);
    if (this.day >= 0 && day > this.day && ms < LONGEST_MS) {
      this.took.push(ms);
      if (this.took.length > KEPT) this.took.shift();
    }
    this.day = day;
    this.at = now;
  }

  /** Whole minutes to the next winter, rounded up, or null until enough days have been seen. */
  minutesLeft(day: number): number | null {
    if (this.took.length < ENOUGH) return null;
    const mean = this.took.reduce((a, b) => a + b, 0) / this.took.length;
    return Math.max(1, Math.ceil(((OPEN_DAYS - day) * mean) / 60_000));
  }
}
