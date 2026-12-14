import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Star,
  X,
} from "lucide-react";
import {
  formatIndonesianDate,
  formatTimeRangeWita,
  getWitaLiveStatus,
} from "../utils/dateFormatter.js";

const QUICK_SUGGESTIONS = [
  "Jl. Pelita",
  "Jl. Gerilya",
  "Sempaja",
  "Jl. Antasari",
  "Palaran",
];

function findOutageMatchForArea(outages, favoriteArea, nowDate) {
  const needle = favoriteArea.trim().toLowerCase();
  if (!needle || !Array.isArray(outages)) return null;

  const activeMatches = outages.filter((item) => {
    if (!item || item.status === "completed") return false;
    const areas = Array.isArray(item.areas) ? item.areas : [];
    return areas.some((area) => area.toLowerCase().includes(needle));
  });

  if (activeMatches.length === 0) return null;

  const sorted = [...activeMatches].sort((a, b) => {
    if (a.date !== b.date) return String(a.date).localeCompare(String(b.date));
    return String(a.start_time || "").localeCompare(String(b.start_time || ""));
  });

  const target = sorted[0];
  const live = getWitaLiveStatus(
    target.date,
    target.start_time,
    target.end_time,
    target.status,
    nowDate
  );

  return {
    outage: target,
    live,
    dateText: formatIndonesianDate(target.date, target.timezone),
    timeText: formatTimeRangeWita(target.start_time, target.end_time),
  };
}

