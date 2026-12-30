package com.aetherpulse.android;

import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lightweight in-app loopback proxy (127.0.0.1) for standalone direct-internet Android / HarmonyOS playback.
 * Provides zero-CORS native HTTP transport + streaming Range audio & album-cover proxying for Web Audio FFT.
 */
public final class LocalMediaProxy {
    private static final String DEFAULT_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private static final String[] ALLOWED_HOST_SUFFIXES = new String[] {
        "163.com",
        "126.net",
        "qq.com",
        "gtimg.cn",
        "qlogo.cn",
        "kugou.com",
        "kugou.net",
        "kgimg.com",
        "kuwo.cn",
        "audius.co",
        "github.com",
        "githubusercontent.com",
        "github.io",
        "gh-proxy.org",
        "gh-proxy.com",
        "ghproxy.net",
        "ghfast.top",
        "gh.ddlc.top"
    };

    private static final int MAX_NATIVE_HTTP_BYTES = 8 * 1024 * 1024;

    private ServerSocket serverSocket;
    private ExecutorService pool;
    private volatile boolean running = false;
    private int boundPort = 0;

    private static final class ClientTask implements Runnable {
        final Socket socket;
        private final Runnable task;

        ClientTask(Socket socket, Runnable task) {
            this.socket = socket;
            this.task = task;
        }

        @Override
        public void run() {
            task.run();
        }

        void closeQuietly() {
            try { socket.close(); } catch (IOException ignored) {}
        }
    }

    private static void closeQuietly(Socket s) {
        if (s != null) {
            try { s.close(); } catch (IOException ignored) {}
        }
    }

