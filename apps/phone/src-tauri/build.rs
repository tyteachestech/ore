fn main() {
    // The app's Swift (apps/phone/ios: Pick.swift, Hear.swift, Undo.swift, Appearance.swift, SignIn.swift, Push.swift) defines ore_pick_sources, ore_transcribe,
    // ore_can_transcribe, ore_undo_state, ore_system_dark, ore_light_bars, ore_bold_text, ore_apple_sign_in, ore_keychain_get/set
    // and ore_push_install/start/token; they exist
    // only once Xcode links the app, so the iOS dynamic library (built alongside the static one) leaves them open.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_pick_sources");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_transcribe");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_can_transcribe");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_undo_state");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_system_dark");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_light_bars");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_bold_text");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_apple_sign_in");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_keychain_get");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_keychain_set");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_push_install");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_push_start");
        println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_ore_push_token");
    }
    tauri_build::build()
}
