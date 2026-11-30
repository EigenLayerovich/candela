import Foundation
import WebKit

/// Serves the bundled web app at baizak://localhost/…, and relays market-data requests
/// (baizak://localhost/api/proxy?url=…) for exchanges that don't let web pages load their data,
/// like the desktop app's built-in server does.
final class LocalScheme: NSObject, WKURLSchemeHandler {
    static let name = "baizak"
    static let start = URL(string: "baizak://localhost/index.html")!

    private let root = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true).standardizedFileURL
    private var running = Set<ObjectIdentifier>() // tasks WebKit hasn't cancelled (main thread only)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        running.insert(ObjectIdentifier(task))
        guard let url = task.request.url else { respond(task, 400, "text/plain", Data()); return }
        if url.path == "/api/proxy" { proxy(task, url); return }
        let path = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            respond(task, 404, "text/plain", Data("Not found".utf8))
            return
        }
        respond(task, 200, Self.mime(file.pathExtension), data)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        running.remove(ObjectIdentifier(task))
    }

    private func respond(_ task: WKURLSchemeTask, _ status: Int, _ type: String, _ data: Data) {
        guard running.remove(ObjectIdentifier(task)) != nil, let url = task.request.url else { return }
        let headers = ["Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-store"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    private func proxy(_ task: WKURLSchemeTask, _ url: URL) {
        let raw = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "url" }?.value
        guard let raw, let target = URL(string: raw), target.scheme == "https", target.user == nil, target.port == nil else {
            respond(task, 400, "application/json", Data(#"{"error":"Not a market-data address"}"#.utf8))
            return
        }
        var request = URLRequest(url: target, timeoutInterval: 15)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        URLSession.shared.dataTask(with: request) { data, response, _ in
            DispatchQueue.main.async {
                guard let data, let http = response as? HTTPURLResponse else {
                    self.respond(task, 502, "application/json", Data(#"{"error":"The exchange did not answer"}"#.utf8))
                    return
                }
                self.respond(task, http.statusCode, "application/json", data)
            }
        }.resume()
    }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "png": return "image/png"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }
}
