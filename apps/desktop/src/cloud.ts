// His Ore Cloud account, for the Mac and the iPhone: four commands of the shell (apps/phone/src-tauri/src/lib.rs,
// and the Mac's src-tauri/src/cloud.rs), which hold the session: the iPhone in its Keychain, the Mac in a file only he
// can read (each auto-update re-signs the app, so a Keychain item would ask him every time). The web view never sees
// it, only whether there is one.
import { invoke, isTauri } from "@tauri-apps/api/core";

/** The journeys' and the mock's shell, in a browser: `window.__ORE_CLOUD = { signedIn: true }` starts signed in;
 *  `signIn: "cancel"` is Apple's sheet closed, `signIn: "why"` a failure in those words, `remove: "why"` the same
 *  for Delete account; `wait: 400` answers each of the three that much later, so the working state can be seen;
 *  `signIn: "browser"` waits, as the Mac's browser tab does, until Cancel. */
type StandIn = { signedIn?: boolean; signIn?: string; remove?: string; wait?: number; cancel?: () => void };
const standIn = (): StandIn => ((globalThis as { __ORE_CLOUD?: StandIn }).__ORE_CLOUD ??= {});
const answered = async <T>(answer: (s: StandIn) => T): Promise<T> => {
  const s = standIn();
  if (s.wait) await new Promise((ok) => setTimeout(ok, s.wait));
  return answer(s);
};
const failed = (why: string): never => {
  // As a command's Err reaches the page: the words alone.
  throw why;
};

export const cloud = {
  signedIn: (): Promise<boolean> => (isTauri() ? invoke<boolean>("cloud_signed_in").then(Boolean) : Promise.resolve(!!standIn().signedIn)),
  /** Apple's own sign-in (its sheet on the iPhone, its page in the browser on the Mac). True: signed in. False: he
   *  closed it, which says nothing. Rejects with a message in plain words. */
  signIn: (): Promise<boolean> =>
    isTauri()
      ? invoke<boolean>("cloud_sign_in").then(Boolean)
      : standIn().signIn === "browser"
        ? new Promise<boolean>((ok) => (standIn().cancel = () => ok(false)))
        : answered((s) => (s.signIn === "cancel" ? false : s.signIn ? failed(s.signIn) : (s.signedIn = true))),
  /** The Mac stops waiting for the browser: the pending signIn answers false. */
  cancel: (): Promise<void> => (isTauri() ? invoke("cloud_cancel").then(() => {}) : Promise.resolve(standIn().cancel?.())),
  /** This device forgets the session; the account stays. */
  signOut: (): Promise<void> => (isTauri() ? invoke("cloud_sign_out").then(() => {}) : answered((s) => void (s.signedIn = false))),
  /** Everything Ore Cloud keeps about him, gone, and this device signed out. Rejects with a message in plain words. */
  deleteAccount: (): Promise<void> => (isTauri() ? invoke<void>("cloud_delete_account") : answered((s) => (s.remove ? failed(s.remove) : void (s.signedIn = false)))),
};
