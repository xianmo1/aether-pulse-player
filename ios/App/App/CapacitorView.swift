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

    public override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        AetherIOSController.shared.landscapeImmersive ? .landscape : .allButUpsideDown
    }

    public override func capacitorDidLoad() {
        super.capacitorDidLoad()
        AetherIOSController.shared.bridgeViewController = self
        configureWebView()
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

        let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.9.42"
        let proxyBase = LocalMediaProxy.shared.baseUrl
        let bootstrapJS = """
        (function() {
          window.__AETHER_IOS_NATIVE__ = true;
          window.__AETHER_IOS_VERSION__ = '\(ver)';
          window.__AETHER_LOCAL_PROXY__ = '\(proxyBase)';
          if (window.__AetherIOSHttp && window.AetherIOS) return;
          function post(action, payload) {
            try {
              window.webkit.messageHandlers.aetherIOS.postMessage({ action: action, payload: payload || {} });
            } catch (e) {}
          }
          if (!window.__AetherIOSHttp || typeof window.__AetherIOSHttp.request !== 'function') {
            var pendingHttp = Object.create(null);
            var httpSeq = 0;
            var prevResolve = typeof window.__aetherIOSHttpResolve === 'function' ? window.__aetherIOSHttpResolve : null;
            window.__aetherIOSHttpResolve = function(id, respObj) {
              var entry = pendingHttp[id];
              if (!entry) {
                if (prevResolve) prevResolve(id, respObj);
                return;
              }
              delete pendingHttp[id];
              clearTimeout(entry.timer);
              entry.resolve(respObj);
            };
            window.__AetherIOSHttp = {
              request: function(reqJson) {
                return new Promise(function(resolve, reject) {
                  var id = 'ios_http_' + (++httpSeq);
                  var timer = setTimeout(function() {
                    if (!pendingHttp[id]) return;
                    delete pendingHttp[id];
                    reject(new Error('iOS 原生网络请求超时，请检查网络连接'));
                  }, 30000);
                  pendingHttp[id] = { resolve: resolve, reject: reject, timer: timer };
                  try {
                    window.webkit.messageHandlers.aetherIOS.postMessage({
                      action: 'httpRequest',
                      payload: { id: id, reqJson: String(reqJson || '{}') }
                    });
                  } catch (e) {
                    delete pendingHttp[id];
                    clearTimeout(timer);
                    reject(e);
                  }
                });
              }
            };
          }
          if (!window.AetherIOS) {
            window.AetherIOS = {
              getAppVersion: function() { return window.__AETHER_IOS_VERSION__ || '\(ver)'; },
              getProxyBase: function() { return window.__AETHER_LOCAL_PROXY__ || '\(proxyBase)'; },
              setLandscapeImmersive: function(enabled) { post('landscape', { enabled: Boolean(enabled) }); },
              syncNowPlaying: function(meta) { post('nowPlaying', meta || {}); },
              haptic: function(style) { post('haptic', { style: style || 'light' }); },
              openExternal: function(url) { post('openExternal', { url: String(url || '') }); }
            };
          }
        })();
        """

        if !bridgeRegistered {
            bridgeRegistered = true
            let ucc = wv.configuration.userContentController
            let proxy = AetherScriptMessageProxy { [weak self] message in
                self?.handleScriptMessage(message)
            }
            self.scriptProxy = proxy
            ucc.removeScriptMessageHandler(forName: "aetherIOS")
            ucc.add(proxy, name: "aetherIOS")
            let userScript = WKUserScript(source: bootstrapJS, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            ucc.addUserScript(userScript)
        }
        wv.evaluateJavaScript(bootstrapJS, completionHandler: nil)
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
        case "httpRequest":
            guard let reqId = payload["id"] as? String,
                  let reqJson = payload["reqJson"] as? String,
                  let reqData = reqJson.data(using: .utf8),
                  let reqObj = (try? JSONSerialization.jsonObject(with: reqData)) as? [String: Any] else {
                if let reqId = payload["id"] as? String {
                    resolveIOSHttp(id: reqId, result: ["error": "无效的原生请求参数"])
                }
                return
            }
            LocalMediaProxy.shared.ensureRunning()
            LocalMediaProxy.shared.performNativeHttp(payload: reqObj) { [weak self] result in
                self?.resolveIOSHttp(id: reqId, result: result)
            }
        default:
            break
        }
    }

    private func resolveIOSHttp(id: String, result: [String: Any]) {
        let jsonData = (try? JSONSerialization.data(withJSONObject: result, options: [])) ?? Data("{\"error\":\"JSON encode failed\"}".utf8)
        let rawJson = String(data: jsonData, encoding: .utf8) ?? "{\"error\":\"UTF8 decode failed\"}"
        // Escape JS line/paragraph separators (U+2028/U+2029) and closing script tokens so evaluateJavaScript never throws SyntaxError
        let jsonStr = rawJson
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
            .replacingOccurrences(of: "</", with: "<\\/")
        let safeId = id.replacingOccurrences(of: "'", with: "")
        let proxyBase = LocalMediaProxy.shared.baseUrl
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(
                "window.__AETHER_LOCAL_PROXY__='\(proxyBase)';window.__aetherIOSHttpResolve&&window.__aetherIOSHttpResolve('\(safeId)',\(jsonStr));"
            ) { _, err in
                if let err = err {
                    let msg = err.localizedDescription
                        .replacingOccurrences(of: "\\", with: "\\\\")
                        .replacingOccurrences(of: "\"", with: "\\\"")
                        .replacingOccurrences(of: "\n", with: " ")
                    self?.webView?.evaluateJavaScript(
                        "window.__aetherIOSHttpResolve&&window.__aetherIOSHttpResolve('\(safeId)',{\"error\":\"iOS 原生桥接响应解析失败: \(msg)\"});",
                        completionHandler: nil
                    )
                }
            }
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> AetherBridgeViewController {
        AetherBridgeViewController()
    }

    public func updateUIViewController(_ vc: AetherBridgeViewController, context: Context) {}
}
