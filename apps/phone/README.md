# Ore for iPhone

The iPhone app is the desktop app's UI (`apps/desktop/src`) built with `ORE_PHONE=1`: `src/phone/PhoneApp.tsx`
is the phone layout, and `src/phone/core.ts` runs the `ore` commands inside the app, since an iPhone has no
CLI to run (D30). This folder is only the Tauri shell around it. See D78 in `docs/DECISIONS.md`.

The library is Ore's iCloud Drive folder (D222), which is the Mac's library too: `~/Ore` on the Mac links to
`~/Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents`. The phone reads its text files at launch,
writes back as it goes, and reads the Mac's changes in when it comes back to the screen. With Ore Sync on
(Settings › Ore Cloud, `docs/design/ore-sync.md`) the phone keeps the library in the app's own folder instead and
Ore Sync moves the files. AI (grading, exercise drafts) runs on the Mac (D78.3), or on Ore Cloud for someone
signed in to it (D355, `packages/cloud/README.md`).

## Build locally on a Mac

Physical installs are paused during stabilization. Use the [Simulator](../../docs/guides/nightly.md) for testing and a disposable library for development. The [release workflow](../../docs/WORKFLOW.md#iphone-during-stabilization) explains what recovery needs before device installs can resume.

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
