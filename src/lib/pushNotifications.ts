import * as Device from "expo-device";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { supabase } from "./supabase";
import { notificationsModule as Notifications } from "./notificationsModule";

export const ANDROID_NOTIFICATION_CHANNEL_ID = "hibbullah-updates-v2";

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Use a new channel ID rather than trying to upgrade the old "default" channel:
 * Android preserves a channel's original importance after it has been created.
 */
async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || !Notifications) return;
  await Notifications.setNotificationChannelAsync(ANDROID_NOTIFICATION_CHANNEL_ID, {
    name: "Hibbullah updates",
    description: "Order updates and important account notifications",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    showBadge: true,
  });
}

/** Register this physical Android device for the currently signed-in account. */
export async function registerPushToken(userId: string): Promise<void> {
  if (Platform.OS !== "android" || !Notifications || !Device.isDevice) return;

  await ensureNotificationChannel();

  const current = await Notifications.getPermissionsAsync();
  const permission =
    current.status === "granted" ? current : await Notifications.requestPermissionsAsync();

  if (permission.status !== "granted") {
    console.warn("[push] notification permission is not granted");
    return;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

  if (!projectId) {
    throw new Error("Expo projectId is missing; cannot create an Expo push token");
  }

  const response = await Notifications.getExpoPushTokenAsync({ projectId });
  if (!response.data) {
    throw new Error("Expo returned an empty push token");
  }

  const { error } = await supabase.from("push_tokens").upsert(
    {
      user_id: userId,
      expo_push_token: response.data,
      platform: "android",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,expo_push_token" },
  );

  if (error) throw error;
}

export async function removePushTokens(userId: string): Promise<void> {
  const { error } = await supabase.from("push_tokens").delete().eq("user_id", userId);
  if (error) throw error;
}
