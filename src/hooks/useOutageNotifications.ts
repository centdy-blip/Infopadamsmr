import { useCallback, useEffect, useState } from "react";
import {
  formatDotTime,
  getTimeHours,
  getWitaClockInfo,
} from "../utils/dateFormatter.js";

const PREFS_KEY = "pls_reminder_prefs_v1";
const SENT_KEY = "pls_notified_outage_ids_v1";

function loadPrefs() {
  if (typeof window === "undefined") {
    return { enabled: false, leadMinutes: 30 };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { enabled: false, leadMinutes: 30 };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      leadMinutes: Number(parsed?.leadMinutes) === 60 ? 60 : 30,
    };
  } catch {
    return { enabled: false, leadMinutes: 30 };
  }
}

function loadSentIds(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SENT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, number>)
      : {};
  } catch {
    return {};
  }
}

function saveSentIds(map: Record<string, number>) {
  if (typeof window === "undefined") return;
  try {
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    for (const [key, ts] of Object.entries(map)) {
      if (Number(ts) > cutoff) pruned[key] = Number(ts);
    }
    window.localStorage.setItem(SENT_KEY, JSON.stringify(pruned));
  } catch {
    // Abaikan jika localStorage penuh
  }
}

async function dispatchBrowserNotification(title: string, body: string, tag: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          tag,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
        });
        return;
      }
    }
    new Notification(title, {
      body,
      tag,
      icon: "/pwa-192x192.png",
    });
  } catch {
    // Abaikan jika browser memblokir konstruktor Notification langsung
  }
}

export function useOutageNotifications(
  outages: Array<{
    id: string;
    title?: string;
    status?: string;
    category?: string;
    date?: string;
    start_time?: string;
    end_time?: string;
    areas?: string[];
  }>,
  favoriteAreas: string[],
  nowDate: Date
) {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    () => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        return "unsupported";
      }
      return Notification.permission;
    }
  );

  const updatePrefs = useCallback(
    (next: { enabled: boolean; leadMinutes: number }) => {
      setPrefs(next);
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // Abaikan
      }
    },
    []
  );

  const enableReminders = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermission("unsupported");
      return false;
    }

    let currentPerm = Notification.permission;
    if (currentPerm === "default") {
      currentPerm = await Notification.requestPermission();
    }
    setPermission(currentPerm);

    if (currentPerm === "granted") {
      updatePrefs({ ...prefs, enabled: true });
      return true;
    }

    updatePrefs({ ...prefs, enabled: false });
    return false;
  }, [prefs, updatePrefs]);

  const disableReminders = useCallback(() => {
    updatePrefs({ ...prefs, enabled: false });
  }, [prefs, updatePrefs]);

  const setLeadMinutes = useCallback(
    (minutes: number) => {
      updatePrefs({ ...prefs, leadMinutes: minutes === 60 ? 60 : 30 });
    },
    [prefs, updatePrefs]
  );

  const sendTestNotification = useCallback(async () => {
    await dispatchBrowserNotification(
      "Pengingat Pantau Listrik Samarinda Aktif",
      `Anda akan diingatkan ${prefs.leadMinutes} menit sebelum jadwal pemadaman di lokasi pantauan Anda dimulai.`,
      "pls-test-reminder"
    );
  }, [prefs.leadMinutes]);

  useEffect(() => {
    if (!prefs.enabled || permission !== "granted" || !Array.isArray(outages)) {
      return;
    }

    const clock = getWitaClockInfo(nowDate);
    const [ty, tm, td] = clock.dateIso.split("-").map(Number);
    const todayUtc = Date.UTC(ty, tm - 1, td);
    const sentMap = loadSentIds();
    let changed = false;

    const normalizedFavorites = favoriteAreas
      .map((f) => f.trim().toLowerCase())
      .filter(Boolean);

    for (const outage of outages) {
      if (outage.status === "completed") continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(outage.date || "")) continue;

      const areas = Array.isArray(outage.areas) ? outage.areas : [];
      const matchedFavs =
        normalizedFavorites.length > 0
          ? areas.filter((area) =>
              normalizedFavorites.some((fav) =>
                area.toLowerCase().includes(fav)
              )
            )
          : [];

      const [oy, om, od] = outage.date!.split("-").map(Number);
      const targetUtc = Date.UTC(oy, om - 1, od);
      const dayDiff = Math.round((targetUtc - todayUtc) / 86_400_000);
      if (dayDiff < 0 || dayDiff > 1) continue;

      // Notifikasi langsung untuk gangguan mendadak / laporan warga di wilayah pantauan hari ini
      const isUrgentToday =
        dayDiff === 0 &&
        (outage.status === "citizen_report" || outage.category === "emergency") &&
        matchedFavs.length > 0;

      if (isUrgentToday) {
        const urgentKey = `urgent:${outage.id}:${outage.date}`;
        if (!sentMap[urgentKey]) {
          sentMap[urgentKey] = Date.now();
          changed = true;
          dispatchBrowserNotification(
            "Info Pemadaman Darurat / Warga di Lokasi Anda",
            `${matchedFavs.slice(0, 2).join(", ")} · ${outage.title || "Laporan gangguan aktif"} (${formatDotTime(outage.start_time)}–${formatDotTime(outage.end_time)} WITA)`,
            urgentKey
          );
        }
      }

      const startMinutes = Math.round(getTimeHours(outage.start_time) * 60);
      const minutesUntilStart =
        dayDiff * 1440 + startMinutes - clock.minutesOfDay;

      if (minutesUntilStart <= 0 || minutesUntilStart > prefs.leadMinutes) {
        continue;
      }

      if (normalizedFavorites.length > 0 && matchedFavs.length === 0) {
        continue;
      }

      const dedupKey = `${outage.id}:${outage.date}:${outage.start_time}`;
      if (sentMap[dedupKey]) continue;

      sentMap[dedupKey] = Date.now();
      changed = true;

      const targetDesc =
        matchedFavs.length > 0
          ? matchedFavs.slice(0, 2).join(", ")
          : `${areas.length} wilayah terdampak`;

      dispatchBrowserNotification(
        `Pengingat Pemadaman (±${Math.max(1, Math.round(minutesUntilStart))} menit lagi)`,
        `${targetDesc} · Pukul ${formatDotTime(outage.start_time)}–${formatDotTime(outage.end_time)} WITA`,
        dedupKey
      );
    }

    if (changed) {
      saveSentIds(sentMap);
    }
  }, [outages, favoriteAreas, nowDate, prefs.enabled, prefs.leadMinutes, permission]);

  return {
    isSupported: permission !== "unsupported",
    permission,
    enabled: prefs.enabled && permission === "granted",
    leadMinutes: prefs.leadMinutes,
    enableReminders,
    disableReminders,
    setLeadMinutes,
    sendTestNotification,
  };
}
