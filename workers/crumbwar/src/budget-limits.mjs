// The first GB-s over the shared monthly allowance costs $12.50.
// Reserve 100,000 GB-s for other Workers and planned club rooms. Keep 40,000 as margin.
// 400,000 − 100,000 − 40,000 = 260,000 GB-s. At 128 MB, each awake room-hour
// uses 3,600 × 0.128 = 460.8 GB-s. That leaves 564 whole room-hours.
// Cap admissions at 550 room-hours (253,440 GB-s). Allow 60 on a busy day
// even though the monthly limit averages about 18 per day.
export const MONTH_ROOM_HOURS = 550;
export const DAY_ROOM_HOURS = 60;
// Cloudflare resets the allowance on the subscription's renewal date, not on the 1st.
// Counting the last 31 UTC days holds for any billing month without knowing that date.
export const MONTH_DAYS = 31;
