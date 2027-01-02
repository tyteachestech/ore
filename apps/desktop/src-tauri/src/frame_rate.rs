use objc2::{class, msg_send, rc::Retained, runtime::AnyObject, sel};
use objc2_foundation::{ns_string, NSArray, NSString};

/// Draws at the screen's own rate. WebKit holds a page near 60 frames a second, on a 120 Hz screen too, and only a
/// private setting lifts it (Safari has it under Feature Flags). Everything is asked for first, so on a system without
/// it the window stays at 60. The iPhone app uses this file too, and needs CADisableMinimumFrameDurationOnPhone beside it.
pub fn full(w: &tauri::WebviewWindow) {
    let _ = w.with_webview(|v| unsafe {
        let web: &AnyObject = &*v.inner().cast();
        let config: Retained<AnyObject> = msg_send![web, configuration];
        let prefs: Retained<AnyObject> = msg_send![&*config, preferences];
        let listed: bool = msg_send![class!(WKPreferences), respondsToSelector: sel!(_features)];
        let settable: bool = msg_send![&*prefs, respondsToSelector: sel!(_setEnabled:forFeature:)];
        if !listed || !settable {
            return;
        }
        let features: Retained<NSArray<AnyObject>> = msg_send![class!(WKPreferences), _features];
        for f in features.iter() {
            let key: Retained<NSString> = msg_send![&*f, key];
            if &*key == ns_string!("PreferPageRenderingUpdatesNear60FPSEnabled") {
                let _: () = msg_send![&*prefs, _setEnabled: false, forFeature: &*f];
            }
        }
    });
}
