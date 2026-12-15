import { webview } from '@kit.ArkWeb';

@Entry
@Component
struct Index {
  private webController: webview.WebviewController = new webview.WebviewController();
  @StorageLink('topSafeInsetPx') topSafeInsetPx: number = 0;
  @StorageLink('bottomSafeInsetPx') bottomSafeInsetPx: number = 0;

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
        .onPageBegin(() => {
          try {
            const topVp = Math.round(px2vp(this.topSafeInsetPx));
            const bottomVp = Math.round(px2vp(this.bottomSafeInsetPx));
            this.webController.runJavaScript(
              `window.__AETHER_HARMONY__ = true; document.documentElement.style.setProperty('--harmony-inset-top', '${topVp}px'); document.documentElement.style.setProperty('--harmony-inset-bottom', '${bottomVp}px');`
            );
          } catch {
            // ignore before document ready
          }
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#060914')
  }
}
