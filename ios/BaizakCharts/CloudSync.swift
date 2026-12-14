import Foundation
import UIKit
import UniformTypeIdentifiers

/// Cloud folder sync on iPhone and iPad: the same "Baizak Charts" folder the Windows and Mac apps keep in
/// iCloud Drive (or OneDrive, Dropbox…, when their app shows its files in the Files app). You pick it once in
/// Files; the app keeps a bookmark to it, so it can read and write there from then on. The files and rules are
/// the same as the desktop apps' (desktop/sync.js):
///   sync.json   the latest setup, with a revision id ("rev") so two devices can't overwrite each other unseen
///   Backups/    a copy per hour and device (the newest 40 are kept)
/// The page decides what to save and when; this only reads and writes inside that folder.
final class CloudSync: NSObject, UIDocumentPickerDelegate {
    static let dirName = "Baizak Charts"
    private static let bookmarkKey = "baizak.syncFolder"
    private static let keep = 40
    private let queue = DispatchQueue(label: "baizak.cloudsync")
    private var picking: ((Any?) -> Void)?

    static var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone" }

    private enum SyncError: Error { case noFolder }

    // MARK: - requests from the page

    func handle(_ body: [String: Any], from vc: UIViewController, reply: @escaping (Any?, String?) -> Void) {
        let op = body["op"] as? String ?? ""
        if op == "pick" { pick(from: vc) { reply($0 ?? NSNull(), nil) }; return }
        queue.async {
            var result: Any?
            do {
                result = try self.run(op, body)
            } catch SyncError.noFolder {
                result = ["missing": true]
            } catch {
                result = ["error": error.localizedDescription]
            }
            DispatchQueue.main.async { reply(result ?? NSNull(), nil) }
        }
    }

    private func run(_ op: String, _ body: [String: Any]) throws -> Any? {
        switch op {
        case "read":
            return try withFolder { base in try self.read(base) }
        case "write":
            let text = body["text"] as? String ?? ""
            let opts = body["opts"] as? [String: Any] ?? [:]
            return try withFolder { base in try self.write(base, text, opts) }
        case "history":
            return try withFolder { base in self.history(base) }
        case "readBackup":
            let name = body["name"] as? String ?? ""
            guard Self.validName(name) else { return ["error": "Bad backup name"] }
            return try withFolder { base -> Any? in
                let file = base.appendingPathComponent("Backups", isDirectory: true).appendingPathComponent(name)
                guard let data = try self.coordinatedRead(file) else { return ["error": "That backup isn't there any more"] }
                return String(decoding: data, as: UTF8.self)
            }
        default:
            return ["error": "Unknown request"]
        }
    }

    // MARK: - choosing the folder (in Files)

    private func pick(from vc: UIViewController, done: @escaping (Any?) -> Void) {
        finishPick(nil) // (an earlier picker that never answered)
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
        picker.delegate = self
        picker.allowsMultipleSelection = false
        picking = done
        vc.present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else { finishPick(nil); return }
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        do {
            let data = try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
            UserDefaults.standard.set(data, forKey: Self.bookmarkKey)
            finishPick(Self.label(for: url))
        } catch {
            finishPick(["error": "Couldn't keep access to that folder: \(error.localizedDescription)"])
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finishPick(nil) }

    private func finishPick(_ value: Any?) {
        let done = picking
        picking = nil
        done?(value)
    }

    /// "iCloud Drive/Baizak Charts", "OneDrive/Baizak Charts"…: what the page shows as the folder
    static func label(for url: URL) -> String {
        let path = url.standardizedFileURL.path
        var shown: String
        if let r = path.range(of: "com~apple~CloudDocs") {
            shown = "iCloud Drive" + String(path[r.upperBound...])
        } else {
            shown = url.pathComponents.suffix(2).joined(separator: "/")
        }
        if url.lastPathComponent != dirName { shown += "/" + dirName }
        return shown
    }

    // the folder you picked (its "Baizak Charts" folder, or itself when that's the one you picked)
    private func withFolder<T>(_ body: (URL) throws -> T) throws -> T {
        guard let data = UserDefaults.standard.data(forKey: Self.bookmarkKey) else { throw SyncError.noFolder }
        var stale = false
        let url = try URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        if stale, let fresh = try? url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil) {
            UserDefaults.standard.set(fresh, forKey: Self.bookmarkKey)
        }
        let base = url.lastPathComponent == Self.dirName ? url : url.appendingPathComponent(Self.dirName, isDirectory: true)
        return try body(base)
    }

    // MARK: - files

