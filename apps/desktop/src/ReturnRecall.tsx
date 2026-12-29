import type { SessionEnd } from "./ore";

/** What survived the break, from the session's first answers alone. */
export function ReturnRecall({ session }: { session: Pick<SessionEnd, "return_recall"> }) {
  const r = session.return_recall;
  if (!r?.answered) return null;
  const label = r.answered >= 5 && r.recalled * 2 >= r.answered ? "Still there:" : "Remembered";
  return <p className="return-recall">{label} {r.recalled} of {r.answered}</p>;
}
