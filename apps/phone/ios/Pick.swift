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

/// Called off the main thread by pick_sources. A JSON list of copy results, empty on Cancel, or a reason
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
    let staged = try stageSources(files: choice.files, images: choice.images, into: target)
    ok.pointee = true
    return strdup(staged)
  } catch {
    return strdup("Couldn’t read the selection. Choose it again. \(error.localizedDescription)")
  }
}
