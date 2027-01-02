/** The AI answered, and wrongly, twice (adapter.ts `runAgent`): the next thing asked may still do. Anything else (signed
 *  out, offline, a limit reached) stops them all. By itself, so the app reads it without the AI code. */
export const onlyThisOne = (e: unknown) => /returned invalid/.test(e instanceof Error ? e.message : String(e));
