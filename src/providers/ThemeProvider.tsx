import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, startTransition } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "./AuthProvider";
import colors from "../constants/colors";
import { darkColors } from "../constants/darkColors";

const LEGACY_THEME_KEY = "hibbullah-theme";
const userThemeKey = (uid: string) => `hibbullah-theme:${uid}`;

type ThemeMode = "light" | "dark" | "system";

type ThemeContextValue = {
  resolvedTheme: "light" | "dark";
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isReady: boolean;
};

const ThemeContext = createContext<ThemeContextValue>({
  resolvedTheme: "light",
  themeMode: "light",
  setThemeMode: () => {},
  toggleTheme: () => {},
  isReady: false,
});

function resolveTheme(mode: ThemeMode, systemScheme: string | null): "light" | "dark" {
  if (mode === "system") {
    return systemScheme === "dark" ? "dark" : "light";
  }
  return mode;
}

function isStoredMode(v: string | null): v is ThemeMode {
  return v === "light" || v === "dark" || v === "system";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [themeMode, setThemeModeState] = useState<ThemeMode>("light");
  const [isReady, setIsReady] = useState(false);

  // Wait for auth restoration before resolving the theme. This lets the first
  // visible frame use the signed-in user's saved preference instead of flashing
  // the device default and switching a moment later.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const loadStoredTheme = async () => {
      try {
        const [legacyStored, accountStored] = await Promise.all([
          AsyncStorage.getItem(LEGACY_THEME_KEY),
          userId ? AsyncStorage.getItem(userThemeKey(userId)) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const stored = isStoredMode(accountStored)
          ? accountStored
          : isStoredMode(legacyStored)
            ? legacyStored
            : "light";
        setThemeModeState(stored);
      } catch {
        if (!cancelled) setThemeModeState("light");
      } finally {
        if (!cancelled) setIsReady(true);
      }
    };

    // The splash gate is only for initial startup. A later account switch
    // may update the theme, but must not unmount the active app tree.
    void loadStoredTheme();
    return () => { cancelled = true; };
  }, [authLoading, userId]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    // Keep the control responsive; theme-wide repaint is scheduled as a transition.
    startTransition(() => setThemeModeState(mode));
    // Persist the account preference and keep the legacy device fallback in sync.
    if (userId) {
      AsyncStorage.setItem(userThemeKey(userId), mode).catch(() => {});
    }
    AsyncStorage.setItem(LEGACY_THEME_KEY, mode).catch(() => {});
  }, [userId]);

  const resolved = resolveTheme(themeMode, systemScheme);

  const toggleTheme = useCallback(() => {
    const next = resolved === "light" ? "dark" : "light";
    setThemeMode(next);
  }, [resolved, setThemeMode]);

  const value = useMemo<ThemeContextValue>(() => ({
    resolvedTheme: resolved,
    themeMode,
    setThemeMode,
    toggleTheme,
    isReady,
  }), [resolved, themeMode, setThemeMode, toggleTheme, isReady]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemeColors() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark" ? darkColors : colors;
}
