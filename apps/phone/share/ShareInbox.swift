import Darwin
import Foundation

func writeShare(_ item: [String: Any], to file: URL, editing: Bool = false) -> Bool {
  // handoff.rs limits the descriptor (including its newline) to 64 KiB, regardless of attachment size.
  guard let data = try? JSONSerialization.data(withJSONObject: item, options: [.prettyPrinted, .sortedKeys]),
        data.count < 64 * 1024 else { return false }
  // Publish a complete item once. A skill tap can only replace one that is still here.
  // If Ore already took it, an atomic swap fails without putting a second copy in the inbox.
  let tmp = file.deletingLastPathComponent().appendingPathComponent(".share-\(UUID().uuidString)")
  defer { try? FileManager.default.removeItem(at: tmp) }
  guard (try? (data + Data("\n".utf8)).write(to: tmp, options: .withoutOverwriting)) != nil else { return false }
  return renamex_np(tmp.path, file.path, UInt32(editing ? RENAME_SWAP : RENAME_EXCL)) == 0
}

/// Only an explicit choice from the app permits a direct iCloud save. Before its first launch,
/// or while changing folders, the app can still collect the share in the App Group.
func shareInboxes(group: URL?, cloud: () -> URL?) -> [URL] {
  guard let group else { return [] }
  let local = group.appendingPathComponent("inbox", isDirectory: true)
  guard (try? String(contentsOf: group.appendingPathComponent("library-mode"), encoding: .utf8)) == "icloud",
        let cloud = cloud() else { return [local] }
  return [cloud.appendingPathComponent("Documents/inbox", isDirectory: true), local]
}

/// The provider removes its file when the callback returns. Copy whole, without loading it into memory.
func stageShare(_ tmp: URL, id: String, into dirs: [URL]) -> (dir: URL, name: String)? {
  let fm = FileManager.default
  guard tmp.isFileURL, !id.isEmpty, id.allSatisfy({ $0.isLetter || $0.isNumber }),
        let info = try? tmp.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey]),
        info.isRegularFile == true, info.isSymbolicLink == false else { return nil }
  var name = tmp.lastPathComponent.replacingOccurrences(of: #"[/\\:]"#, with: "-", options: .regularExpression)
  while name.hasPrefix(".") { name.removeFirst() }
  if name.isEmpty { name = "file" }
  for dir in dirs {
    let into = dir.appendingPathComponent(id, isDirectory: true)
    // Only remove a partial copy in a folder this call created.
    guard (try? fm.createDirectory(at: dir, withIntermediateDirectories: true)) != nil,
          (try? fm.createDirectory(at: into, withIntermediateDirectories: false)) != nil else { continue }
    do {
      try fm.copyItem(at: tmp, to: into.appendingPathComponent(name))
      return (dir, name)
    } catch {
      try? fm.removeItem(at: into)
    }
  }
  return nil
}
