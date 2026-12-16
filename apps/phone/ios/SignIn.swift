// Sign in with Apple on the iPhone (Ore Cloud, #551) and the session it gives, kept in the Keychain. Called from
// the Rust shell (src-tauri/src/lib.rs `cloud_sign_in`): it asks Ore Cloud for a nonce, Apple gets its SHA-256
// here, and the shell sends Apple's identity token with the nonce to the server, which gives the session.
import AuthenticationServices
import CryptoKit
import Foundation
import Security
import UIKit

private final class AppleSignIn: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  var result: (Bool, String) = (false, "")
  let done = DispatchSemaphore(value: 0)
  /// Kept alive until Apple answers: the controller holds its delegate weakly.
  var controller: ASAuthorizationController?

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? scenes.first.map { UIWindow(windowScene: $0) } ?? UIWindow()
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    if let cred = authorization.credential as? ASAuthorizationAppleIDCredential, let data = cred.identityToken, let token = String(data: data, encoding: .utf8) {
      result = (true, token)
    } else {
      result = (false, "Apple didn’t send a sign-in. Try again.")
    }
    done.signal()
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    // Cancelled is said as nothing: he closed the sheet himself.
    let cancelled = (error as? ASAuthorizationError)?.code == .canceled
    result = (false, cancelled ? "" : "Apple’s sign-in didn’t work: \(error.localizedDescription)")
    done.signal()
  }
}

/// Shows Apple's sign-in sheet for Ore Cloud's `nonce` (Apple is given its SHA-256, the server checks it) and blocks until it is
/// answered: Apple's identity token (`ok` true), why not (`ok` false), or "" with `ok` false when he cancelled.
/// No email or name is asked: Ore Cloud keeps neither. Call it off the main thread; the string is malloc'd.
@_cdecl("ore_apple_sign_in")
public func oreAppleSignIn(_ nonce: UnsafePointer<CChar>, _ ok: UnsafeMutablePointer<Bool>) -> UnsafeMutablePointer<CChar>? {
  let hash = SHA256.hash(data: Data(String(cString: nonce).utf8)).map { String(format: "%02x", $0) }.joined()
  let asker = AppleSignIn()
  DispatchQueue.main.async {
    let request = ASAuthorizationAppleIDProvider().createRequest()
    request.requestedScopes = []
    request.nonce = hash
    let controller = ASAuthorizationController(authorizationRequests: [request])
    controller.delegate = asker
    controller.presentationContextProvider = asker
    asker.controller = controller
    controller.performRequests()
  }
  asker.done.wait()
  ok.pointee = asker.result.0
  return strdup(asker.result.1)
}

private let SERVICE = "com.tylerpoelking.ore.cloud"

private func query(_ account: String) -> [String: Any] {
  [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: SERVICE, kSecAttrAccount as String: account]
}

/// The value kept under `account`, or null. The string is malloc'd.
@_cdecl("ore_keychain_get")
public func oreKeychainGet(_ account: UnsafePointer<CChar>) -> UnsafeMutablePointer<CChar>? {
  var q = query(String(cString: account))
  q[kSecReturnData as String] = true
  q[kSecMatchLimit as String] = kSecMatchLimitOne
  var out: CFTypeRef?
  guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data, let text = String(data: data, encoding: .utf8) else { return nil }
  return strdup(text)
}

/// Keeps `value` under `account`, on this iPhone only (never in a backup or iCloud Keychain), readable once it
/// has been unlocked after a restart. An empty value deletes it. Whether it was kept.
@_cdecl("ore_keychain_set")
public func oreKeychainSet(_ account: UnsafePointer<CChar>, _ value: UnsafePointer<CChar>) -> Bool {
  let q = query(String(cString: account))
  let removed = SecItemDelete(q as CFDictionary)
  let text = String(cString: value)
  if text.isEmpty { return removed == errSecSuccess || removed == errSecItemNotFound }
  var add = q
  add[kSecValueData as String] = Data(text.utf8)
  add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
  return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
}
