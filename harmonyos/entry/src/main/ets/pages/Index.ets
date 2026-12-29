import { webview } from '@kit.ArkWeb';
import { http } from '@kit.NetworkKit';
import { util } from '@kit.ArkTS';
import { common } from '@kit.AbilityKit';

interface NativeHttpReq {
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string | null;
  binary?: boolean;
  timeoutMs?: number;
}

const ALLOWED_SUFFIXES = [
  '163.com', '126.net', 'qq.com', 'gtimg.cn', 'qlogo.cn',
  'kugou.com', 'kugou.net', 'kgimg.com',
  'kuwo.cn', 'audius.co',
  'github.com', 'githubusercontent.com', 'github.io',
  'gh-proxy.org', 'gh-proxy.com', 'ghproxy.net', 'ghfast.top', 'gh.ddlc.top',
];

function isAllowedHost(rawUrl: string): boolean {
  const lanMatch = rawUrl.match(/^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(?::\d+)?\/sync\/[a-f0-9]{32}(?:\?.*)?$/i);
  if (lanMatch) return true;
  const m = rawUrl.match(/^https?:\/\/([^/:?#]+)/i);
  if (!m) return false;
  const host = m[1].toLowerCase();
  return ALLOWED_SUFFIXES.some((s) => host === s || host.endsWith('.' + s));
}

class HarmonyHttpBridge {
  private ctxProvider: () => common.UIAbilityContext | null;

  constructor(ctxProvider: () => common.UIAbilityContext | null) {
    this.ctxProvider = ctxProvider;
  }

  openExternal(rawUrl: string): boolean {
    try {
      const clean = String(rawUrl || '').trim();
      if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
        return false;
      }
      const ctx = this.ctxProvider();
      if (ctx && ctx.startAbility) {
        ctx.startAbility({
          action: 'ohos.want.action.viewData',
          entities: ['entity.system.browsable'],
          uri: clean,
        }).catch(() => {});
        return true;
      }
    } catch {
      // ignore if system browser unavailable
    }
    return false;
  }

  async request(reqJson: string): Promise<string> {
    const client = http.createHttp();
    try {
      const req = JSON.parse(reqJson) as NativeHttpReq;
      const targetUrl = String(req.url || '').trim().replace(/ /g, '%20');
      if (!isAllowedHost(targetUrl)) {
        return JSON.stringify({ error: 'Disallowed upstream host' });
      }
      const methodMap: Record<string, http.RequestMethod> = {
        GET: http.RequestMethod.GET,
        HEAD: http.RequestMethod.HEAD,
        POST: http.RequestMethod.POST,
        PUT: http.RequestMethod.PUT,
        DELETE: http.RequestMethod.DELETE,
      };
      const method = methodMap[String(req.method || 'GET').toUpperCase()] ?? http.RequestMethod.GET;
      const timeout = Math.max(3000, Math.min(70000, Number(req.timeoutMs || 12000)));
      const resp = await client.request(targetUrl, {
        method,
        header: req.headers || {},
        extraData: req.body ?? undefined,
        expectDataType: req.binary ? http.HttpDataType.ARRAY_BUFFER : http.HttpDataType.STRING,
        connectTimeout: timeout,
        readTimeout: timeout,
      });

      const hdrObj = (resp.header || {}) as Record<string, Object>;
      const respHeaders: Record<string, string> = {};
      const setCookies: string[] = [];
      for (const k of Object.keys(hdrObj)) {
        const lk = k.toLowerCase();
        const val = hdrObj[k];
        if (lk === 'set-cookie') {
          if (Array.isArray(val)) {
            for (const item of val) setCookies.push(String(item));
          } else if (val !== undefined) {
            setCookies.push(String(val));
          }
        } else if (val !== undefined) {
          respHeaders[lk] = String(val);
        }
      }

      if (req.binary) {
        const ab = resp.result as ArrayBuffer;
        const b64Helper = new util.Base64Helper();
        const b64 = b64Helper.encodeToStringSync(new Uint8Array(ab));
        return JSON.stringify({ status: resp.responseCode, headers: respHeaders, setCookies, text: '', base64: b64 });
      }
      return JSON.stringify({
        status: resp.responseCode,
        headers: respHeaders,
        setCookies,
        text: String(resp.result || ''),
        base64: '',
      });
    } catch (err) {
      return JSON.stringify({ error: String(err) });
    } finally {
      client.destroy();
    }
  }
}

@Entry
@Component
struct Index {
  private webController: webview.WebviewController = new webview.WebviewController();
  private httpBridge: HarmonyHttpBridge = new HarmonyHttpBridge(() => {
    try {
      return getContext(this) as common.UIAbilityContext;
    } catch {
      return null;
    }
  });
  @StorageLink('topSafeInsetPx') @Watch('onSafeInsetChange') topSafeInsetPx: number = 0;
  @StorageLink('bottomSafeInsetPx') @Watch('onSafeInsetChange') bottomSafeInsetPx: number = 0;

  onSafeInsetChange(): void {
    this.injectSafeInsets();
  }

  onBackPress(): boolean {
    try {
      this.webController.runJavaScript(
        '(function(){ return Boolean(window.__aetherHandleBack && window.__aetherHandleBack()); })()'
      );
    } catch {
      // ignore if page not ready
    }
    return false;
  }

  private injectSafeInsets(): void {
    try {
      const topVp = Math.round(px2vp(this.topSafeInsetPx));
      const bottomVp = Math.round(px2vp(this.bottomSafeInsetPx));
      this.webController.runJavaScript(
        `window.__AETHER_HARMONY__ = true; document.documentElement.style.setProperty('--harmony-inset-top', '${topVp}px'); document.documentElement.style.setProperty('--harmony-inset-bottom', '${bottomVp}px');`
      );
    } catch {
      // ignore before document ready
    }
  }

  build() {
    Column() {
      Web({
        src: $rawfile('public/index.html'),
        controller: this.webController,
      })
        .width('100%')
        .height('100%')
        .backgroundColor('#060914')
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(true)
        .databaseAccess(true)
        .mixedMode(MixedMode.All)
        .mediaPlayGestureAccess(false)
        .overScrollMode(OverScrollMode.NEVER)
        .javaScriptProxy({
          object: this.httpBridge,
          name: '__AetherHarmonyHttp',
          methodList: ['request', 'openExternal'],
          controller: this.webController,
        })
        .onPageBegin(() => {
          this.injectSafeInsets();
        })
        .onPageEnd(() => {
          this.injectSafeInsets();
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#060914')
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }
}
