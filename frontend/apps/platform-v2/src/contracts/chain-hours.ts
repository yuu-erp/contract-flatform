/** Contract hour buckets are UTC. Index 0 on the page is 00:00 Asia/Ho_Chi_Minh. */
export function toVietnamHours(utc: number[]) {
  const out = Array.from({ length: 24 }, () => 0)
  for (let hour = 0; hour < utc.length && hour < 24; hour += 1) {
    out[(hour + 7) % 24] += utc[hour] ?? 0
  }
  return out
}

/** A view is usable only when at least one counter is above zero. */
export function chainReady(values: number[] | null | undefined) {
  return !!values && values.some((value) => value > 0)
}
