/**
 * Dates from the screens are plain calendar days (YYYY-MM-DD) in the server's local time,
 * which is the college's time. A start date means the beginning of that day and an expiry
 * date means the end of it.
 */
const pad = (n: number) => String(n).padStart(2, '0');

export const startOfDay = (day: string): Date => new Date(`${day}T00:00:00`);
export const endOfDay = (day: string): Date => new Date(`${day}T23:59:59.999`);

export function dayString(date: Date | null): string | null {
  return date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` : null;
}
