# Ore for iPhone

The iPhone app is the desktop app's UI (`apps/desktop/src`) built with `ORE_PHONE=1`: `src/phone/PhoneApp.tsx`
is the phone layout, and `src/phone/core.ts` runs the `ore` commands inside the app, since an iPhone has no
CLI to run (D30). This folder is only the Tauri shell around it. See D78 in `docs/DECISIONS.md`.

The library lives on this iPhone, in the app's own folder (D435: iCloud retired); Ore Sync in
Settings › Ore Cloud brings it across from the Mac. An iPhone that used iCloud Drive before opens its own
library from then on; nothing is moved or deleted from iCloud.

Share › Ore saves links and files in the App Group, including while Ore is closed. The app moves them into
the library while running or on the next open, imports what it can and lets Ore Sync deliver changes when connected.

See `docs/design/ore-sync.md` for syncing. AI (grading, exercise drafts) runs on the Mac (D78.3), or
on Ore Cloud for someone signed in to it (D355, `packages/cloud/README.md`).

## Build locally on a Mac

Use the [Simulator](../../docs/guides/nightly.md) for testing and a disposable library for development. A physical install happens only when Tyler asks for one (D433): `bun run phone:install --install` builds and puts the build on the paired iPhone. The [release workflow](../../docs/WORKFLOW.md#promote-roll-back-publish) says what it keeps and what it doesn't.

```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
bun run phone:install --build-only   # creates the local archive. The phone stays untouched.
bun run phone:install --status       # reads the build number from a paired phone
```

The bare installer refuses. The local build updates the generated Xcode project when its inputs change. Its build number is the checkout’s commit count, which different branches can share. A number alone cannot identify a rollback copy. Local packaging needs Xcode, CocoaPods and the paid Apple team for iCloud signing (`bundle.iOS.developmentTeam` in `tauri.conf.json`).

After a bundle ID change, `bun run phone:install` replaces the old generated `src-tauri/gen/apple` project by itself (D104); running `ios:init` by hand, delete it first. Each build copies the icons from `src-tauri/icons/ios/` into the Xcode project. `apps/desktop/scripts/app-icon.ts` draws those files.

In a browser at iPhone size: `cd apps/desktop && ORE_PHONE=1 ORE_PHONE_LIBRARY=/tmp/ore-mock bunx vite`.
