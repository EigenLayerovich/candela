import UIKit
import WebKit
import UserNotifications

/// Shows the web app and gives it what a browser tab can't do well on a phone: copying chart images to
/// the clipboard, notifications for alerts, a share sheet for saved files (snapshots, layouts, CSV),
/// cloud folder sync (CloudSync.swift) and the page's own dialogs (prompt, confirm). The page sees this as
/// `window.candelaDesktop`, the
/// same bridge the Windows and Mac apps provide, with platform "ios".
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler,
    WKScriptMessageHandlerWithReply, WKDownloadDelegate, UNUserNotificationCenterDelegate {

    private var web: WKWebView!
    private let scheme = LocalScheme()
    private let cloud = CloudSync()
    private var downloads: [ObjectIdentifier: URL] = [:]
    private static let background = UIColor.black // the default (black) theme

    /// The app's version, from the bundled package.json (the same number as the desktop releases)
    private static let version: String = {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("web/package.json"),
              let data = try? Data(contentsOf: url),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let v = json["version"] as? String else { return "" }
        return v
    }()

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(scheme, forURLScheme: LocalScheme.name)
        config.websiteDataStore = .default() // charts, drawings and settings are kept between launches
        let content = config.userContentController
        content.add(self, name: "notify")
        content.addScriptMessageHandler(self, contentWorld: .page, name: "copyImage")
        content.addScriptMessageHandler(self, contentWorld: .page, name: "sync")
        let versionJS = (try? String(data: JSONEncoder().encode(Self.version), encoding: .utf8)) ?? "\"\""
        let deviceJS = (try? String(data: JSONEncoder().encode(CloudSync.device), encoding: .utf8)) ?? "\"iPhone\""
        let bridge = """
        window.candelaDesktop = {
          platform: 'ios',
          version: \(versionJS),
          notify: function (m) { window.webkit.messageHandlers.notify.postMessage(String(m)); },
          copyImage: function (u) { return window.webkit.messageHandlers.copyImage.postMessage(String(u)); },
          // cloud folder sync: the "Baizak Charts" folder you pick once in Files (iCloud Drive, OneDrive…)
          sync: (function () {
            var call = function (op, extra) { return window.webkit.messageHandlers.sync.postMessage(Object.assign({ op: op }, extra || {})); };
            return {
              device: \(deviceJS),
              pickOnly: true, // no list of cloud folders here: you choose one in Files
              folderIsBase: true, // the name it gives is the "Baizak Charts" folder itself
              suggest: function () { return Promise.resolve([]); },
              pick: function () { return call('pick'); },
              read: function () { return call('read'); },
              write: function (f, text, opts) { return call('write', { text: String(text), opts: opts || {} }); },
              history: function () { return call('history'); },
              readBackup: function (f, name) { return call('readBackup', { name: String(name) }); }
            };
          })()
        };
        document.addEventListener('DOMContentLoaded', function () {
          // the charts handle pinch and swipe themselves: the page itself must not zoom
          var m = document.querySelector('meta[name=viewport]');
          if (m) m.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
        });
        """
        content.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = Self.background
        web.scrollView.backgroundColor = Self.background
        web.scrollView.bounces = false
        web.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { web.isInspectable = true } // Safari → Develop, for debugging scripts
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        UNUserNotificationCenter.current().delegate = self
        web.load(URLRequest(url: LocalScheme.start))
    }

    // MARK: - messages from the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "notify", let text = message.body as? String { notify(text) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        if message.name == "sync" {
            cloud.handle(message.body as? [String: Any] ?? [:], from: self, reply: replyHandler)
            return
        }
        guard message.name == "copyImage", let url = message.body as? String, let image = Self.image(fromDataURL: url) else {
            replyHandler(false, nil)
            return
        }
        UIPasteboard.general.image = image // paste into Telegram, Messages, any chat
        replyHandler(true, nil)
    }

    private static func image(fromDataURL url: String) -> UIImage? {
        guard let comma = url.firstIndex(of: ","), url.hasPrefix("data:image/"),
              let data = Data(base64Encoded: String(url[url.index(after: comma)...])) else { return nil }
        return UIImage(data: data)
    }

    // MARK: - notifications (alerts that fire while the app is open)

    private func notify(_ text: String) {
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { return }
            let note = UNMutableNotificationContent()
            note.title = "Baizak Charts alert"
            note.body = text.replacingOccurrences(of: "🔔 ", with: "")
            note.sound = .default
            center.add(UNNotificationRequest(identifier: UUID().uuidString, content: note, trigger: nil))
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .list, .sound]) // show it even with the app open
    }

    // MARK: - links and downloads

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url, let s = url.scheme?.lowercased() else { decisionHandler(.allow); return }
        if [LocalScheme.name, "about", "blob", "data"].contains(s) { decisionHandler(.allow); return }
        // other sites ("Get a free key", release notes…) open in Safari
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    // a saved file (chart image, layout, CSV) goes to the share sheet: Save Image, Save to Files, a chat…
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent(suggestedFilename.isEmpty ? "Baizak Charts" : suggestedFilename)
        downloads[ObjectIdentifier(download)] = file
        completionHandler(file)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let items: [Any] = file.pathExtension.lowercased() == "png" ? [UIImage(contentsOfFile: file.path) ?? file] : [file]
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: 60, width: 1, height: 1)
        present(sheet, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: ObjectIdentifier(download))
    }

    // window.open: open in Safari
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }

    // iOS may stop the page's process to free memory while the app is in the background: start again
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: LocalScheme.start))
    }

    // MARK: - the page's dialogs (alert, confirm, prompt)

    private func showDialog(_ alert: UIAlertController, otherwise: () -> Void) {
        guard presentedViewController == nil, view.window != nil else { otherwise(); return }
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        showDialog(a) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        showDialog(a) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text ?? "") })
        showDialog(a) { completionHandler(nil) }
    }
}
