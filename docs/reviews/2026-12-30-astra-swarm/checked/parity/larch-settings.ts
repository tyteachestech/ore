// Exercise both settings read effects as in desktop/test/settings-saves.test.ts.
// No writes. The first read fails, then a reload of the mounted panel succeeds.
import { inOrder, errorText } from "../../apps/desktop/src/util";
const run = async (phone: boolean) => {
  const src = await Bun.file(new URL("../../apps/desktop/src/" + (phone ? "phone/" : "") + "Settings.tsx", import.meta.url)).text();
  const begin = src.indexOf("  useEffect(() => {", src.indexOf(phone ? "export function PhoneSettings(" : "const [slow, setSlow]"));
  const end = src.indexOf("  }, [", begin);
  const body = src.slice(begin + "  useEffect(() => {".length, end);
  if (begin < 0 || !body.includes('("settings")')) throw Error("Read adapter changed");
  const state = { minutes: 0, error: null as string | null, slow: false };
  let attempts = 0;
  const vars = {
    inOrder, errorText, SETTINGS: "settings", dataRef: { current: null },
    setReview: (r: any) => state.minutes = r.goal_minutes, setData: (d: any) => state.minutes = d.review.goal_minutes,
    setError: (e: string | null) => state.error = e,
    setSlow: (v: boolean) => state.slow = v,
    ore: async () => {
      if (!attempts++) throw Error("Read refused");
      return { review: { goal_minutes: 20 } };
    }
  };
  const effect = new Function(...Object.keys(vars), new Bun.Transpiler({ loader: "ts" }).transformSync(body));
  const reload = async () => {
    const dispose = effect(...Object.values(vars));
    await Bun.sleep(0);
    dispose?.();
  };
  await reload();
  if (!state.error || state.minutes) throw Error("First read failed control");
  const firstError = state.error;
  await reload();
  return { firstError, ...state, retry: src.includes("Try again"), loading: src.includes("Loading your settings") || src.includes("<Working") };
};
const mac = await run(false), phone = await run(true);
console.log({mac, phone});
if (mac.error || mac.minutes !== 20 || phone.minutes !== 20) throw Error("Recovery control failed");
if (phone.error) throw Error("Phone still displays the initial refusal beside successfully reloaded settings");
