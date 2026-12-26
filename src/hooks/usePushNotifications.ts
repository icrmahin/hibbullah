import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { router } from "expo-router";
import { useAuth } from "./useAuth";
import { registerPushToken } from "../lib/pushNotifications";
import { useLastNotificationResponse } from "../lib/notificationsModule";

/** A notification's `referenceId` is an order id or nothing — never a path fragment. */
const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The whole device-push surface, mounted once from the root layout.
 * Registration is retried whenever the app returns to the foreground so transient
 * network/auth failures do not permanently leave a signed-in device unregistered.
 */
export function usePushNotifications(): void {
  const { user, isAdmin } = useAuth();
  const userId = user?.id;
  const handledNotification = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    let registering = false;
    let disposed = false;

    const register = () => {
      if (disposed || registering) return;
      registering = true;
      registerPushToken(userId)
        .catch((err) => {
          console.warn("[push] could not register this device:", err instanceof Error ? err.message : err);
        })
        .finally(() => {
          registering = false;
        });
    };

    register();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") register();
    });

    return () => {
      disposed = true;
      subscription.remove();
    };
  }, [userId]);

  // A notification tap opens the exact order when it carries a valid order id.
  const lastResponse = useLastNotificationResponse();

  useEffect(() => {
    if (!lastResponse || !userId) return;
    const notificationId = lastResponse.notification.request.identifier;
    if (handledNotification.current === notificationId) return;
    handledNotification.current = notificationId;

    const data = lastResponse.notification.request.content.data as { referenceId?: unknown } | null | undefined;
    const referenceId =
      typeof data?.referenceId === "string" && ORDER_ID.test(data.referenceId) ? data.referenceId : null;

    if (referenceId) {
      router.push((isAdmin ? `/(admin)/orders/${referenceId}` : `/(customer)/order/${referenceId}`) as never);
    } else if (isAdmin) {
      router.push("/(admin)/products" as never);
    } else {
      router.push("/(customer)/account/notifications" as never);
    }
  }, [lastResponse, userId, isAdmin]);
}
