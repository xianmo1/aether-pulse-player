import UIKit
import AVFoundation
import Network
import Capacitor

/// Lightweight in-app loopback proxy (127.0.0.1:3921) for standalone direct-internet iOS playback.
/// Eliminates the need for an external PC/server gateway while preserving Web Audio FFT beat particles.
final class LocalMediaProxy {
    static let shared = LocalMediaProxy()

    private let queue = DispatchQueue(label: "com.aetherpulse.localproxy", qos: .userInitiated)
    private var listener: NWListener?
    private(set) var boundPort: UInt16 = 0

    private let defaultUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    private let allowedSuffixes = [
        "163.com", "126.net", "qq.com", "gtimg.cn", "qlogo.cn",
        "kugou.com", "kugou.net", "kgimg.com",
        "kuwo.cn", "audius.co",
        "github.com", "githubusercontent.com", "github.io",
        "gh-proxy.com", "ghfast.top", "gh.ddlc.top"
    ]

    private final class NoRedirectDelegate: NSObject, URLSessionTaskDelegate {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping (URLRequest?) -> Void
        ) {
            completionHandler(nil)
        }
    }

    private let noRedirectDelegate = NoRedirectDelegate()

    func start() {
        guard listener == nil else { return }
        tryStart(port: 3921)
    }

    private func tryStart(port: UInt16) {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        if let nwPort = NWEndpoint.Port(rawValue: port) {
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: nwPort)
        }
        do {
            let l = try NWListener(using: params)
            l.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    self.boundPort = l.port?.rawValue ?? port
                    print("[Aether Pulse] Native iOS local proxy ready at http://127.0.0.1:\(self.boundPort)")
                case .failed:
                    l.cancel()
                    self.listener = nil
                    if port < 3930 {
                        self.tryStart(port: port + 1)
                    }
                default:
                    break
                }
            }
            l.newConnectionHandler = { [weak self] conn in
                self?.handle(connection: conn)
            }
            l.start(queue: queue)
            listener = l
        } catch {
            if port < 3930 {
                tryStart(port: port + 1)
            }
        }
    }

    private func isAllowedUrl(_ raw: String) -> Bool {
        guard let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              (scheme == "http" || scheme == "https"),
              let host = url.host?.lowercased() else {
            return false
        }
        return allowedSuffixes.contains { host == $0 || host.hasSuffix(".\($0)") }
    }

    private func handle(connection: NWConnection) {
        connection.start(queue: queue)
        receiveRequest(connection: connection, buffer: Data())
    }

    private func receiveRequest(connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else { return }
            if error != nil {
                connection.cancel()
                return
            }
            var acc = buffer
            if let data = data { acc.append(data) }

            let sep = Data("\r\n\r\n".utf8)
            if let range = acc.range(of: sep) {
                let headData = acc.subdata(in: 0..<range.lowerBound)
                let bodyStart = range.upperBound
                guard let headStr = String(data: headData, encoding: .utf8) else {
                    connection.cancel()
                    return
                }
                let lines = headStr.components(separatedBy: "\r\n")
                guard let firstLine = lines.first else {
                    connection.cancel()
                    return
                }
                var headers: [String: String] = [:]
                for line in lines.dropFirst() {
                    if let idx = line.firstIndex(of: ":") {
                        let k = line[..<idx].trimmingCharacters(in: .whitespaces).lowercased()
                        let v = line[line.index(after: idx)...].trimmingCharacters(in: .whitespaces)
                        headers[k] = v
                    }
                }
                let contentLength = Int(headers["content-length"] ?? "0") ?? 0
                let currentBodyCount = acc.count - bodyStart
                if currentBodyCount >= contentLength {
                    let bodyData = contentLength > 0 ? acc.subdata(in: bodyStart..<(bodyStart + contentLength)) : Data()
                    self.dispatch(connection: connection, requestLine: firstLine, headers: headers, body: bodyData)
                    return
                }
            }

            if isComplete {
                connection.cancel()
            } else {
                self.receiveRequest(connection: connection, buffer: acc)
            }
        }
    }

    private func dispatch(connection: NWConnection, requestLine: String, headers: [String: String], body: Data) {
        let parts = requestLine.components(separatedBy: " ")
        guard parts.count >= 2 else {
            connection.cancel()
            return
        }
        let method = parts[0].uppercased()
        let rawTarget = parts[1]

        if method == "OPTIONS" {
            sendResponse(connection: connection, status: 204, reason: "No Content", contentType: nil, body: Data())
            return
        }

        let comps = URLComponents(string: "http://127.0.0.1\(rawTarget)")
        let path = comps?.path ?? rawTarget
        var query: [String: String] = [:]
        for item in comps?.queryItems ?? [] {
            if let v = item.value { query[item.name] = v }
        }

        if path == "/api/health" {
            sendJSON(connection: connection, status: 200, object: [
                "ok": true,
                "mode": "ios-local-proxy",
                "version": "1.3.0"
            ])
            return
        }

        if path == "/native/http" && method == "POST" {
            handleNativeHttp(connection: connection, body: body)
            return
        }

        if path == "/api/proxy/audio" && method == "GET" {
            handleMediaProxy(
                connection: connection,
                targetUrl: query["url"] ?? "",
                platform: query["platform"] ?? "",
                rangeHeader: headers["range"],
                isAudio: true
            )
            return
        }

        if path == "/api/proxy/image" && method == "GET" {
            handleMediaProxy(
                connection: connection,
                targetUrl: query["url"] ?? "",
                platform: "",
                rangeHeader: nil,
                isAudio: false
            )
            return
        }

        sendJSON(connection: connection, status: 404, object: ["error": "Not found"])
    }

    private func makeSession(followRedirects: Bool, timeoutSec: TimeInterval) -> URLSession {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieStorage = nil
        cfg.httpShouldSetCookies = false
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        cfg.timeoutIntervalForRequest = timeoutSec
        cfg.timeoutIntervalForResource = max(timeoutSec, 25)
        return URLSession(
            configuration: cfg,
            delegate: followRedirects ? nil : noRedirectDelegate,
            delegateQueue: nil
        )
    }

    private func handleNativeHttp(connection: NWConnection, body: Data) {
        guard let obj = try? JSONSerialization.jsonObject(with: body) as? [String: Any],
              let targetUrl = obj["url"] as? String,
              isAllowedUrl(targetUrl),
              let url = URL(string: targetUrl) else {
            sendJSON(connection: connection, status: 403, object: ["error": "Invalid or disallowed upstream URL"])
            return
        }

        let method = (obj["method"] as? String ?? "GET").uppercased()
        let binary = obj["binary"] as? Bool ?? false
        let followRedirects = obj["followRedirects"] as? Bool ?? true
        let timeoutMs = obj["timeoutMs"] as? Double ?? 12000
        let timeoutSec = max(3.0, min(25.0, timeoutMs / 1000.0))

        var req = URLRequest(url: url, timeoutInterval: timeoutSec)
        req.httpMethod = method
        if let hdrs = obj["headers"] as? [String: String] {
            for (k, v) in hdrs where !k.isEmpty && !v.isEmpty {
                req.setValue(v, forHTTPHeaderField: k)
            }
        }
        if let bodyStr = obj["body"] as? String {
            req.httpBody = Data(bodyStr.utf8)
        }

        let session = makeSession(followRedirects: followRedirects, timeoutSec: timeoutSec)
        let task = session.dataTask(with: req) { [weak self] data, response, error in
            defer { session.finishTasksAndInvalidate() }
            guard let self = self else { return }
            if let error = error {
                self.sendJSON(connection: connection, status: 200, object: ["error": error.localizedDescription])
                return
            }
            let httpResp = response as? HTTPURLResponse
            let status = httpResp?.statusCode ?? 200
            var respHeaders: [String: String] = [:]
            var setCookies: [String] = []
            if let all = httpResp?.allHeaderFields {
                var strFields: [String: String] = [:]
                for (k, v) in all {
                    let ks = String(describing: k)
                    let vs = String(describing: v)
                    respHeaders[ks.lowercased()] = vs
                    strFields[ks] = vs
                }
                if let respUrl = httpResp?.url {
                    let parsed = HTTPCookie.cookies(withResponseHeaderFields: strFields, for: respUrl)
                    for c in parsed {
                        setCookies.append("\(c.name)=\(c.value)")
                    }
                }
                if setCookies.isEmpty, let rawSc = respHeaders["set-cookie"], !rawSc.isEmpty {
                    setCookies.append(rawSc)
                }
            }

            let respData = data ?? Data()
            var payload: [String: Any] = [
                "status": status,
                "headers": respHeaders,
                "setCookies": setCookies
            ]
            if binary {
                payload["text"] = ""
                payload["base64"] = respData.base64EncodedString()
            } else {
                payload["text"] = String(data: respData, encoding: .utf8) ?? ""
                payload["base64"] = ""
            }
            self.sendJSON(connection: connection, status: 200, object: payload)
        }
        task.resume()
    }

    private func handleMediaProxy(
        connection: NWConnection,
        targetUrl: String,
        platform: String,
        rangeHeader: String?,
        isAudio: Bool
    ) {
        guard isAllowedUrl(targetUrl), let url = URL(string: targetUrl) else {
            sendJSON(connection: connection, status: 400, object: ["error": "Invalid or disallowed proxy URL"])
            return
        }
        var req = URLRequest(url: url, timeoutInterval: 25)
        req.httpMethod = "GET"
        req.setValue(defaultUA, forHTTPHeaderField: "User-Agent")
        var referer: String? = "https://music.163.com/"
        if platform == "qq" || targetUrl.contains("gtimg") || targetUrl.contains("qq.com") {
            referer = "https://y.qq.com/"
        } else if platform == "kugou" || targetUrl.contains("kgimg") || targetUrl.contains("kugou") {
            referer = "https://www.kugou.com/"
        } else if platform == "kuwo" || targetUrl.contains("kuwo.cn") {
            referer = "https://www.kuwo.cn/"
        } else if platform == "audius" || targetUrl.contains("audius.co") {
            referer = nil
        }
        if let ref = referer {
            req.setValue(ref, forHTTPHeaderField: "Referer")
        }
        if isAudio, let r = rangeHeader, !r.isEmpty {
            req.setValue(r, forHTTPHeaderField: "Range")
        }

        let session = makeSession(followRedirects: true, timeoutSec: 25)
        let task = session.dataTask(with: req) { [weak self] data, response, error in
            defer { session.finishTasksAndInvalidate() }
            guard let self = self else { return }
            if error != nil {
                self.sendJSON(connection: connection, status: 502, object: ["error": "Upstream media fetch failed"])
                return
            }
            let httpResp = response as? HTTPURLResponse
            let status = httpResp?.statusCode ?? 200
            let contentType = httpResp?.value(forHTTPHeaderField: "Content-Type") ?? (isAudio ? "audio/mpeg" : "image/jpeg")
            var extra: [String: String] = [:]
            if isAudio {
                if let cr = httpResp?.value(forHTTPHeaderField: "Content-Range") {
                    extra["Content-Range"] = cr
                }
                extra["Accept-Ranges"] = httpResp?.value(forHTTPHeaderField: "Accept-Ranges") ?? "bytes"
            } else {
                extra["Cache-Control"] = "public, max-age=86400"
            }
            self.sendResponse(
                connection: connection,
                status: status,
                reason: status == 206 ? "Partial Content" : "OK",
                contentType: contentType,
                body: data ?? Data(),
                extraHeaders: extra
            )
        }
        task.resume()
    }

    private func sendJSON(connection: NWConnection, status: Int, object: [String: Any]) {
        let data = (try? JSONSerialization.data(withJSONObject: object, options: [])) ?? Data("{}".utf8)
        sendResponse(
            connection: connection,
            status: status,
            reason: status == 200 ? "OK" : "Error",
            contentType: "application/json; charset=utf-8",
            body: data
        )
    }

    private func sendResponse(
        connection: NWConnection,
        status: Int,
        reason: String,
        contentType: String?,
        body: Data,
        extraHeaders: [String: String] = [:]
    ) {
        var header = "HTTP/1.1 \(status) \(reason)\r\n"
        header += "Access-Control-Allow-Origin: *\r\n"
        header += "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
        header += "Access-Control-Allow-Headers: Content-Type, Range, X-Aether-Session\r\n"
        header += "Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges\r\n"
        if let ct = contentType {
            header += "Content-Type: \(ct)\r\n"
        }
        header += "Content-Length: \(body.count)\r\n"
        for (k, v) in extraHeaders {
            header += "\(k): \(v)\r\n"
        }
        header += "Connection: close\r\n\r\n"

        var packet = Data(header.utf8)
        packet.append(body)
        connection.send(content: packet, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }
}

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Start built-in standalone loopback HTTP & audio proxy for zero-server direct mobile playback
        LocalMediaProxy.shared.start()

        // Enable native iOS background & lock-screen audio playback (ignores hardware silent switch)
        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.playback, mode: .default)
            try audioSession.setActive(true)
        } catch {
            print("[Aether Pulse] AVAudioSession setup error: \(error)")
        }
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
