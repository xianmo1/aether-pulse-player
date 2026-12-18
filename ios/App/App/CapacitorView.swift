import SwiftUI
import UIKit
import WebKit
import Capacitor

private final class AetherScriptMessageProxy: NSObject, WKScriptMessageHandler {
    private let handler: (WKScriptMessage) -> Void

    init(_ handler: @escaping (WKScriptMessage) -> Void) {
        self.handler = handler
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        handler(message)
    }
}

/// Custom Capacitor Bridge ViewController for iPhone / iPad:
/// - Pure dark cosmic background (zero white launch/overscroll flash)
/// - Crisp white status bar & auto-hidden status/Home indicator in Landscape Immersive Mode
/// - Exposes window.AetherIOS JS bridge (native landscape rotation, Lock-Screen NowPlaying, Haptics, App Version)
public final class AetherBridgeViewController: CAPBridgeViewController {
    private var bridgeRegistered = false
    private var scriptProxy: AetherScriptMessageProxy?

    public override var preferredStatusBarStyle: UIStatusBarStyle {
        .lightContent
    }

    public override var prefersStatusBarHidden: Bool {
        AetherIOSController.shared.landscapeImmersive
    }

    public override var prefersHomeIndicatorAutoHidden: Bool {
        AetherIOSController.shared.landscapeImmersive
    }

    public override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        AetherIOSController.shared.landscapeImmersive ? .landscape : .allButUpsideDown
    }

    public override func viewDidLoad() {
        super.viewDidLoad()
        AetherIOSController.shared.bridgeViewController = self
        view.backgroundColor = UIColor(red: 0.024, green: 0.035, blue: 0.078, alpha: 1.0)
        configureWebView()
    }

    public override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        AetherIOSController.shared.bridgeViewController = self
        configureWebView()
    }

    private func configureWebView() {
        guard let wv = webView else { return }
        wv.isOpaque = false
        wv.backgroundColor = UIColor(red: 0.024, green: 0.035, blue: 0.078, alpha: 1.0)
        wv.scrollView.backgroundColor = UIColor(red: 0.024, green: 0.035, blue: 0.078, alpha: 1.0)
        wv.scrollView.bounces = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never

        if !bridgeRegistered {
            bridgeRegistered = true
            let ucc = wv.configuration.userContentController
            let proxy = AetherScriptMessageProxy { [weak self] message in
                self?.handleScriptMessage(message)
            }
            self.scriptProxy = proxy
            ucc.removeScriptMessageHandler(forName: "aetherIOS")
            ucc.add(proxy, name: "aetherIOS")

            let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.3.2"
            let bootstrapJS = """
            (function() {
              window.__AETHER_IOS_NATIVE__ = true;
              window.__AETHER_IOS_VERSION__ = '\(ver)';
              function post(action, payload) {
                try {
                  window.webkit.messageHandlers.aetherIOS.postMessage({ action: action, payload: payload || {} });
                } catch (e) {}
              }
              window.AetherIOS = {
                getAppVersion: function() { return window.__AETHER_IOS_VERSION__ || '\(ver)'; },
                setLandscapeImmersive: function(enabled) { post('landscape', { enabled: Boolean(enabled) }); },
                syncNowPlaying: function(meta) { post('nowPlaying', meta || {}); },
                haptic: function(style) { post('haptic', { style: style || 'light' }); },
                openExternal: function(url) { post('openExternal', { url: String(url || '') }); }
              };
            })();
            """
            let userScript = WKUserScript(source: bootstrapJS, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            ucc.addUserScript(userScript)
            wv.evaluateJavaScript(bootstrapJS, completionHandler: nil)
        }
    }

    private func handleScriptMessage(_ message: WKScriptMessage) {
        guard message.name == "aetherIOS",
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        let payload = (body["payload"] as? [String: Any]) ?? [:]

        switch action {
        case "landscape":
            let enabled = (payload["enabled"] as? Bool) ?? false
            AetherIOSController.shared.setLandscapeImmersive(enabled)
        case "nowPlaying":
            AetherIOSController.shared.updateNowPlaying(payload)
        case "haptic":
            let style = (payload["style"] as? String) ?? "light"
            AetherIOSController.shared.triggerHaptic(style)
        case "openExternal":
            if let url = payload["url"] as? String {
                AetherIOSController.shared.openExternal(url)
            }
        default:
            break
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> AetherBridgeViewController {
        AetherBridgeViewController()
    }

    public func updateUIViewController(_ vc: AetherBridgeViewController, context: Context) {}
}
