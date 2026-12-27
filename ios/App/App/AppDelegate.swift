import UIKit
import AVFoundation
import MediaPlayer
import Network
import WebKit
import Capacitor

/// Coordinates native iPhone capabilities:
/// - iOS 16+ hardware landscape immersive rotation + status bar / Home indicator auto-hide
/// - Native MPNowPlayingInfoCenter + MPRemoteCommandCenter (Lock Screen, Dynamic Island, AirPods, CarPlay)
/// - Apple Taptic Engine haptic feedback & real app version reporting
final class AetherIOSController: NSObject {
    static let shared = AetherIOSController()

    weak var bridgeViewController: AetherBridgeViewController?
    private(set) var landscapeImmersive: Bool = false {
        didSet {
            NotificationCenter.default.post(name: Self.immersiveDidChangeNotification, object: landscapeImmersive)
        }
    }

    static let immersiveDidChangeNotification = Notification.Name("AetherIOSImmersiveDidChange")

    private var remoteCommandsConfigured = false
    private var lastArtworkUrl: String = ""
    private var cachedArtwork: MPMediaItemArtwork?
    private let artworkQueue = DispatchQueue(label: "com.aetherpulse.ios.artwork", qos: .utility)

    func configureRemoteCommands() {
        guard !remoteCommandsConfigured else { return }
        remoteCommandsConfigured = true

        let cc = MPRemoteCommandCenter.shared()
        cc.playCommand.isEnabled = true
        _ = cc.playCommand.addTarget { [weak self] _ in
            self?.evalJS("window.__aetherWidgetCommand && window.__aetherWidgetCommand('play');")
            return .success
        }
        cc.pauseCommand.isEnabled = true
        _ = cc.pauseCommand.addTarget { [weak self] _ in
            self?.evalJS("window.__aetherWidgetCommand && window.__aetherWidgetCommand('pause');")
            return .success
        }
        cc.togglePlayPauseCommand.isEnabled = true
        _ = cc.togglePlayPauseCommand.addTarget { [weak self] _ in
            self?.evalJS("window.__aetherWidgetCommand && window.__aetherWidgetCommand('toggle');")
            return .success
        }
        cc.nextTrackCommand.isEnabled = true
        _ = cc.nextTrackCommand.addTarget { [weak self] _ in
            self?.evalJS("window.__aetherWidgetCommand && window.__aetherWidgetCommand('next');")
            return .success
        }
        cc.previousTrackCommand.isEnabled = true
        _ = cc.previousTrackCommand.addTarget { [weak self] _ in
            self?.evalJS("window.__aetherWidgetCommand && window.__aetherWidgetCommand('prev');")
            return .success
        }
        cc.changePlaybackPositionCommand.isEnabled = true
        _ = cc.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let posEvent = event as? MPChangePlaybackPositionCommandEvent else {
                return .commandFailed
            }
            let sec = max(0, posEvent.positionTime)
            self?.evalJS("window.__aetherSeekTo && window.__aetherSeekTo(\(sec));")
            return .success
        }
    }

    func evalJS(_ script: String) {
        DispatchQueue.main.async { [weak self] in
            self?.bridgeViewController?.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    func setLandscapeImmersive(_ enabled: Bool) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.landscapeImmersive = enabled
            UIApplication.shared.isIdleTimerDisabled = enabled

            if let vc = self.bridgeViewController {
                vc.setNeedsStatusBarAppearanceUpdate()
                vc.setNeedsUpdateOfHomeIndicatorAutoHidden()

                if #available(iOS 16.0, *) {
                    vc.setNeedsUpdateOfSupportedInterfaceOrientations()
                    if let scene = vc.view.window?.windowScene {
                        let mask: UIInterfaceOrientationMask = enabled ? .landscapeRight : .portrait
                        let prefs = UIWindowScene.GeometryPreferences.iOS(interfaceOrientations: mask)
                        scene.requestGeometryUpdate(prefs) { _ in }
                    }
                }
            }
        }
    }

    func triggerHaptic(_ style: String) {
        DispatchQueue.main.async {
            let impactStyle: UIImpactFeedbackGenerator.FeedbackStyle
            switch style {
            case "heavy": impactStyle = .heavy
            case "medium": impactStyle = .medium
            default: impactStyle = .light
            }
            let gen = UIImpactFeedbackGenerator(style: impactStyle)
            gen.prepare()
            gen.impactOccurred()
        }
    }

    func updateNowPlaying(_ payload: [String: Any]) {
        configureRemoteCommands()
        let title = (payload["title"] as? String) ?? "Aether Pulse"
        let artist = (payload["artist"] as? String) ?? "Aether Pulse Studio"
        let album = (payload["album"] as? String) ?? "Aether Pulse"
        let duration = (payload["duration"] as? Double) ?? 0
        let elapsed = (payload["elapsed"] as? Double) ?? 0
        let playing = (payload["playing"] as? Bool) ?? false
        let coverUrl = (payload["cover"] as? String) ?? ""

        var info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
        info[MPMediaItemPropertyTitle] = title
        info[MPMediaItemPropertyArtist] = artist
        info[MPMediaItemPropertyAlbumTitle] = album
        if duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = max(0, elapsed)
        info[MPNowPlayingInfoPropertyPlaybackRate] = playing ? 1.0 : 0.0
        if coverUrl.isEmpty {
            lastArtworkUrl = ""
            cachedArtwork = nil
            info.removeValue(forKey: MPMediaItemPropertyArtwork)
        } else if let art = cachedArtwork, coverUrl == lastArtworkUrl {
            info[MPMediaItemPropertyArtwork] = art
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info

        if coverUrl.hasPrefix("http"), coverUrl != lastArtworkUrl {
            let trimmedCover = coverUrl.trimmingCharacters(in: .whitespacesAndNewlines)
            let resolvedUrl = URL(string: trimmedCover) ?? trimmedCover.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap { URL(string: $0) }
            if let url = resolvedUrl {
                lastArtworkUrl = coverUrl
                artworkQueue.async { [weak self] in
                    var req = URLRequest(url: url, timeoutInterval: 10)
                    req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15", forHTTPHeaderField: "User-Agent")
                    if coverUrl.contains("qq.com") || coverUrl.contains("gtimg") {
                        req.setValue("https://y.qq.com/", forHTTPHeaderField: "Referer")
                    } else if coverUrl.contains("kugou") || coverUrl.contains("kgimg") {
                        req.setValue("https://www.kugou.com/", forHTTPHeaderField: "Referer")
                    } else if coverUrl.contains("kuwo") {
                        req.setValue("https://www.kuwo.cn/", forHTTPHeaderField: "Referer")
                    } else if coverUrl.contains("126.net") || coverUrl.contains("163.com") {
                        req.setValue("https://music.163.com/", forHTTPHeaderField: "Referer")
                    }
                    URLSession.shared.dataTask(with: req) { [weak self] data, _, _ in
                        guard let data = data, let image = UIImage(data: data) else { return }
                        let art = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
                        DispatchQueue.main.async {
                            guard let self = self, self.lastArtworkUrl == coverUrl else { return }
                            self.cachedArtwork = art
                            var cur = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
                            cur[MPMediaItemPropertyArtwork] = art
                            MPNowPlayingInfoCenter.default().nowPlayingInfo = cur
                        }
                    }.resume()
                }
            }
        }
    }

    func openExternal(_ rawUrl: String) {
        guard let url = URL(string: rawUrl),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else { return }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
        }
    }
}

