import type { Forget, Notify } from "../../src/util";

/** What a toast hands back, for a test that never takes it back. */
export const forget = (): Forget => Object.assign(() => {}, { undo() {}, hold() {} });
/** A `notify` that shows nothing. */
export const quiet: Notify = () => forget();
