import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

const TAG = 'AetherPulseAbility';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, TAG, 'Aether Pulse HarmonyOS NEXT Ability onCreate');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.getMainWindow((err, win) => {
      if (!err && win) {
        try {
          win.setWindowLayoutFullScreen(true);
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
        } catch (e) {
          hilog.warn(0x0000, TAG, 'Window full-screen setup warning: %{public}s', JSON.stringify(e));
        }
      }
    });

    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(0x0000, TAG, 'Failed to load Index page: %{public}s', JSON.stringify(err));
      }
    });
  }
}
