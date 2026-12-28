/**
 * Сезон святкового декору: 1 грудня – 14 січня включно, щороку.
 * Вимкнути зовсім — HOLIDAY_ENABLED = false.
 */
const HOLIDAY_ENABLED = true;

export function isHolidaySeason(now: Date): boolean {
  if (!HOLIDAY_ENABLED) return false;
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 14);
}