    // the latest setup: its text, nil when there is none yet, or ["icloud": true] while iCloud is fetching it
    private func read(_ base: URL) throws -> Any? {
        let file = base.appendingPathComponent("sync.json")
        let fm = FileManager.default
        if !fm.fileExists(atPath: file.path) {
            if fm.fileExists(atPath: base.appendingPathComponent(".sync.json.icloud").path) {
                try? fm.startDownloadingUbiquitousItem(at: file)
                return ["icloud": true]
            }
            // a cloud app's folder (OneDrive, Dropbox…): a coordinated read fetches the file if it exists
            guard let data = try? coordinatedRead(file) else { return nil }
            return String(decoding: data, as: UTF8.self)
        }
        guard let data = try coordinatedRead(file) else { return nil }
        return String(decoding: data, as: UTF8.self)
    }

    // Save the setup. opts.expect: the revision this device last saw (null: there must be none yet; "*" or
    // left out: overwrite). When another device saved in between, nothing is written and the answer carries
    // its text. opts.snap: also keep a copy in Backups. opts.keepOld: put the replaced file in Backups.
    private func write(_ base: URL, _ text: String, _ opts: [String: Any]) throws -> Any? {
        let hist = base.appendingPathComponent("Backups", isDirectory: true)
        try FileManager.default.createDirectory(at: hist, withIntermediateDirectories: true)
        let file = base.appendingPathComponent("sync.json")
        let cur: String? = (try? coordinatedRead(file)).map { String(decoding: $0, as: UTF8.self) }
        let expect: String? = opts.keys.contains("expect") ? opts["expect"] as? String : "*"
        if expect != "*", let cur, Self.rev(of: cur) != expect {
            return ["conflict": true, "text": cur]
        }
        if opts["keepOld"] as? Bool == true, let cur {
            try coordinatedWrite(Data(cur.utf8), to: hist.appendingPathComponent("\(Self.stamp())_replaced.json"))
        }
        try coordinatedWrite(Data(text.utf8), to: file)
        if let snap = opts["snap"] as? String, Self.validName(snap) {
            try coordinatedWrite(Data(text.utf8), to: hist.appendingPathComponent(snap))
            prune(hist)
        }
        return ["ok": true]
    }

    private func history(_ base: URL) -> [[String: Any]] {
        list(base.appendingPathComponent("Backups", isDirectory: true)).map { ["name": $0.name, "size": $0.size, "mtime": $0.mtime] }
    }

    private func list(_ hist: URL) -> [(name: String, size: Int, mtime: Double)] {
        let keys: [URLResourceKey] = [.fileSizeKey, .contentModificationDateKey]
        guard let items = try? FileManager.default.contentsOfDirectory(at: hist, includingPropertiesForKeys: keys, options: []) else { return [] }
        let found = items.filter { Self.validName($0.lastPathComponent) }.map { u -> (name: String, size: Int, mtime: Double) in
            let v = try? u.resourceValues(forKeys: Set(keys))
            return (name: u.lastPathComponent, size: v?.fileSize ?? 0, mtime: (v?.contentModificationDate ?? Date.distantPast).timeIntervalSince1970 * 1000)
        }
        return found.sorted { $0.mtime > $1.mtime }
    }

    private func prune(_ hist: URL) {
        for old in list(hist).dropFirst(Self.keep) {
            let url = hist.appendingPathComponent(old.name)
            var err: NSError?
            NSFileCoordinator().coordinate(writingItemAt: url, options: .forDeleting, error: &err) { u in
                try? FileManager.default.removeItem(at: u)
            }
        }
    }

    // reads and writes through a file coordinator, so iCloud and the cloud apps see whole files only
    private func coordinatedRead(_ file: URL) throws -> Data? {
        var data: Data?, inner: Error?, outer: NSError?
        NSFileCoordinator().coordinate(readingItemAt: file, options: [], error: &outer) { u in
            do { data = try Data(contentsOf: u) } catch { inner = error }
        }
        if let outer { throw outer }
        if let inner {
            if (inner as NSError).domain == NSCocoaErrorDomain && (inner as NSError).code == NSFileReadNoSuchFileError { return nil }
            throw inner
        }
        return data
    }

    private func coordinatedWrite(_ data: Data, to file: URL) throws {
        var inner: Error?, outer: NSError?
        NSFileCoordinator().coordinate(writingItemAt: file, options: .forReplacing, error: &outer) { u in
            do { try data.write(to: u, options: .atomic) } catch { inner = error }
        }
        if let outer { throw outer }
        if let inner { throw inner }
    }

    private static func rev(of text: String) -> String? {
        guard let obj = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return nil }
        return obj["rev"] as? String
    }

    private static func validName(_ name: String) -> Bool {
        name.range(of: #"^[\w.-]{1,120}\.json$"#, options: .regularExpression) != nil
    }

    private static func stamp() -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd_HHmm"
        return f.string(from: Date())
    }
}
