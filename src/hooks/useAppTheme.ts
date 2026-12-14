import { useCallback, useEffect, useMemo, useState } from "react";
import { getWitaClockInfo } from "../utils/dateFormatter.js";

export type ThemeModeId = "pln-day" | "pln-night" | "pln-volt" | "pln-auto";
export type ResolvedThemeId = "pln-day" | "pln-night" | "pln-volt";

export interface ThemeOption {
  id: ThemeModeId;
  label: string;
  shortLabel: string;
  description: string;
  swatches: [string, string, string];
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "pln-day",
    label: "PLN Cerah",
    shortLabel: "Cerah",
    description: "Biru toska khas PLN Mobile & kuning listrik terang",
    swatches: ["#F0F7F9", "#00859E", "#FACC15"],
  },
  {
    id: "pln-night",
    label: "PLN Malam",
    shortLabel: "Malam",
    description: "Mode gelap nyaman di malam hari dengan aksen cyan neon-halus",
    swatches: ["#071318", "#0EA5C6", "#FACC15"],
  },
  {
    id: "pln-volt",
    label: "PLN Energi",
    shortLabel: "Energi",
    description: "Kontras tinggi kuning petir PLN & biru petrol tegas",
    swatches: ["#F7F7F1", "#005E73", "#EAB308"],
  },
  {
    id: "pln-auto",
    label: "Otomatis WITA",
    shortLabel: "Otomatis",
    description: "Berubah otomatis antara PLN Cerah (06–18) & Malam (18–06 WITA)",
    swatches: ["#007A91", "#FACC15", "#091820"],
  },
];

const THEME_STORAGE_KEY = "pls_app_theme_v1";

const THEME_META_COLORS: Record<ResolvedThemeId, string> = {
  "pln-day": "#007A91",
  "pln-night": "#071318",
  "pln-volt": "#0B252E",
};

function loadSavedTheme(): ThemeModeId {
  if (typeof window === "undefined") return "pln-day";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (
      raw === "pln-day" ||
      raw === "pln-night" ||
      raw === "pln-volt" ||
      raw === "pln-auto"
    ) {
      return raw;
    }
    return "pln-day";
  } catch {
    return "pln-day";
  }
}

export function resolveEffectiveTheme(
  mode: ThemeModeId,
  nowDate: Date = new Date()
): ResolvedThemeId {
  if (mode !== "pln-auto") return mode;
  const clock = getWitaClockInfo(nowDate);
  const hour = Math.floor(clock.minutesOfDay / 60);
  return hour >= 6 && hour < 18 ? "pln-day" : "pln-night";
}

export function useAppTheme(nowDate: Date = new Date()) {
  const [themeMode, setThemeModeState] = useState<ThemeModeId>(loadSavedTheme);

  const resolvedTheme = useMemo(
    () => resolveEffectiveTheme(themeMode, nowDate),
    [themeMode, nowDate]
  );

  const isDark = resolvedTheme === "pln-night";

  const setThemeMode = useCallback((nextMode: ThemeModeId) => {
    setThemeModeState(nextMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    } catch {
      // Abaikan jika penyimpanan lokal tidak tersedia
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.setAttribute("data-theme", resolvedTheme);
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", THEME_META_COLORS[resolvedTheme]);
    }
  }, [resolvedTheme, isDark]);

  return {
    themeMode,
    resolvedTheme,
    isDark,
    setThemeMode,
    options: THEME_OPTIONS,
  };
}