export default function FavoriteAreasPanel({
  favoriteAreas,
  onAddFavoriteArea,
  onRemoveFavoriteArea,
  onFilterByArea,
  outages,
  nowDate,
  notifications,
}) {
  const [inputValue, setInputValue] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [testSent, setTestSent] = useState(false);

  const areaStatuses = useMemo(
    () =>
      favoriteAreas.map((area) => ({
        area,
        match: findOutageMatchForArea(outages, area, nowDate),
      })),
    [favoriteAreas, outages, nowDate]
  );

  const affectedFavoritesCount = useMemo(
    () => areaStatuses.filter((entry) => Boolean(entry.match)).length,
    [areaStatuses]
  );

  const isFormVisible = favoriteAreas.length === 0 || showAddForm;

  function handleSubmit(event) {
    event.preventDefault();
    const cleaned = inputValue.trim();
    if (cleaned.length < 2) {
      setFeedback("Masukkan minimal 2 huruf nama jalan atau perumahan.");
      return;
    }
    const result = onAddFavoriteArea(cleaned);
    if (result?.error) {
      setFeedback(result.error);
      return;
    }
    setInputValue("");
    setFeedback("");
    setShowAddForm(false);
  }

  async function handleToggleNotifications() {
    setFeedback("");
    if (notifications.enabled) {
      notifications.disableReminders();
      return;
    }
    const ok = await notifications.enableReminders();
    if (!ok) {
      if (!notifications.isSupported) {
        setFeedback("Browser ini belum mendukung notifikasi pengingat.");
      } else {
        setFeedback(
          "Izin notifikasi ditolak browser. Aktifkan izin notifikasi di pengaturan situs untuk menerima pengingat."
        );
      }
    }
  }

  async function handleSendTest() {
    await notifications.sendTestNotification();
    setTestSent(true);
    window.setTimeout(() => setTestSent(false), 3000);
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Wilayah pantauan favorit dan pengingat pemadaman"
      className="civic-card flex h-full flex-col justify-between rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 transition-colors sm:p-5"
    >
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Star className="h-4.5 w-4.5 fill-amber-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--pls-text)] sm:text-base">
                Wilayah Pantauan Saya
              </h2>
              <p
                className={`mt-0.5 text-xs font-medium ${
                  favoriteAreas.length > 0
                    ? affectedFavoritesCount > 0
                      ? "text-amber-800 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-400"
                    : "text-[var(--pls-text-muted)]"
                }`}
              >
                {favoriteAreas.length > 0
                  ? affectedFavoritesCount > 0
                    ? `${affectedFavoritesCount} dari ${favoriteAreas.length} lokasi masuk jadwal aktif`
                    : `${favoriteAreas.length} lokasi terpantau aman`
                  : "Simpan hingga 5 jalan/perumahan untuk pantauan & pengingat"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {favoriteAreas.length > 0 && favoriteAreas.length < 5 && (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                aria-expanded={showAddForm}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[var(--pls-text)] transition-colors hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
                <span>{showAddForm ? "Tutup" : "Tambah"}</span>
              </button>
            )}

            <button
              type="button"
              disabled={!notifications.isSupported}
              onClick={handleToggleNotifications}
              aria-pressed={notifications.enabled}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                notifications.enabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                  : "border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text)] hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
              }`}
            >
              {notifications.enabled ? (
                <BellRing className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              ) : notifications.permission === "denied" ? (
                <BellOff className="h-3.5 w-3.5 text-[var(--pls-text-subtle)]" aria-hidden="true" />
              ) : (
                <Bell className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
              )}
              <span>
                {notifications.enabled
                  ? `Pengingat (${notifications.leadMinutes} mnt)`
                  : "Aktifkan Pengingat"}
              </span>
            </button>
          </div>
        </div>

        {notifications.enabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pls-divider)] pt-2.5 text-xs">
            <div
              role="group"
              aria-label="Waktu pengingat sebelum pemadaman"
              className="flex items-center gap-1 rounded-xl bg-[var(--pls-surface-muted)] p-1"
            >
              {[30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => notifications.setLeadMinutes(mins)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    notifications.leadMinutes === mins
                      ? "bg-[var(--pls-surface)] text-[var(--pls-brand-strong)] shadow-2xs dark:text-[var(--pls-brand)]"
                      : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
                  }`}
                >
                  {mins} mnt sebelum
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSendTest}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-1 text-xs font-medium text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)]"
            >
              {testSent ? "Terkirim" : "Uji Notifikasi"}
            </button>
          </div>
        )}

        {isFormVisible && (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2 border-t border-[var(--pls-divider)] pt-3 sm:flex-row sm:items-center"
          >
            <label htmlFor="favorite-area-input" className="sr-only">
              Tambah nama jalan atau perumahan favorit
            </label>
            <input
              id="favorite-area-input"
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (feedback) setFeedback("");
              }}
              maxLength={80}
              disabled={favoriteAreas.length >= 5}
              placeholder="Tambah jalan/perumahan (mis. Jl. Pelita)..."
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3.5 py-2 text-sm text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={favoriteAreas.length >= 5}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Simpan Wilayah</span>
            </button>
          </form>
        )}

        {feedback && (
          <p role="alert" className="text-xs font-medium text-amber-800 dark:text-amber-300">
            {feedback}
          </p>
        )}
      </div>

      {areaStatuses.length > 0 ? (
        <ul className="mt-3 divide-y divide-[var(--pls-divider)] border-t border-[var(--pls-divider)]">
          {areaStatuses.map(({ area, match }) => (
            <li
              key={area}
              className="flex min-h-[54px] items-center justify-between gap-2 py-2 text-xs"
            >
              <button
                type="button"
                onClick={() => onFilterByArea?.(area)}
                title={`Saring pengumuman untuk ${area}`}
                className="min-w-0 flex-1 py-1 text-left"
              >
                <span className="flex items-center gap-2 font-semibold text-[var(--pls-text)]">
                  {match ? (
                    <ShieldAlert
                      className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{area}</span>
                </span>
                <span
                  className={`mt-0.5 block truncate pl-6 text-[11px] leading-snug ${
                    match
                      ? "font-medium text-amber-800 dark:text-amber-300"
                      : "text-[var(--pls-text-subtle)]"
                  }`}
                >
                  {match
                    ? `${match.live.badgeText} · ${match.dateText} (${match.timeText})`
                    : "Aman · Tidak ada jadwal aktif"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveFavoriteArea(area)}
                aria-label={`Hapus ${area} dari Wilayah Saya`}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--pls-text-subtle)] transition-colors hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--pls-divider)] pt-3 text-xs text-[var(--pls-text-muted)]">
          <span className="mr-1 font-medium text-[var(--pls-text-subtle)]">Tambah cepat:</span>
          {QUICK_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onAddFavoriteArea(suggestion)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[var(--pls-text)] transition-colors hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
            >
              <Plus className="h-3 w-3 text-[var(--pls-brand)]" aria-hidden="true" />
              <span>{suggestion}</span>
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}
