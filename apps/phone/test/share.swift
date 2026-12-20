// F1657
// Share always waits in the App Group inbox, even before Ore's first launch (D435).
import Foundation

@main
struct ShareTest {
  static func main() throws {
    let fm = FileManager.default
    let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try fm.createDirectory(at: root, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: root) }
    let group = root.appendingPathComponent("group", isDirectory: true)
    let local = group.appendingPathComponent("inbox", isDirectory: true)
    try fm.createDirectory(at: group, withIntermediateDirectories: false)
    func check(_ ok: Bool, _ reason: String) {
      if !ok { print(reason); exit(1) }
    }
    // An iPhone that used iCloud before D435 still has "icloud" in its marker until Ore opens: its share waits too.
    for mode in [nil, "local", "joining", "icloud", "unreadable"] {
      if let mode { try Data(mode.utf8).write(to: group.appendingPathComponent("library-mode"), options: .atomic) }
      check(shareInboxes(group: group) == [local], "A share went somewhere other than the App Group's inbox")
    }
    check(shareInboxes(group: nil).isEmpty, "No App Group must not give an inbox")
    // F1660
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
    // F1668
    // Editing a share after the app collected it cannot requeue the link.
    let file = local.appendingPathComponent("one.link.json")
    let item = ["url": "https://example.invalid"]
    check(writeShare(item, to: file), "Did not save a new share")
    check(!writeShare(item, to: file), "Overwrote an existing share")
    check(writeShare(["url": item["url"]!, "skills": ["writing"]], to: file, editing: true), "Did not update a pending share")
    try fm.removeItem(at: file)
    check(!writeShare(item, to: file, editing: true) && !fm.fileExists(atPath: file.path), "A late edit recreated the link")
    // F1669
    // No false success for a share too large for the app to collect.
    check(!writeShare(["url": String(repeating: "a", count: 65536)], to: file), "Saved an entry the app cannot collect")
    print("Share kept every capture in the App Group inbox.")
  }
}