/// Lightweight in-app loopback proxy (127.0.0.1:3921) for standalone direct-internet iOS playback.
/// Uses bounded 1.5MB HTTP 206 chunked Range proxying so even 55MB 2000k FLAC starts in <0.3s with minimal RAM!
final class LocalMediaProxy {
    static let shared = LocalMediaProxy()

    private let queue = DispatchQueue(label: "com.aetherpulse.localproxy", qos: .userInitiated)
    private var listener: NWListener?
    private(set) var boundPort: UInt16 = 0

    var baseUrl: String {
        let port = boundPort > 0 ? boundPort : 3921
        return "http://127.0.0.1:\(port)"
    }

    private let defaultUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    private let allowedSuffixes = [
        "163.com", "126.net", "qq.com", "gtimg.cn", "qlogo.cn",
        "kugou.com", "kugou.net", "kgimg.com",
        "kuwo.cn", "audius.co",
        "github.com", "githubusercontent.com", "github.io",
        "gh-proxy.org", "gh-proxy.com", "ghproxy.net", "ghfast.top", "gh.ddlc.top"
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
        queue.async { [weak self] in
            guard let self = self, self.listener == nil else { return }
            self.tryStart(port: 3921)
        }
    }

    func ensureRunning() {
        queue.async { [weak self] in
            guard let self = self else { return }
            if let l = self.listener {
                switch l.state {
                case .ready, .setup, .waiting:
                    return
                default:
                    break
                }
            }
            self.listener?.cancel()
            self.listener = nil
            self.boundPort = 0
            self.tryStart(port: 3921)
        }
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

    private func isPrivateLanSyncUrl(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == "http",
              let host = url.host else { return false }
        let path = url.path
        guard path.hasPrefix("/sync/"), path.count == 38 else { return false }
        let octets = host.split(separator: ".").compactMap { Int($0) }
        guard octets.count == 4, octets.allSatisfy({ $0 >= 0 && $0 <= 255 }) else { return false }
        if octets[0] == 192 && octets[1] == 168 { return true }
        if octets[0] == 10 { return true }
        if octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31 { return true }
        return false
    }

    private func safeURL(from raw: String) -> URL? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if let u = URL(string: trimmed) { return u }
        if let encoded = trimmed.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
           let u = URL(string: encoded) {
            return u
        }
        return nil
    }

