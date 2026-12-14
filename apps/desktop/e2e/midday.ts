/** The time zone in which it is twelve-something at this UTC hour. A run of journeys takes it (harness.ts), so no
 *  run lives through a midnight: its library is seeded once per file, and the seed's "today" went stale under
 *  every journey after it when a CI part began before 00:00 UTC and ended after (F619, F1030, F1287). */
export function middayZone(utcHour: number): string {
  const east = 12 - utcHour;
  return `Etc/GMT${east <= 0 ? "+" : "-"}${Math.abs(east)}`; // POSIX's sign: Etc/GMT-3 is three hours east
}
