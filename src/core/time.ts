export type TimeBucket = "today" | "yesterday" | "week" | "month" | "older"

export const BUCKET_ORDER: readonly TimeBucket[] = ["today", "yesterday", "week", "month", "older"]

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function daysBefore(timestamp: number, days: number): number {
  const date = new Date(timestamp)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days).getTime()
}

export function bucketOf(timestamp: number, now: number): TimeBucket {
  const today = startOfDay(now)
  if (timestamp >= today) return "today"
  if (timestamp >= daysBefore(today, 1)) return "yesterday"
  if (timestamp >= daysBefore(today, 7)) return "week"
  if (timestamp >= daysBefore(today, 30)) return "month"
  return "older"
}
