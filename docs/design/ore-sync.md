# Ore Sync

Spec for Ore's own sync between the Mac and the iPhone, on Ore Cloud (D402). Written 2026-12-05 after Tyler asked to move sync off iCloud Drive. Plain overview, with the options it was weighed against: the Ore Cloud overview artifact, sections "Sync, plainly" and "Where it runs, ranked".

## Problem

Since D222 the library lives in Ore's iCloud Drive folder, and iCloud Drive moves its files. iCloud Drive is a general file mover, and Ore has met its quirks:
- A file the phone hasn't downloaded yet (iCloud evicts files and fetches them late; F652 was the worst).
- A "name 2" copy when both devices change one file, which Ore has to find and fold back.
- A file read while only half of it has arrived.
- No say in when it runs: the phone can't ask iCloud to sync now, nor learn that it finished.

Ore can't fix these from outside, because iCloud does the moving.

## Solution

A mover built for Ore. Each device keeps the whole library as files, as now, outside iCloud Drive. When a file changes, Ore encrypts it with a key only his devices hold and sends it to Ore Sync. Ore Sync records it in the library's change log, keeps the old version, and tells the other device. The other device pulls what changed, decrypts it and writes it through core. Ore Sync can't read a file, a name or a path.

It fixes all four quirks above: Ore holds every file it needs, sees both edits when two devices change one file and decides itself, writes a file only once all of it has arrived, and knows when it is in step. It also adds a version history to go back to.

It can't fix two things:
- The same note edited on both devices while both are offline still needs a choice (see Conflicts).
- The iPhone runs Ore Sync only while Ore is open, or for the few seconds iOS gives an app that a push wakes.

iCloud Drive stays a way to sync. Ore Sync is free up to 1 GB of library per person, and part of Pro past that (D405); the server refuses a change that would take a library past 1 GB, in words, and keeps all it already has.

## How it works

### What syncs
- Every file in the library except `.index/`, `.ore/` and `.git/`, which stay per device as they are under iCloud (D78.6).
- Per-device logs never clash, since each device writes its own (D78.4), so most writes never meet.
- Text files (doc.md, notes, `.yaml`, `.json`, logs) always download.
- An original or a picture over 5 MB (a PDF, an audiobook, a video) downloads when it is opened, with its progress shown, and stays. This is the one "not here yet" state, and Ore owns it: it says what is missing and fetches it, never reads a half file. Revisit with his library's real sizes: it is 22 MB today, so everything may simply download.

