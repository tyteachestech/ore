// The real Files and Photos staging path with an unavailable provider in the middle.
// Runs in the iPhone CI job on macOS. No personal library, device or network required.
import Foundation
import UniformTypeIdentifiers

@main
struct TestPickedSources {
  struct Entry: Decodable {
    let name: String
    let error: String?
  }

  static func main() {
    do { try check() } catch { print("Selection failed as a whole: \(error)"); exit(1) }
  }

  static func check() throws {
    let fm = FileManager.default
    let tmp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try fm.createDirectory(at: tmp, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: tmp) }
    let urls = ["first.md", "missing.md", "last.md"].map { tmp.appendingPathComponent($0) }
    for i in [0, 2] { try Data("Example \(i)".utf8).write(to: urls[i]) }
    // A downloaded photo can fail while being copied to the phone. Re-downloading won't free space.
    let full = NSItemProvider()
    full.suggestedName = "local.jpg"
    full.registerFileRepresentation(forTypeIdentifier: UTType.image.identifier, fileOptions: [], visibility: .all) { done in
      done(nil, false, CocoaError(.fileWriteOutOfSpace))
      return nil
    }
    let refusal = try stageSources(files: [], images: [full], into: tmp)
    let local = try JSONDecoder().decode([Entry].self, from: Data(refusal.utf8))
    guard local.first?.error?.contains("space") == true else {
      print("No storage advice for a full phone: \(refusal)")
      exit(1)
    }
    for photos in [false, true] {
      let dir = tmp.appendingPathComponent(photos ? "photos" : "files", isDirectory: true)
      try fm.createDirectory(at: dir, withIntermediateDirectories: false)
      let images: [NSItemProvider] = photos ? urls.map { url in
        let provider = NSItemProvider()
        provider.suggestedName = url.lastPathComponent
        provider.registerFileRepresentation(forTypeIdentifier: UTType.image.identifier, fileOptions: [], visibility: .all) { done in
          if url == urls[1] { done(nil, false, CocoaError(.fileReadUnknown)) }
          else { done(url, false, nil) }
          return nil
        }
        return provider
      } : []
      let result = try stageSources(files: photos ? [] : urls, images: images, into: dir)
      let entries = try JSONDecoder().decode([Entry].self, from: Data(result.utf8))
      precondition(entries.count == 3)
      precondition(entries[1].error != nil && entries[1].name == "missing.md")
      precondition(!fm.fileExists(atPath: dir.appendingPathComponent("1").path))
      for i in [0, 2] {
        let bytes = try Data(contentsOf: dir.appendingPathComponent(String(i)))
        precondition(entries[i].error == nil && bytes == Data("Example \(i)".utf8))
      }
      print("Passed: \(dir.lastPathComponent) kept the first and last selections and named the failure")
    }
  }
}
