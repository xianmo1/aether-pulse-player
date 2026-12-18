import SwiftUI
import Foundation
import Combine
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @State private var isImmersiveLandscape = false

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
                .statusBarHidden(isImmersiveLandscape)
                .persistentSystemOverlays(isImmersiveLandscape ? .hidden : .automatic)
                .onReceive(NotificationCenter.default.publisher(for: AetherIOSController.immersiveDidChangeNotification)) { note in
                    if let active = note.object as? Bool {
                        isImmersiveLandscape = active
                    }
                }
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
