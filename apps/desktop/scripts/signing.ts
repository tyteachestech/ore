import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { Run } from "./master-checks";

/** What signs the everyday Mac app: this Mac's own Apple Development certificate, so macOS takes each update for the
 *  same app and keeps its permissions (a build signed without one is a new app each time). Throws when it can't sign,
 *  before a long build: `find-identity -v` leaves out an expired certificate, and a trial finds a locked keychain,
 *  whose question a background build would wait on for good. */
export function signer(run: Run) {
  // Named by its hash: his name is in the certificate's, and this repo is public.
  const identity = run(["security", "find-identity", "-v", "-p", "codesigning"]).match(/\b([A-F0-9]{40}) "Apple Development: /)?.[1];
  if (!identity) throw new Error("This Mac has no valid Apple Development certificate, or it has expired. Add one in Xcode › Settings › Accounts › Manage Certificates.");
  // A build runs with a home folder of its own, where macOS wouldn't look for his keychain.
  const keychain = join(homedir(), "Library/Keychains/login.keychain-db");
  const dir = mkdtempSync(join(tmpdir(), "ore-sign-"));
  try {
    const trial = join(dir, "trial");
    copyFileSync("/usr/bin/true", trial);
    run(["codesign", "--force", "--sign", identity, "--timestamp", "--keychain", keychain, trial], { timeout: 30_000 });
  } catch (e) {
    // The same words each time: the updater warns once for each reason.
    throw new Error(`The Apple Development certificate couldn't sign: the keychain may be locked or asking for permission, or Apple's time stamp out of reach. ${(e as Error).message.replaceAll(dir, "")}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return { APPLE_SIGNING_IDENTITY: identity, ORE_SIGNING_KEYCHAIN: keychain };
}