    public synchronized void start() {
        if (running) return;
        for (int p = 3921; p <= 3930; p++) {
            try {
                ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), p), 32);
                serverSocket = ss;
                boundPort = serverSocket.getLocalPort();
                break;
            } catch (IOException ignored) {
                serverSocket = null;
            }
        }
        if (serverSocket == null) {
            try {
                ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 32);
                serverSocket = ss;
                boundPort = serverSocket.getLocalPort();
            } catch (IOException e) {
                return;
            }
        }
        running = true;
        // Bounded pool with socket-closing rejection handler prevents FD leaks & pthread OOM under heavy seeking/covers
        ThreadPoolExecutor tpe = new ThreadPoolExecutor(
            4,
            16,
            30L,
            TimeUnit.SECONDS,
            new LinkedBlockingQueue<>(64),
            (rejected, executor) -> {
                if (rejected instanceof ClientTask) {
                    ((ClientTask) rejected).closeQuietly();
                }
            }
        );
        tpe.allowCoreThreadTimeOut(true);
        pool = tpe;
        Thread acceptThread = new Thread(() -> {
            while (running && serverSocket != null && !serverSocket.isClosed()) {
                try {
                    Socket client = serverSocket.accept();
                    ExecutorService currentPool = pool;
                    if (currentPool != null && !currentPool.isShutdown()) {
                        try {
                            currentPool.execute(new ClientTask(client, () -> handleClient(client)));
                        } catch (Throwable rejectedErr) {
                            closeQuietly(client);
                        }
                    } else {
                        closeQuietly(client);
                    }
                } catch (Throwable ignored) {
                    if (!running) break;
                }
            }
        }, "AetherLocalProxy-Accept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public synchronized void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {}
        if (pool != null) pool.shutdownNow();
    }

    public String getBaseUrl() {
        return boundPort > 0 ? "http://127.0.0.1:" + boundPort : "";
    }

    private static String sanitizeUrlForJava(String rawUrl) {
        if (rawUrl == null) return "";
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) return "";
        StringBuilder sb = new StringBuilder(trimmed.length() + 16);
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            switch (c) {
                case ' ': sb.append("%20"); break;
                case '|': sb.append("%7C"); break;
                case '[': sb.append("%5B"); break;
                case ']': sb.append("%5D"); break;
                case '"': sb.append("%22"); break;
                case '\\': sb.append("%5C"); break;
                case '<': sb.append("%3C"); break;
                case '>': sb.append("%3E"); break;
                case '{': sb.append("%7B"); break;
                case '}': sb.append("%7D"); break;
                default: sb.append(c); break;
            }
        }
        return sb.toString();
    }

    private static boolean isPrivateOrLoopbackHost(String host) {
        if (host == null || host.isEmpty()) return true;
        String lower = host.toLowerCase(Locale.ROOT);
        if (lower.startsWith("[") && lower.endsWith("]")) {
            lower = lower.substring(1, lower.length() - 1);
        }
        if ("localhost".equals(lower) || "::1".equals(lower) || "0:0:0:0:0:0:0:1".equals(lower)
            || "0.0.0.0".equals(lower) || lower.endsWith(".local") || lower.endsWith(".internal")) return true;
        if (lower.startsWith("127.") || lower.startsWith("10.")
            || lower.startsWith("192.168.") || lower.startsWith("169.254.")
            || lower.startsWith("0.")) return true;
        if (lower.matches("^172\\.(1[6-9]|2\\d|3[0-1])\\..*")) return true;
        if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:")
            || lower.startsWith("::ffff:")) return true;
        return false;
    }

    private static boolean isPrivateLanSyncUrl(URI uri) {
        String scheme = uri.getScheme();
        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return false;
        String host = uri.getHost();
        String path = uri.getPath();
        if (host == null || path == null || !path.matches("^/sync/[a-fA-F0-9]{32}$")) return false;
        if (host.matches("^192\\.168\\.\\d{1,3}\\.\\d{1,3}$")) return true;
        if (host.matches("^10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$")) return true;
        if (host.matches("^172\\.(1[6-9]|2\\d|3[0-1])\\.\\d{1,3}\\.\\d{1,3}$")) return true;
        return false;
    }

    private static boolean isAllowedUrl(String rawUrl) {
        try {
            String safe = sanitizeUrlForJava(rawUrl);
            if (safe.isEmpty()) return false;
            URI uri = URI.create(safe);
            if (isPrivateLanSyncUrl(uri)) return true;
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String lower = host.toLowerCase(Locale.ROOT);
            for (String suffix : ALLOWED_HOST_SUFFIXES) {
                if (lower.equals(suffix) || lower.endsWith("." + suffix)) return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private static Map<String, String> parseQuery(String query) {
        Map<String, String> out = new HashMap<>();
        if (query == null || query.isEmpty()) return out;
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                try {
                    String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    out.put(k, v);
                } catch (Exception ignored) {}
            }
        }
        return out;
    }

    private static final int MAX_HTTP_LINE_BYTES = 16384;
    private static final int MAX_HTTP_HEADERS = 64;

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') {
                if (buf.size() >= MAX_HTTP_LINE_BYTES) {
                    throw new IOException("HTTP header line exceeds limit");
                }
                buf.write(b);
            }
        }
        if (b == -1 && buf.size() == 0) return null;
        return buf.toString("UTF-8");
    }

    private static byte[] readExact(InputStream in, int length) throws IOException {
        byte[] data = new byte[length];
        int offset = 0;
        while (offset < length) {
            int n = in.read(data, offset, length - offset);
            if (n < 0) break;
            offset += n;
        }
        if (offset == length) return data;
        byte[] trimmed = new byte[offset];
        System.arraycopy(data, 0, trimmed, 0, offset);
        return trimmed;
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(20000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            String reqLine = readLine(in);
            if (reqLine == null || reqLine.isEmpty()) return;
            String[] parts = reqLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0].toUpperCase(Locale.ROOT);
            String fullTarget = parts[1];

            Map<String, String> headers = new HashMap<>();
            String line;
            int headerCount = 0;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                if (++headerCount > MAX_HTTP_HEADERS) {
                    sendJson(out, 431, "{\"error\":\"Too many headers\"}");
                    return;
                }
                int colon = line.indexOf(':');
                if (colon > 0) {
                    headers.put(
                        line.substring(0, colon).trim().toLowerCase(Locale.ROOT),
                        line.substring(colon + 1).trim()
                    );
                }
            }

            if ("OPTIONS".equals(method)) {
                writeHeaders(out, 204, "No Content", null, 0, null);
                out.flush();
                return;
            }

            int qIdx = fullTarget.indexOf('?');
            String path = qIdx >= 0 ? fullTarget.substring(0, qIdx) : fullTarget;
            Map<String, String> query = parseQuery(qIdx >= 0 ? fullTarget.substring(qIdx + 1) : "");

            if ("/api/health".equals(path)) {
                sendJson(out, 200, "{\"ok\":true,\"mode\":\"android-local-proxy\",\"version\":\"2.10.0\"}");
                return;
            }

            if ("/native/http".equals(path) && "POST".equals(method)) {
                int len = 0;
                try { len = Integer.parseInt(headers.getOrDefault("content-length", "0")); } catch (Exception ignored) {}
                if (len <= 0 || len > 4 * 1024 * 1024) {
                    sendJson(out, 400, "{\"error\":\"Invalid request body size\"}");
                    return;
                }
                byte[] bodyBytes = readExact(in, len);
                handleNativeHttp(out, new String(bodyBytes, StandardCharsets.UTF_8));
                return;
            }

            if ("/api/proxy/audio".equals(path) && ("GET".equals(method) || "HEAD".equals(method))) {
                handleStreamProxy(out, method, query.get("url"), query.get("platform"), headers.get("range"), true);
                return;
            }

            if ("/api/proxy/image".equals(path) && "GET".equals(method)) {
                handleStreamProxy(out, "GET", query.get("url"), "", null, false);
                return;
            }

            sendJson(out, 404, "{\"error\":\"Not found\"}");
        } catch (Throwable ignored) {
            // client closed socket or transient stream error
        }
    }

    private void handleNativeHttp(OutputStream out, String jsonStr) throws IOException {
        HttpURLConnection conn = null;
        try {
            JSONObject req = new JSONObject(jsonStr);
            String targetUrl = sanitizeUrlForJava(req.optString("url", ""));
            if (!isAllowedUrl(targetUrl)) {
                sendJson(out, 403, "{\"error\":\"Disallowed upstream host\"}");
                return;
            }
            String method = req.optString("method", "GET").toUpperCase(Locale.ROOT);
            boolean binary = req.optBoolean("binary", false);
            boolean followRedirects = req.optBoolean("followRedirects", true);
            int timeoutMs = Math.max(3000, Math.min(70000, req.optInt("timeoutMs", 12000)));

            String currentUrl = targetUrl;
            String currentMethod = method;
            boolean sendBody = !req.isNull("body");
            byte[] bodyPayload = sendBody ? req.optString("body", "").getBytes(StandardCharsets.UTF_8) : null;
            boolean crossHostRedirected = false;
            int status = 0;

            // Manually handle redirects with strict SSRF validation on every hop (never auto-follow to private/loopback hosts)
            for (int hop = 0; hop <= 5; hop++) {
                if (conn != null) conn.disconnect();
                URL parsedUrl = new URL(currentUrl);
                conn = (HttpURLConnection) parsedUrl.openConnection();
                conn.setRequestMethod(currentMethod);
                conn.setConnectTimeout(Math.min(15000, timeoutMs));
                conn.setReadTimeout(timeoutMs);
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setRequestProperty("Accept-Encoding", "identity");

                JSONObject hdrs = req.optJSONObject("headers");
                if (hdrs != null) {
                    Iterator<String> keys = hdrs.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = hdrs.optString(k, "");
                        if (k.isEmpty() || v.isEmpty()) continue;
                        if (crossHostRedirected) {
                            String lk = k.toLowerCase(Locale.ROOT);
                            if ("cookie".equals(lk) || "authorization".equals(lk)) continue;
                        }
                        conn.setRequestProperty(k, v);
                    }
                }

                if (sendBody && bodyPayload != null) {
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(bodyPayload.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bodyPayload);
                    }
                }

                status = conn.getResponseCode();
                if (followRedirects && status >= 300 && status < 400 && hop < 5) {
                    String loc = conn.getHeaderField("Location");
                    if (loc == null || loc.isEmpty()) break;
                    URL resolved = new URL(parsedUrl, sanitizeUrlForJava(loc));
                    String nextScheme = resolved.getProtocol();
                    if ((!"http".equalsIgnoreCase(nextScheme) && !"https".equalsIgnoreCase(nextScheme))
                        || isPrivateOrLoopbackHost(resolved.getHost())) {
                        sendJson(out, 403, "{\"error\":\"Blocked unsafe redirect host\"}");
                        return;
                    }
                    if (!resolved.getHost().equalsIgnoreCase(parsedUrl.getHost())) {
                        crossHostRedirected = true;
                    }
                    if (status == 301 || status == 302 || status == 303) {
                        currentMethod = "GET";
                        sendBody = false;
                    }
                    currentUrl = resolved.toString();
                    continue;
                }
                break;
            }
            InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            if (stream != null) {
                byte[] buf = new byte[16384];
                int n;
                int totalRead = 0;
                while ((n = stream.read(buf)) != -1) {
                    if (totalRead + n > MAX_NATIVE_HTTP_BYTES) {
                        baos.write(buf, 0, Math.max(0, MAX_NATIVE_HTTP_BYTES - totalRead));
                        break;
                    }
                    baos.write(buf, 0, n);
                    totalRead += n;
                }
                stream.close();
            }
            byte[] respBytes = baos.toByteArray();

            JSONObject respHeaders = new JSONObject();
            JSONArray setCookies = new JSONArray();
            Map<String, List<String>> rawHeaders = conn.getHeaderFields();
            if (rawHeaders != null) {
                for (Map.Entry<String, List<String>> e : rawHeaders.entrySet()) {
                    if (e.getKey() == null || e.getValue() == null || e.getValue().isEmpty()) continue;
                    String lk = e.getKey().toLowerCase(Locale.ROOT);
                    if ("set-cookie".equals(lk)) {
                        for (String sc : e.getValue()) setCookies.put(sc);
                    } else {
                        respHeaders.put(lk, e.getValue().get(0));
                    }
                }
            }

            JSONObject result = new JSONObject();
            result.put("status", status);
            result.put("headers", respHeaders);
            result.put("setCookies", setCookies);
            if (binary) {
                result.put("text", "");
                result.put("base64", Base64.encodeToString(respBytes, Base64.NO_WRAP));
            } else {
                result.put("text", new String(respBytes, StandardCharsets.UTF_8));
                result.put("base64", "");
            }
            sendJson(out, 200, result.toString());
        } catch (Exception err) {
            try {
                JSONObject eObj = new JSONObject();
                eObj.put("error", err.getMessage() != null ? err.getMessage() : err.toString());
                sendJson(out, 200, eObj.toString());
            } catch (Exception ignored) {}
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void handleStreamProxy(OutputStream out, String method, String targetUrl, String platform, String range, boolean isAudio)
        throws IOException {
        String safeTarget = sanitizeUrlForJava(targetUrl);
        if (safeTarget.isEmpty() || !isAllowedUrl(safeTarget)) {
            sendJson(out, 400, "{\"error\":\"Invalid or disallowed proxy URL\"}");
            return;
        }
        HttpURLConnection conn = null;
        boolean headersSent = false;
        try {
            String currentUrl = safeTarget;
            String referer = "https://music.163.com/";
            if ("qq".equals(platform) || currentUrl.contains("gtimg") || currentUrl.contains("qq.com")) {
                referer = "https://y.qq.com/";
            } else if ("kugou".equals(platform) || currentUrl.contains("kgimg") || currentUrl.contains("kugou")) {
                referer = "https://www.kugou.com/";
            } else if ("kuwo".equals(platform) || currentUrl.contains("kuwo.cn")) {
                referer = "https://www.kuwo.cn/";
            } else if ("audius".equals(platform) || currentUrl.contains("audius.co")) {
                referer = "";
            }

            int status = 0;
            for (int hop = 0; hop <= 5; hop++) {
                if (conn != null) conn.disconnect();
                URL parsedUrl = new URL(currentUrl);
                conn = (HttpURLConnection) parsedUrl.openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(25000);
                conn.setInstanceFollowRedirects(false);
                conn.setRequestProperty("User-Agent", DEFAULT_UA);
                if (!referer.isEmpty()) {
                    conn.setRequestProperty("Referer", referer);
                }
                if (isAudio && "GET".equals(method) && range != null && !range.isEmpty()) {
                    conn.setRequestProperty("Range", range);
                }
                status = conn.getResponseCode();
                if (status >= 300 && status < 400 && hop < 5) {
                    String loc = conn.getHeaderField("Location");
                    if (loc == null || loc.isEmpty()) break;
                    URL resolved = new URL(parsedUrl, sanitizeUrlForJava(loc));
                    String nextScheme = resolved.getProtocol();
                    if ((!"http".equalsIgnoreCase(nextScheme) && !"https".equalsIgnoreCase(nextScheme))
                        || isPrivateOrLoopbackHost(resolved.getHost())) {
                        throw new IOException("Blocked unsafe redirect host");
                    }
                    if (!resolved.getHost().equalsIgnoreCase(parsedUrl.getHost())) {
                        referer = "";
                    }
                    currentUrl = resolved.toString();
                    continue;
                }
                break;
            }

            String contentType = conn.getContentType();
            if (contentType == null || contentType.isEmpty()) {
                contentType = isAudio ? "audio/mpeg" : "image/jpeg";
            }
            long contentLength = conn.getContentLengthLong();
            Map<String, String> extra = new HashMap<>();
            if (isAudio) {
                String cr = conn.getHeaderField("Content-Range");
                String ar = conn.getHeaderField("Accept-Ranges");
                if (cr != null) extra.put("Content-Range", cr);
                extra.put("Accept-Ranges", ar != null ? ar : "bytes");
            } else {
                extra.put("Cache-Control", "public, max-age=86400");
            }

            writeHeaders(out, status, status == 206 ? "Partial Content" : "OK", contentType, contentLength, extra);
            headersSent = true;
            if (!"HEAD".equals(method)) {
                InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (in != null) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    in.close();
                }
            }
            out.flush();
        } catch (Throwable err) {
            if (!headersSent) {
                try {
                    sendJson(out, 502, "{\"error\":\"Upstream media stream failed\"}");
                } catch (Exception ignored) {}
            }
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static void sendJson(OutputStream out, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        writeHeaders(out, status, status == 200 ? "OK" : "Error", "application/json; charset=utf-8", bytes.length, null);
        out.write(bytes);
        out.flush();
    }

    private static void writeHeaders(
        OutputStream out,
        int status,
        String reason,
        String contentType,
        long contentLength,
        Map<String, String> extra
    ) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(status).append(' ').append(reason).append("\r\n");
        sb.append("Access-Control-Allow-Origin: *\r\n");
        sb.append("Access-Control-Allow-Methods: GET, POST, HEAD, OPTIONS\r\n");
        sb.append("Access-Control-Allow-Headers: Content-Type, Range, X-Aether-Session\r\n");
        sb.append("Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges\r\n");
        if (contentType != null) sb.append("Content-Type: ").append(contentType).append("\r\n");
        if (contentLength >= 0) sb.append("Content-Length: ").append(contentLength).append("\r\n");
        if (extra != null) {
            for (Map.Entry<String, String> e : extra.entrySet()) {
                sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
            }
        }
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.UTF_8));
    }
}