### The server (Cloudflare)
- **One Durable Object per library** keeps the change log in its own SQLite: one row per file (an opaque file id, version number, blob id, size, the device that wrote it, deleted or not, time), and a sequence number that grows by one with each accepted write. Because one object takes a library's writes one at a time, two devices can never both win the same version.
- **R2** keeps the encrypted bytes of every version, by blob id. Old versions are kept 30 days (Obsidian Sync Standard keeps one month), then deleted. Revisit if he wants a year (Obsidian's Plus).
- **The Worker** checks the session from Sign in with Apple (#551) and hands each request to that library's object.
- A device asks for the changes since the last sequence it saw, and gets only those, so opening the app costs one small request when nothing changed.

### A write
1. A device sends: the file id, the version it edited (its base), and the new encrypted bytes.
2. If the base is the current version, the object accepts it, adds a version and tells every connected device.
3. If not, another device wrote first. The object refuses and returns the current version, and the device merges (Conflicts) and sends again.

### Moving a file in Finder

If a move or edit fails to upload, keep the new file on the device that made the change. Keep the old file visible on other devices. Make room or resolve the blocked path, then sync again. The old path can disappear once its replacement is available. A deletion on its own still syncs. A new name plus different contents can also be an unrelated addition and deletion. In that case the deletion may have to wait.

- **Sending.** Check the folder, the original set of ten or more files and the proposed changes again before sending removals. Before counting new files as survivors, check for loss of the originals during the final upload. Confirm any changed paths again after the reply. Save the proposed versions and fingerprints locally so that a lost reply followed by Finder Undo cannot remove both names.
- **Publishing.** A service advertising `canReplace` can publish the removals and new sealed bytes in one transaction. Check the versions of every source and destination and the total space needed after replacing them. Stage the bytes and check again at commit. A stale version, failed upload or quota refusal leaves the set unpublished. Other edits to existing files can still sync. The server sees opaque IDs, versions and sizes. New paths and text stay inside the sealed bytes.
- **Receiving.** Try new files before removing old copies. Keep a blocked removal pending through a restart. On the phone, wait for the disk save before retiring independent old names. When a path overlaps the old file or its parent folder, the Mac opens the incoming bytes and moves the unchanged originals aside locally. On failure, it puts them back where the names are still free. If an editor writes to a displaced file and its name is taken, the Mac keeps the edited file in `.ore/conflicts`. The sync result gives its local path in `savedEdits`. On the next sync it checks interrupted moves against the device’s history before asking the server, even offline. A surviving original under a differently spelled parent counts toward the ten-file safeguard only if its identity on disk still matches. The iPhone can save two names differing only in case side by side on its [local filesystem](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/APFS_Guide/FAQ/FAQ.html). It keeps the old names until the new files are on disk. The service orders removals before the new names inside the single commit so older receivers can also apply changes of case.
- **Compatibility.** The service accepts existing clients. A new client with an older service uploads distinct destinations first and checks that they remain available. Both names may briefly appear. Until the source removal succeeds, the sender remembers an uploaded destination, even across a refusal and restart. Removing the apparent duplicate on another device during that move leaves the sender’s edit available. A later change on the other device or an intentional deletion after the move still applies. Ambiguous removals can wait for extra space. If paths overlap, use a distinct intermediate name and finish syncing before renaming it again. The same fallback applies outside the request limits of 128 file entries including removals and 100 MB of sealed data. The entry limit keeps the URL within the transport budget. The size limit matches a normal upload. Revisit if large moves regularly need more than one request.
- **Release order.** Update the service before the devices to enable the transaction. Older senders can still remove the original first until they update. Replaced versions remain subject to the normal history limits. A move has no effect on the rules for a missing library below.

### Encryption
- One random 256-bit library key, made on the first device that turns Ore Sync on.
- On the Mac, Settings › Ore Cloud › Recovery code › Show displays the active key. Keep it on paper or in a password manager. Type or paste it on the iPhone, which saves it in the device's Keychain. Losing both the code and every device holding a copy makes the synced library unreadable.
- Each file is encrypted with AES-256-GCM through WebCrypto (in WebKit on both devices and in Bun), with no new dependency.
- The file id is an HMAC of its path under the library key, so the server never sees names. A rename changes the file ID. The old and new paths are separate entries.

### Conflicts
Ore merges on the device, where the words can be read, from three versions: the base both devices started from (fetched from the server, which keeps old versions, so a device keeps only each file's version number and fingerprint), and the two edits.
- Edits to different lines of a text file merge on their own, line by line, as git merges. Lines both added at the same place (two notes appended at the end) both stay.
- For edits to the same lines, the device doing the merge keeps its own version. For source and skill notes it records the other version in Note history before uploading. A lost reply after upload still leaves that version available.
- A `.json` file Ore writes (a source's metadata) merges key by key, and the later write wins a key both changed. A `.yaml` file merges line by line, as text: its keys sit one to a line.
- Delete against edit: the edit wins, and the file comes back.
- No version in common, on a device that has never finished a sync with the history it holds (it lost its sync history, or is joining with its own copy of a file) or whose base is older than the server's 30 days: the server's copy stands whole, and the device's copy is set aside in `.ore/conflicts/<time of the sync>/` under the file's own path, which never syncs. Nothing says such a device's copy is the later one, and the server's is what every other device already agrees on; a phone whose history was cleared used to send its old files over newer ones everywhere [F2163]. Sync says how many files it set aside. Review and session logs still merge by their lines. Two devices in step that each made the same new file keep the rule above: the later sync's stands. The copy on an iPhone sits in the app's own folder (`bun run phone:pull` reads it) until a restore command lists it.

To reconcile a note, open Settings › Ore Cloud › Note history on the device that reported the conflict. Show the earlier version, copy the lines you want into the current note, then use Sync now. The same history is available through `ore sync history` and `ore sync history <blob>`. Do this promptly, while the server still keeps the version.

### Restore
The server keeps every replaced or deleted version for 30 days, so a sync that deleted or replaced the wrong thing is put right from the Mac:
- `ore sync restore` lists what a sync replaced or deleted, newest first: when, the file's path and the version's name. The path comes from this Mac's own sync history, since the server holds no names; a file this Mac never synced is not listed.
- `ore sync restore <version>` writes that version at its original path. It can replace an existing file without the preview used for local note history.
- `ore sync restore --deleted` takes the newest listed version of each path marked deleted. It skips paths where a local file exists.
- A restore is an ordinary edit: the next sync sends it to the other devices. It holds sync's lock, refuses a version the server no longer lists and one whose sealed path is another file's, and leaves a file that changed meanwhile.
- A copy a device set aside (Conflicts) is not on the server: it is in that device's `.ore/conflicts/`.

There is no screen for this yet (`GET /sync/versions` is the route a screen would read). The command needs an Ore Cloud that has the route: until it is deployed, the command says so.

### Keeping in step
- An open app holds a WebSocket to its library's object, so a change shows on the other device within a second. The object sleeps between messages (Cloudflare's WebSocket hibernation), so idle costs nothing.
- When the phone is closed, the object asks Apple to wake it with a silent push, and the phone pulls in the background. iOS limits how often it allows this, so a closed phone may catch up only when opened. This needs an Apple push key (a sign-up step for Tyler).
- The Mac syncs while Ore is running, including its menu bar presence (the quick quiz, D76). The Mac watches the library folder, so what the `ore` CLI and agents write directly is sent too (D6).

### The seam in Ore's code
- **Phone:** the in-memory library in `apps/desktop/src/phone/fs.ts` already loads every text file at launch and sends each write back to the iCloud folder (`mountDisk`). Ore Sync takes the place of the iCloud folder there, with the library in the app's own container. Everything above that layer is unchanged.
- **Mac:** a sync loop beside the app, using core's writes, so a pulled file goes through the same path as any other write (CLAUDE.md: only core writes the library).
- **Protocol:** the merge, the encryption, the client's change log and the retry rules live in `packages/core`, as plain TypeScript the tests run headless. The Durable Object is a thin shell over the same code.

### Choosing Ore Sync

An iCloud-only library stays where it is until you confirm a switch. Before switching, let both devices finish sending their changes. In Finder, select the Ore folder in iCloud Drive and choose Download Now. Wait for downloads and imports to finish. Leave room for a full copy, and pause editing on both devices during the switch.

1. On the Mac, open Settings › General › Ore Cloud. Sign in if needed. Choose **Turn on…** and **Copy, switch and turn on**. If Ore Sync is already on and this Mac still uses iCloud Drive, choose **Use local copy…** and **Copy and switch**. Your account and recovery code stay the same. A library already in a regular local folder needs only Turn on.
2. Keep the recovery code somewhere safe. Check Sync status on the Mac. When the first sync completes, open Settings › Ore Cloud › Ore Sync › Turn on on the iPhone, paste the code and choose Join. A phone already using this key stays joined.
3. After joining, Share › Ore saves a link or file on this iPhone. Open Ore to collect it, or let the running app collect it. Ore Sync delivers it when connected. An iCloud-only iPhone continues to use iCloud Drive, with a local fallback while offline.

For a command-line switch, quit the Mac app and other writers first. Check `ore sync status`, then run `ore sync local --confirm`. That command changes the folder only. If sync was off, `ore sync on` enables it and prints the code. When sync is on, `ore sync code` displays the code without changing anything. Treat its output as a secret. After signing in through Settings, `ore sync` runs one transfer. Use `ore sync status` to check which folder is active.

**Turn off** on each device stops syncing there. Both keep working from their active local files, including edits made offline. The Mac keeps the key for next time. The phone saves its changes and forgets the key, so use the Mac code again to rejoin. Neither device switches back to an older iCloud copy.

### What the Mac checks and how to recover

The switch accepts the D222 link from `~/Ore` to `~/Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents`. It leaves that original available in Finder. Each attempt creates a new private directory under `~/Ore Libraries/Mac-…`. Ore copies hidden files too, including `.ore`, `.git` and Feed data. It rebuilds the disposable SQLite index and leaves out its own active locks. Ore checks file names and SHA-256 hashes against both trees, runs `ore doctor` on the copy and refuses an incomplete or changing library. It records the verified directory beside the Mac's sync settings, then replaces the `~/Ore` link in one rename. The app, agents and CLI keep using `~/Ore`.

- **Before the switch**, a failed check or an interruption leaves the iCloud folder active. Finish any downloads or writes and retry the same command. If a file from the last sync is missing, restore it first. If you deleted it intentionally, sync that change before retrying. A busy transfer owns its folder and history until it finishes.
- **After the switch**, `ore sync status` says the library is on this Mac. Repeating the move returns the same verified directory and leaves newer local edits alone. If enabling sync failed, retry Turn on. If a transfer stopped, retry Sync now or `ore sync`. A missing or changed link pauses sync. Verify its target with `readlink ~/Ore` and compare it with the recorded local path in `~/Library/Application Support/com.tylerpoelking.ore/sync-local.json` before restoring the link.
- **A folder that lost its files** pauses sync on that device: when `skills.yaml` is gone, or ten or more synced files in folders are all gone at once, nothing is sent and sync says to put the folder back. A file missing from a listing is otherwise a delete, and an empty folder would delete the library everywhere. A folder that lost only some of its files is still sent as deletes [F2162].
- **For recovery**, quit Ore and keep both copies. A failed or interrupted attempt can leave an unused directory under `~/Ore Libraries`. Check the active link before removing anything. The iCloud original records the state at the switch and may lack newer edits. Copy any needed files aside for comparison, then restore just the missing material in the active library. Reopen Ore and check the restored work before resuming sync.

## Cost

Inside the $5 Workers plan, for him:
- **Requests:** 1 million a month included; a day of use is hundreds.
- **Storage:** SQLite storage of 5 GB and R2's free 10 GB are included; his library is 22 MB.
- **WebSockets:** billed per 20 messages while hibernated.

A second user adds cents. At 10,000 people, every free library full (1 GB each) is 10 TB of R2, about $150 a month; old versions are not counted against the 1 GB but do cost, so revisit the 30 days if they grow past the libraries themselves. Revisit the price of Pro if one library passes 10 GB.

## Order of work
Each slice is test-first (`/tdd`), and logins, keys and outside input also run `/security-and-hardening`.

1. Server online on Cloudflare (#550), then Sign in with Apple in Settings (#551).
2. Core protocol, headless: the change log client, the three-way merge, encryption, and a fast-check test of two devices editing, going offline and coming back in orders nobody wrote down (as `review-session.test.ts` does). Built: `packages/core/src/sync/` (`crypto.ts`, `merge.ts`, `client.ts`), tested in `packages/core/test/sync.test.ts` with three devices and lost requests.
3. The library's Durable Object and R2 behind the Worker, tested in Cloudflare's own runtime (workerd, through Miniflare; to confirm it runs under `bun test`, else a small Node step in CI). Built: `packages/cloud/src/library.ts`, a real-workerd test through `test/library-worker/`.
4. The Mac's sync loop and folder watch. Built: `ore sync` (`packages/core/src/sync/mac.ts`, `folder.ts`), which the app runs a few seconds after it opens, every minute, when its window gains or loses focus, and 2 s after the library folder goes quiet following a change to a synced file (`apps/desktop/src/sync.ts`). The watch is `ore sync watch` (`watch.ts`, Bun's recursive `fs.watch`, FSEvents on the Mac; no new dependency, since the Rust `notify` crate is CC0, which D120's list doesn't name): it only asks, and the app runs the sync, one at a time. It runs while the app does, so what an agent writes with Ore closed goes at its next open. The same process holds the live line (`live.ts`): a WebSocket to the library's object at `/sync/live`, which says the log's newest sequence when it opens and after each write (hibernated, its pings answered without waking the object), so a change from the iPhone asks the open Mac to sync within a second. The iPhone has no line yet: a WebKit WebSocket can't carry the session's header, and the phone syncs on open and a minute apart. The key, state and session are files only he can read beside the app's data, not the Keychain (D404's reason).
5. The phone's fs layer on Ore Sync, then the silent push. The push: the phone tells Ore Cloud its push token at each launch (`POST /sync/devices`, `phone/sync.ts`), sends its id with its writes, and is woken after another device's write (`packages/cloud/src/push.ts`: one wake at once, the last of a burst no sooner than 20 minutes after, Apple's two or three an hour; the APNs key's `.p8` is the secret `ORE_APNS_KEY`). `apps/phone/ios/Push.swift` adds the push methods to Tauri's app delegate and runs the page's sync in the wake's 30 seconds. A phone he swiped away isn't woken (iOS). Built first without the push: under Ore Sync the iPhone's library is a folder in the app's own space (not iCloud Drive), synced when the app opens, on pull to refresh and when it leaves (`apps/desktop/src/phone/sync.ts`); its state lives in the page's storage, since the phone's `.ore/` isn't kept. The key is the Mac's recovery code, pasted once, kept in the Keychain on this device only.
6. Settings › Ore Cloud on both devices includes on, off, the recovery code and Note history. The Mac offers a verified local copy for an iCloud library, including one already using Ore Sync. Turning off leaves the active files in place on both devices.
7. Security audit of the whole (#556), before anyone but Tyler turns it on.

Proposed, his to change: this comes right after sign-in, ahead of the phone sending imports to the server (#552). His pain today is sync, and the Mac still does phone imports.

## Testing
- **Core:** two and three simulated devices with a stand-in server. Offline edits, the same line on both, a delete against an edit, a rename, a write cut off midway, a key reset from the recovery code. The fast-check orders run as the review session's do.
- **Server:** the Durable Object refuses a stale base, hands out sequences in order under concurrent writes, never sees a plain name, and refuses a request with no session or another person's library.
- **End to end:** a journey with two phone-sized pages on one stand-in server, an edit on each, and both agreeing after.
- **Mac only:** the folder watch and the move out of iCloud, checked on his Mac with a scratch library (never `~/Ore`).

## Out of scope
- Sharing a library with another person.
- Windows, Android or a web client (the design allows them later).
- Two people typing in one note at once (CRDTs such as Automerge or Yjs). Revisit only if sharing comes.
- Selective sync of parts of a library.

## Licences
workerd is Apache-2.0 and Miniflare is MIT, both fine under D120. The phone bundles only permissive code: WebCrypto is built in.
