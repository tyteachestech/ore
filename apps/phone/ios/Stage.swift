import Foundation
import UniformTypeIdentifiers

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

private func photo(_ image: NSItemProvider, at target: URL) throws -> String {
  let ready = DispatchSemaphore(value: 0)
  var staged: Result<String, Error>?
  image.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
    staged = Result {
      guard let url else { throw error ?? CocoaError(.fileReadUnknown) }
      return try stage(url, at: target)
    }
    ready.signal()
  }
  ready.wait()
  guard let staged else { throw CocoaError(.fileReadUnknown) }
  return try staged.get()
}

/// The original selection order is also the index of each temporary copy. Keep a refusal
/// in its place so a missing file can never shift another file's bytes under its name.
func stageSources(files: [URL], images: [NSItemProvider], into target: URL) throws -> String {
  struct Entry: Encodable {
    let name: String
    let error: String?
  }
  var entries: [Entry] = []
  func take(_ name: String, copy: (URL) throws -> String) {
    let path = target.appendingPathComponent(String(entries.count))
    do {
      entries.append(Entry(name: try copy(path), error: nil))
    } catch {
      try? FileManager.default.removeItem(at: path)
      let cause = error as NSError
      let full = ([cause] + cause.underlyingErrors).contains { e in
        (e as? CocoaError)?.code == .fileWriteOutOfSpace || (e as? POSIXError)?.code == .ENOSPC
      }
      let message = full ? "Free some space on your iPhone and choose it again."
        : "Couldn’t read this file. Make sure it’s downloaded and choose it again."
      entries.append(Entry(name: name, error: message))
    }
  }
  for file in files {
    take(file.lastPathComponent) { try document(file, at: $0) }
  }
  for (index, image) in images.enumerated() {
    take(image.suggestedName ?? "Photo \(index + 1)") { try photo(image, at: $0) }
  }
  return String(decoding: try JSONEncoder().encode(entries), as: UTF8.self)
}
