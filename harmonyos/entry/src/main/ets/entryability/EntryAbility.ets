import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

const TAG = 'AetherPulseAbility';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, TAG, 'Aether Pulse HarmonyOS NEXT Ability onCreate');
  }

  private applyDarkEdgeToEdge(win: window.Window): void {
    try {
      win.setWindowLayoutFullScreen(true);
      win.setWindowBackgroundColor('#060914');
      win.setWindowSystemBarProperties({
        statusBarColor: '#00000000',
        navigationBarColor: '#00000000',
        statusBarContentColor: '#FFFFFF',
        navigationBarContentColor: '#FFFFFF',
      });
      const topArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const bottomArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
      AppStorage.setOrCreate('topSafeInsetPx', topArea.topRect.height);
      AppStorage.setOrCreate('bottomSafeInsetPx', bottomArea.bottomRect.height);
      win.on('avoidAreaChange', (data) => {
        if (data.type === window.AvoidAreaType.TYPE_SYSTEM) {
          AppStorage.setOrCreate('topSafeInsetPx', data.area.topRect.height);
        } else if (data.type === window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR) {
          AppStorage.setOrCreate('bottomSafeInsetPx', data.area.bottomRect.height);
        }
      });
    } catch (e) {
      hilog.warn(0x0000, TAG, 'Window full-screen setup warning: %{public}s', JSON.stringify(e));
    }
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    let contentLoaded = false;
    const loadMainContent = (win?: window.Window): void => {
      if (contentLoaded) return;
      contentLoaded = true;
      windowStage.loadContent('pages/Index', (loadErr) => {
        if (loadErr.code) {
          hilog.error(0x0000, TAG, 'Failed to load Index page: %{public}s', JSON.stringify(loadErr));
          return;
        }
        // Re-apply dark window background after root content attaches to avoid white flash on API 12+
        try {
          win?.setWindowBackgroundColor('#060914');
        } catch (e) {
          hilog.warn(0x0000, TAG, 'Post-load background set warning: %{public}s', JSON.stringify(e));
        }
      });
    };

    windowStage.getMainWindow((err, win) => {
      if (!err && win) {
        this.applyDarkEdgeToEdge(win);
        loadMainContent(win);
      } else {
        loadMainContent();
      }
    });
  }
}
