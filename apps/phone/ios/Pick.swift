// The web view offers the same list of places for any file input that accepts pictures.
// Add already asked which place. Present just that picker and give Ore only what he chose.
import PhotosUI
import UIKit
import UniformTypeIdentifiers

private final class SourcePicker: NSObject, UIDocumentPickerDelegate, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  let done = DispatchSemaphore(value: 0)
  var files: [URL] = []
  var images: [NSItemProvider] = []
  var refused = false
  private var answered = false

  func show(photos: Bool, types: [UTType]) {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let root = scenes.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController, root.presentedViewController == nil else {
      refused = true
      return finish()
    }
    let picker: UIViewController
    if photos {
      var config = PHPickerConfiguration()
      config.filter = .images
      config.selectionLimit = 0
      config.selection = .ordered
      let library = PHPickerViewController(configuration: config)
      library.delegate = self
      picker = library
    } else {
      let browser = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: false)
      browser.allowsMultipleSelection = true
      browser.delegate = self
      picker = browser
    }
    picker.presentationController?.delegate = self
    root.present(picker, animated: true)
  }

  private func finish() {
    if answered { return }
    answered = true
    done.signal()
  }

  func presentationControllerDidDismiss(_ controller: UIPresentationController) { finish() }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish() }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    files = urls
    finish()
  }
  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    images = results.map(\.itemProvider)
    finish()
  }
}

/// Photos revokes its temporary URL when the callback returns. Keep each image on disk, never the
/// whole selection in memory. Files and Photos can both supply two different items with the same name.
private func stage(_ file: URL, at target: URL) throws -> String {
  let info = try file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
  guard info.isRegularFile == true, info.isSymbolicLink != true else { throw CocoaError(.fileReadUnsupportedScheme) }
  try FileManager.default.copyItem(at: file, to: target)
  return file.lastPathComponent.replacingOccurrences(of: #"[/\\:]"#, with: "-", options: .regularExpression)
}

/// Read through the provider for the duration of the copy only. Asking the picker to copy too
/// leaves a second copy of every recording in the app's temporary Inbox after the import.
private func document(_ file: URL, at target: URL) throws -> String {
  let scoped = file.startAccessingSecurityScopedResource()
  defer { if scoped { file.stopAccessingSecurityScopedResource() } }
  var problem: NSError?
  var copied: Result<String, Error>?
  NSFileCoordinator().coordinate(readingItemAt: file, options: .withoutChanges, error: &problem) { url in
    copied = Result { try stage(url, at: target) }
  }
  guard let copied else { throw problem ?? CocoaError(.fileReadUnknown) }
  return try copied.get()
}

/// Called off the main thread by pick_sources. A JSON list of filenames, empty on Cancel, or a reason
/// to show on the still-open sheet. The shell owns the temporary directory and frees the returned string.
@_cdecl("ore_pick_sources")
public func orePickSources(_ photos: Bool, _ extensions: UnsafePointer<CChar>, _ into: UnsafePointer<CChar>, _ ok: UnsafeMutablePointer<Bool>) -> UnsafeMutablePointer<CChar>? {
  let types = String(cString: extensions).split(separator: ",").compactMap { UTType(filenameExtension: String($0)) }
  let target = URL(fileURLWithPath: String(cString: into), isDirectory: true)
  let choice = SourcePicker()
  DispatchQueue.main.async { choice.show(photos: photos, types: types) }
  choice.done.wait()
  ok.pointee = false
  if choice.refused { return strdup("Close the other sheet and try again.") }
  do {
    var names: [String] = []
    for (index, file) in choice.files.enumerated() {
      names.append(try document(file, at: target.appendingPathComponent(String(index))))
    }
    for (index, image) in choice.images.enumerated() {
      let ready = DispatchSemaphore(value: 0)
      var staged: Result<String, Error>?
      image.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
        staged = Result {
          guard let url else { throw error ?? CocoaError(.fileReadUnknown) }
          return try stage(url, at: target.appendingPathComponent(String(index)))
        }
        ready.signal()
      }
      ready.wait()
      guard let staged else { throw CocoaError(.fileReadUnknown) }
      names.append(try staged.get())
    }
    let json = try JSONEncoder().encode(names)
    ok.pointee = true
    return strdup(String(decoding: json, as: UTF8.self))
  } catch {
    return strdup("Couldn’t read the selection. Choose it again. \(error.localizedDescription)")
  }
}
