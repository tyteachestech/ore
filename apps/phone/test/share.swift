// F-new-phone-share-location
// Share chooses its destination without opening iCloud for a local library, even before Ore's first launch.
import Foundation

@main
struct ShareTest {
  static func main() throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let group = root.appendingPathComponent("group", isDirectory: true)
    let cloud = root.appendingPathComponent("cloud", isDirectory: true)
    let local = group.appendingPathComponent("inbox", isDirectory: true)
    let old = cloud.appendingPathComponent("Documents/inbox", isDirectory: true)
    try fm.createDirectory(at: group, withIntermediateDirectories: false)
    var requests = 0
    func lookup() -> URL? { requests += 1; return cloud }
    func check(_ ok: Bool, _ reason: String) {
      if !ok { print(reason); exit(1) }
    }
    for mode in [nil, "local", "joining", "unreadable"] {
      if let mode { try Data(mode.utf8).write(to: group.appendingPathComponent("library-mode"), options: .atomic) }
      check(shareInboxes(group: group, cloud: lookup) == [local], "A local share went to iCloud")
      check(requests == 0, "The local share contacted iCloud")
    }
    check(shareInboxes(group: nil, cloud: lookup).isEmpty && requests == 0, "No App Group must not imply iCloud")
    try Data("icloud".utf8).write(to: group.appendingPathComponent("library-mode"), options: .atomic)
    check(shareInboxes(group: group, cloud: lookup) == [old, local], "iCloud-only shares should still go straight to iCloud")
    check(shareInboxes(group: group, cloud: { nil }) == [local], "Offline fallback missing")
    // F-new-phone-share-provider
    // A provider cannot substitute a symlink or replace a pending file.
    let original = root.appendingPathComponent("Example.pdf")
    let link = root.appendingPathComponent("Indirect.pdf")
    let bytes = Data([0x25, 0x50, 0x44, 0x46, 0xff, 0x00])
    try bytes.write(to: original)
    try fm.createSymbolicLink(at: link, withDestinationURL: original)
    check(stageShare(link, id: "one", into: [local]) == nil, "The extension accepted a symbolic link")
    check(stageShare(original, id: "one", into: [local]) != nil, "A regular file was rejected")
    check(stageShare(original, id: "one", into: [local]) == nil, "A repeated share replaced a pending file")
    let kept = try Data(contentsOf: local.appendingPathComponent("one/Example.pdf"))
    check(kept == bytes, "A repeated share lost the file")
    // F-new-phone-share-edit
    // Editing a share after the app collected it cannot requeue the link.
    let file = local.appendingPathComponent("one.link.json")
    let item = ["url": "https://example.invalid"]
    check(writeShare(item, to: file), "Did not save a new share")
    check(!writeShare(item, to: file), "Overwrote an existing share")
    check(writeShare(["url": item["url"]!, "skills": ["writing"]], to: file, editing: true), "Did not update a pending share")
    try fm.removeItem(at: file)
    check(!writeShare(item, to: file, editing: true) && !fm.fileExists(atPath: file.path), "A late edit recreated the link")
    // F-new-phone-share-size
    // No false success for a share too large for the app to collect.
    check(!writeShare(["url": String(repeating: "a", count: 65536)], to: file), "Saved an entry the app cannot collect")
    print("Share kept local captures local and preserved iCloud-only delivery.")
  }
}
