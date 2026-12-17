# Ore for iPhone

The iPhone app is the desktop app's UI (`apps/desktop/src`) built with `ORE_PHONE=1`: `src/phone/PhoneApp.tsx`
is the phone layout, and `src/phone/core.ts` runs the `ore` commands inside the app, since an iPhone has no
CLI to run (D30). This folder is only the Tauri shell around it. See D78 in `docs/DECISIONS.md`.

Joining Ore Sync in Settings › Ore Cloud keeps the library on this iPhone. Turning sync off keeps that
same library, including offline changes, across restarts. The app and Share extension read the choice in
the App Group. An older version could switch back to iCloud when sync was turned off. If an upgrade
finds a local library without a saved choice or a key, it asks which copy to open. Neither copy moves.

Share › Ore saves links and files locally, including while Ore is closed. The app collects them while
running or on the next open, imports what it can and lets Ore Sync deliver changes when connected.
A phone that still uses iCloud Drive (D222) can keep sharing directly to that folder. When iCloud
is unavailable, the App Group holds the share until the app can collect it.

See `docs/design/ore-sync.md` for syncing. AI (grading, exercise drafts) runs on the Mac (D78.3), or
on Ore Cloud for someone signed in to it (D355, `packages/cloud/README.md`).

## Build locally on a Mac

Use the [Simulator](../../docs/guides/nightly.md) for testing and a disposable library for development. A physical install happens only when Tyler asks for one (D433): `bun run phone:install --install` builds and puts the build on the paired iPhone. The [release workflow](../../docs/WORKFLOW.md#iphone-during-stabilization) says what it keeps and what it doesn't.

```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun run phone:install --build-only   # creates the local archive. The phone stays untouched.
bun run phone:install --status       # reads the build number from a paired phone
```

The bare installer refuses. The local build updates the generated Xcode project when its inputs change. Its build number is the checkout’s commit count, which different branches can share. A number alone cannot identify a rollback copy. Local packaging needs Xcode, CocoaPods and the paid Apple team for iCloud signing (`bundle.iOS.developmentTeam` in `tauri.conf.json`).

After a bundle ID change, move the old generated `src-tauri/gen/apple` project aside before regenerating it (D104). Each build copies the icons from `src-tauri/icons/ios/` into the Xcode project. `apps/desktop/scripts/app-icon.ts` draws those files.

## Moving the Mac's library into iCloud (once)

Open the phone app once first, so the folder exists; it appears on the Mac within a minute. Then, with Ore quit:

```bash
D=~/Library/Mobile\ Documents/iCloud~com~tylerpoelking~ore/Documents
cp -R ~/Ore ~/Ore-before-icloud                    # a copy to fall back on
mkdir -p "$D/.index" "$D/.ore" "$D/.git"
for d in .index .ore .git; do xattr -w 'com.apple.fileprovider.ignore#P' 1 "$D/$d"; done   # iCloud skips them: per device
rsync -a ~/Ore/ "$D/" && mv ~/Ore ~/Ore-moved && ln -s "$D" ~/Ore
```

On 2026-11-11 iCloud uploaded the copied folders at about one file a minute until each was renamed and renamed
back (`mv cards cards-x && mv cards-x cards`), then took about 40 minutes for 340 files. Until it finishes the phone
opens empty.

In a browser at iPhone size: `cd apps/desktop && ORE_PHONE=1 ORE_PHONE_LIBRARY=/tmp/ore-mock bunx vite`.
