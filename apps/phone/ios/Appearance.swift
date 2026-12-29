// Auto (D311) and the status bar. The app's look sets the window's own style, for the clock, the keyboard and iOS's
// sheets to match it, so the web view no longer sees which mode the iPhone is in: the screen's traits still say.
import UIKit

private func onMain<T>(_ f: () -> T) -> T { Thread.isMainThread ? f() : DispatchQueue.main.sync(execute: f) }

@_cdecl("ore_system_dark")
public func oreSystemDark() -> Bool {
  onMain {
    let screen = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }.first
    return (screen?.traitCollection.userInterfaceStyle ?? .dark) != .light
  }
}

@_cdecl("ore_light_bars")
public func oreLightBars(_ light: Bool) {
  DispatchQueue.main.async {
    for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
      for window in scene.windows { window.overrideUserInterfaceStyle = light ? .light : .dark }
    }
  }
}

/// Accessibility › Display & Text Size › Bold Text (F409): the web view's text doesn't follow it, so the app asks.
@_cdecl("ore_bold_text")
public func oreBoldText() -> Bool {
  onMain { UIAccessibility.isBoldTextEnabled }
}
