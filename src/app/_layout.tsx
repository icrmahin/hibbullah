import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "@expo-google-fonts/sora";
import { useFonts as usePJSFonts } from "@expo-google-fonts/plus-jakarta-sans";
import * as SplashScreen from "expo-splash-screen";
import { AppProviders } from "../providers/AppProviders";
import AppErrorBoundary from "../components/common/ErrorBoundary";
import UpdateBanner from "../components/common/UpdateBanner";
import { useTheme, useThemeColors } from "../providers/ThemeProvider";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { useAppUpdates } from "../hooks/useAppUpdates";

SplashScreen.preventAutoHideAsync();

function SplashGate({ children, fontsReady }: { children: React.ReactNode; fontsReady: boolean }) {
  const { isReady: themeReady } = useTheme();

  useEffect(() => {
    if (fontsReady && themeReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsReady, themeReady]);

  if (!fontsReady || !themeReady) return null;
  return <>{children}</>;
}

function ThemedStatusBar() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />;
}

function ThemedRootView({ children }: { children: React.ReactNode }) {
  const colors = useThemeColors();
  return <View style={{ flex: 1, backgroundColor: colors.background }}>{children}</View>;
}

/**
 * Renders nothing. It exists so device-push registration and tap-routing live in one
 * place at the top of the tree, inside AppProviders (the hook reads the auth session to
 * know which account this phone currently belongs to) and alongside the Stack (so a
 * notification tap can navigate the moment it is observed).
 */
function PushNotificationsHost() {
  usePushNotifications();
  return null;
}

/**
 * Renders nothing until an OTA update has finished downloading in the
 * background. Same host pattern as PushNotificationsHost: lives at the top
 * of the tree, inside AppProviders (the banner reads the theme).
 */
function UpdateBannerHost() {
  const { updateReady, dismiss } = useAppUpdates();
  if (!updateReady) return null;
  return <UpdateBanner onDismiss={dismiss} />;
}

export default function RootLayout() {
  const [soraLoaded] = useFonts({
    Sora_400Regular: require("@expo-google-fonts/sora/400Regular/Sora_400Regular.ttf"),
    Sora_500Medium: require("@expo-google-fonts/sora/500Medium/Sora_500Medium.ttf"),
    Sora_600SemiBold: require("@expo-google-fonts/sora/600SemiBold/Sora_600SemiBold.ttf"),
    Sora_700Bold: require("@expo-google-fonts/sora/700Bold/Sora_700Bold.ttf"),
  });

  const [pjsLoaded] = usePJSFonts({
    PlusJakartaSans_400Regular: require("@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf"),
    PlusJakartaSans_500Medium: require("@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf"),
    PlusJakartaSans_600SemiBold: require("@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"),
    PlusJakartaSans_700Bold: require("@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"),
  });

  if (!soraLoaded || !pjsLoaded) return null;

  return (
    <SafeAreaProvider>
      <AppProviders>
        <SplashGate fontsReady={soraLoaded && pjsLoaded}>
          <ThemedStatusBar />
          <PushNotificationsHost />
          <ThemedRootView>
            <UpdateBannerHost />
            {/* Inside AppProviders so the fallback can read the theme, and around the
                Stack so a throw in any screen shows this instead of ending the process. */}
            <AppErrorBoundary>
              <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom" }} />
            </AppErrorBoundary>
          </ThemedRootView>
        </SplashGate>
      </AppProviders>
    </SafeAreaProvider>
  );
}