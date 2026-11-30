// Baizak Charts for iPhone and iPad: the same app as on Windows and Mac, in a native shell.
// The web app (index.html, css, js) is bundled into the app; WebViewController shows it and lets it
// use the phone (clipboard, notifications, sharing), and LocalScheme serves it.
import SwiftUI

@main
struct BaizakChartsApp: App {
    var body: some Scene {
        WindowGroup {
            WebContainer()
                .background(Color(red: 15 / 255, green: 18 / 255, blue: 24 / 255).ignoresSafeArea())
                .preferredColorScheme(.dark)
        }
    }
}

struct WebContainer: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebViewController { WebViewController() }
    func updateUIViewController(_ controller: WebViewController, context: Context) {}
}
