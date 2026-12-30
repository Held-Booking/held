/** Request-time clock. Keep Date.now out of React render bodies. */
export function nowMs() {
  return Date.now();
}