    private func isAllowedUrl(_ raw: String) -> Bool {
        guard let url = safeURL(from: raw),
              let scheme = url.scheme?.lowercased(),
              (scheme == "http" || scheme == "https"),
              let host = url.host?.lowercased() else {
            return false
        }
        if isPrivateLanSyncUrl(url) { return true }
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
            query[item.name] = item.value ?? ""
        }

        if path == "/api/health" {
            let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.9.46"
            sendJSON(connection: connection, status: 200, object: [
                "ok": true,
                "mode": "ios-local-proxy",
                "version": ver
            ])
            return
        }

        if path == "/native/http" && method == "POST" {
            handleNativeHttp(connection: connection, body: body)
            return
        }

        if path == "/api/proxy/audio" && (method == "GET" || method == "HEAD") {
            handleMediaProxy(
                connection: connection,
                method: method,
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
                method: "GET",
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

    func performNativeHttp(payload obj: [String: Any], completion: @escaping ([String: Any]) -> Void) {
        guard let targetUrl = obj["url"] as? String,
              isAllowedUrl(targetUrl),
              let url = safeURL(from: targetUrl) else {
            completion(["error": "Invalid or disallowed upstream URL"])
            return
        }

        let method = (obj["method"] as? String ?? "GET").uppercased()
        let binary = obj["binary"] as? Bool ?? false
        let followRedirects = obj["followRedirects"] as? Bool ?? true
        let timeoutMs = obj["timeoutMs"] as? Double ?? 12000
        let timeoutSec = max(3.0, min(70.0, timeoutMs / 1000.0))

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
        let task = session.dataTask(with: req) { data, response, error in
            defer { session.finishTasksAndInvalidate() }
            if let error = error {
                completion(["error": error.localizedDescription])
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
                payload["text"] = String(data: respData, encoding: .utf8)
                    ?? String(data: respData, encoding: .isoLatin1)
                    ?? ""
                payload["base64"] = ""
            }
            completion(payload)
        }
        task.resume()
    }

    private func handleNativeHttp(connection: NWConnection, body: Data) {
        guard let obj = try? JSONSerialization.jsonObject(with: body) as? [String: Any] else {
            sendJSON(connection: connection, status: 400, object: ["error": "Invalid JSON request body"])
            return
        }
        performNativeHttp(payload: obj) { [weak self] result in
            guard let self = self else { return }
            let status = (result["error"] as? String) == "Invalid or disallowed upstream URL" ? 403 : 200
            self.sendJSON(connection: connection, status: status, object: result)
        }
    }

    /// Cap open-ended audio Range requests (e.g. `bytes=0-`) to 1.5MB chunks so 55MB FLAC starts instantly on iPhone!
    private func normalizedAudioRange(_ rawRange: String?) -> String? {
        guard let raw = rawRange?.trimmingCharacters(in: .whitespacesAndNewlines),
              raw.lowercased().hasPrefix("bytes=") else {
            return nil
        }
        let spec = String(raw.dropFirst(6))
        let parts = spec.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 2, let start = Int64(parts[0]), start >= 0 else {
            return raw
        }
        let maxChunk: Int64 = 1_572_864 // 1.5 MB fast streaming chunk
        if parts[1].isEmpty {
            return "bytes=\(start)-\(start + maxChunk - 1)"
        }
        if let end = Int64(parts[1]), end - start > maxChunk * 2 {
            return "bytes=\(start)-\(start + maxChunk - 1)"
        }
        return raw
    }

    private func handleMediaProxy(
        connection: NWConnection,
        method: String,
        targetUrl: String,
        platform: String,
        rangeHeader: String?,
        isAudio: Bool
    ) {
        guard isAllowedUrl(targetUrl), let url = safeURL(from: targetUrl) else {
            sendJSON(connection: connection, status: 400, object: ["error": "Invalid or disallowed proxy URL"])
            return
        }
        var req = URLRequest(url: url, timeoutInterval: 25)
        req.httpMethod = method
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
        if isAudio, method == "GET" {
            if let bounded = normalizedAudioRange(rangeHeader) {
                req.setValue(bounded, forHTTPHeaderField: "Range")
            }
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
            let payloadData = method == "HEAD" ? Data() : (data ?? Data())
            let explicitLen: Int? = method == "HEAD"
                ? Int(httpResp?.value(forHTTPHeaderField: "Content-Length") ?? "0")
                : nil
            self.sendResponse(
                connection: connection,
                status: status,
                reason: status == 206 ? "Partial Content" : "OK",
                contentType: contentType,
                body: payloadData,
                extraHeaders: extra,
                contentLengthOverride: explicitLen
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
        extraHeaders: [String: String] = [:],
        contentLengthOverride: Int? = nil
    ) {
        var header = "HTTP/1.1 \(status) \(reason)\r\n"
        header += "Access-Control-Allow-Origin: *\r\n"
        header += "Access-Control-Allow-Methods: GET, POST, HEAD, OPTIONS\r\n"
        header += "Access-Control-Allow-Headers: Content-Type, Range, X-Aether-Session\r\n"
        header += "Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges\r\n"
        if let ct = contentType {
            header += "Content-Type: \(ct)\r\n"
        }
        header += "Content-Length: \(contentLengthOverride ?? body.count)\r\n"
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
        // Start built-in standalone loopback HTTP & chunked FLAC audio proxy
        LocalMediaProxy.shared.start()
        NotificationCenter.default.addObserver(
            forName: UIApplication.willEnterForegroundNotification,
            object: nil,
            queue: .main
        ) { _ in
            LocalMediaProxy.shared.ensureRunning()
        }
        NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { _ in
            LocalMediaProxy.shared.ensureRunning()
        }

        // Enable native iOS background & lock-screen audio playback (ignores hardware silent switch)
        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.playback, mode: .default)
            try audioSession.setActive(true)
        } catch {
            print("[Aether Pulse] AVAudioSession setup error: \(error)")
        }
        AetherIOSController.shared.configureRemoteCommands()
        return true
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        if AetherIOSController.shared.landscapeImmersive {
            return .landscape
        }
        return .allButUpsideDown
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
}
