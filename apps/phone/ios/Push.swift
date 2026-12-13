// Ore Sync's silent push on the iPhone (docs/design/ore-sync.md, "Keeping in step"; the server's side is
// packages/cloud/src/push.ts). With Ore Sync on, the app asks iOS for a push token, which the page hands to Ore
// Cloud (phone/sync.ts `registerPush`). When the Mac writes, Ore Cloud asks Apple to wake this app in the
// background; it then runs the page's own sync (`window.__oreWoken`, phone/core.ts) and tells iOS when it ended.
// The app delegate is Tauri's, so its three push methods are added to it here at runtime, as Undo.swift adds to
// WKContentView. iOS gives a woken app about 30 seconds, and none at all to one he swiped away.
import ObjectiveC
import UIKit
import WebKit

private var token: String?
// Keep Tauri's delegate alive for the lifetime of the app. Clearing UIKit's delegate
// below can release its last owner, leaving accessibility with a dangling reference.
private var installedDelegate: UIApplicationDelegate?
/// Past this the wake is ended as failed: iOS ends the app's time at 30 s, and counts that against it.
private let LIMIT: TimeInterval = 25

/// Adds `block` as `sel` on `cls`, or puts it in place of the one there.
private func add(_ cls: AnyClass, _ sel: Selector, _ types: String, _ block: Any) {
  let imp = imp_implementationWithBlock(block)
  if !class_addMethod(cls, sel, imp, types), let m = class_getInstanceMethod(cls, sel) { method_setImplementation(m, imp) }
}

private func webView(in view: UIView) -> WKWebView? {
  if let w = view as? WKWebView { return w }
  for v in view.subviews { if let w = webView(in: v) { return w } }
  return nil
}

private func page() -> WKWebView? {
  UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).lazy.compactMap { webView(in: $0) }.first
}

/// Runs the page's sync, waiting for the page to be ready when the wake launched the app; `done` once, with
/// whether anything came, or nil when it couldn't run in time.
private func pull(_ done: @escaping (Bool?) -> Void) {
  var finished = false
  let finish = { (r: Bool?) in
    if finished { return }
    finished = true
    done(r)
  }
  DispatchQueue.main.asyncAfter(deadline: .now() + LIMIT) { finish(nil) }
  func attempt(_ left: Int) {
    guard !finished else { return }
    guard let web = page() else {
      if left > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { attempt(left - 1) } } else { finish(nil) }
      return
    }
    web.callAsyncJavaScript("if (typeof window.__oreWoken !== 'function') return null; return await window.__oreWoken();", arguments: [:], in: nil, in: .page) { result in
      switch result {
      case .success(let value as Bool): finish(value)
      case .success:
        // The page hasn't set itself up yet (a wake that launched the app): try again shortly.
        if left > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { attempt(left - 1) } } else { finish(nil) }
      case .failure: finish(nil)
      }
    }
  }
  attempt(40)
}

private func install() {
  guard installedDelegate == nil, let delegate = UIApplication.shared.delegate else { return }
  installedDelegate = delegate
  let cls: AnyClass = type(of: delegate)
  let registered: @convention(block) (AnyObject, UIApplication, NSData) -> Void = { _, _, data in
    token = (data as Data).map { String(format: "%02x", $0) }.joined()
  }
  add(cls, NSSelectorFromString("application:didRegisterForRemoteNotificationsWithDeviceToken:"), "v@:@@", registered)
  let failed: @convention(block) (AnyObject, UIApplication, NSError) -> Void = { _, _, error in
    NSLog("Ore: no push token: %@", error.localizedDescription)
  }
  add(cls, NSSelectorFromString("application:didFailToRegisterForRemoteNotificationsWithError:"), "v@:@@", failed)
  let woken: @convention(block) (AnyObject, UIApplication, NSDictionary, @escaping @convention(block) (UInt) -> Void) -> Void = { _, app, _, handler in
    var task = UIBackgroundTaskIdentifier.invalid
    task = app.beginBackgroundTask(withName: "Ore Sync") {
      app.endBackgroundTask(task)
      task = .invalid
    }
    pull { changed in
      handler((changed == nil ? UIBackgroundFetchResult.failed : changed! ? .newData : .noData).rawValue)
      if task != .invalid { app.endBackgroundTask(task) }
    }
  }
  add(cls, NSSelectorFromString("application:didReceiveRemoteNotification:fetchCompletionHandler:"), "v@:@@@?", woken)
  // UIKit notes which methods a delegate has when it is set: set again, it sees the three just added.
  let app = UIApplication.shared
  app.delegate = nil
  app.delegate = delegate
}

/// Adds the push methods to the app delegate as the app starts, so a wake that launched the app finds them.
@_cdecl("ore_push_install")
public func orePushInstall() {
  DispatchQueue.main.async { install() }
}

/// Asks iOS for this app's push token (no permission sheet: a silent push shows nothing). Called with each
/// `push_token` (lib.rs), which the page asks under Ore Sync; once installed, asking again only refreshes it.
@_cdecl("ore_push_start")
public func orePushStart() {
  DispatchQueue.main.async {
    if installedDelegate != nil && token != nil { return }
    install()
    UIApplication.shared.registerForRemoteNotifications()
  }
}

/// The push token in hex, once iOS has given it, or null. The string is malloc'd.
@_cdecl("ore_push_token")
public func orePushToken() -> UnsafeMutablePointer<CChar>? {
  var out: String?
  if Thread.isMainThread { out = token } else { DispatchQueue.main.sync { out = token } }
  return out.map { strdup($0) }
}
