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
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5 sm:items-center">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200/80">
            <Star className="h-4 w-4 fill-amber-400 text-amber-600" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-bold text-slate-900">
                Wilayah Pantauan Saya
              </h2>
              {favoriteAreas.length > 0 ? (
                <span
                  className={`text-xs font-semibold ${
                    affectedFavoritesCount > 0
                      ? "text-amber-800"
                      : "text-emerald-700"
                  }`}
                >
                  ·{" "}
                  {affectedFavoritesCount > 0
                    ? `${affectedFavoritesCount} lokasi masuk jadwal aktif`
                    : `${favoriteAreas.length} lokasi terpantau aman`}
                </span>
              ) : (
                <span className="text-xs text-slate-500">
                  · Simpan hingga 5 jalan/perumahan untuk cek status &amp; pengingat cepat
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Kontrol Pengingat Notifikasi PWA + Tombol Tambah Ringkas */}
        <div className="flex flex-wrap items-center gap-2">
          {favoriteAreas.length > 0 && favoriteAreas.length < 5 && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              aria-expanded={showAddForm}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50/60"
            >
              <Plus className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
              <span>{showAddForm ? "Tutup" : "Tambah Wilayah"}</span>
            </button>
          )}

          {notifications.enabled && (
            <div
              role="group"
              aria-label="Waktu pengingat sebelum pemadaman"
              className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs"
            >
              {[30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => notifications.setLeadMinutes(mins)}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    notifications.leadMinutes === mins
                      ? "bg-white text-[#005B6E] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {mins} mnt
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={!notifications.isSupported}
            onClick={handleToggleNotifications}
            aria-pressed={notifications.enabled}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              notifications.enabled
                ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                : "border-slate-200 bg-white text-slate-800 hover:border-cyan-200 hover:bg-cyan-50/60"
            }`}
          >
            {notifications.enabled ? (
              <BellRing
                className="h-3.5 w-3.5 text-emerald-700"
                aria-hidden="true"
              />
            ) : notifications.permission === "denied" ? (
              <BellOff
                className="h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
            ) : (
              <Bell className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
            )}
            <span>
              {notifications.enabled
                ? `Pengingat Aktif (${notifications.leadMinutes} mnt)`
                : "Aktifkan Pengingat"}
            </span>
          </button>

          {notifications.enabled && (
            <button
              type="button"
              onClick={handleSendTest}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
            >
              <span>{testSent ? "Terkirim" : "Uji Notifikasi"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Form tambah lokasi favorit */}
      {isFormVisible && (
        <form
          onSubmit={handleSubmit}
          className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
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
              placeholder="Tambah jalan/perumahan favorit Anda (mis. Jl. Pelita, Sempaja)..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={favoriteAreas.length >= 5}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Wilayah</span>
          </button>
        </form>
      )}

      {feedback && (
        <p role="alert" className="mt-2 text-xs font-medium text-amber-800">
          {feedback}
        </p>
      )}

      {/* Daftar wilayah favorit atau saran cepat */}
      {areaStatuses.length > 0 ? (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {areaStatuses.map(({ area, match }) => (
            <li
              key={area}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                match
                  ? "border-amber-200 bg-amber-50/70"
                  : "border-emerald-200/80 bg-emerald-50/45"
              }`}
            >
              <button
                type="button"
                onClick={() => onFilterByArea?.(area)}
                title={`Saring pengumuman untuk ${area}`}
                className="min-w-0 flex-1 py-0.5 text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                  {match ? (
                    <ShieldAlert
                      className="h-3.5 w-3.5 shrink-0 text-amber-600"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{area}</span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] leading-snug text-slate-600">
                  {match
                    ? `${match.live.badgeText} · ${match.dateText} (${match.timeText})`
                    : "Aman · Tidak ada jadwal aktif"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveFavoriteArea(area)}
                aria-label={`Hapus ${area} dari Wilayah Saya`}
                className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <span className="mr-1 font-medium text-slate-500">Contoh cepat:</span>
          {QUICK_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onAddFavoriteArea(suggestion)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50/70 hover:text-cyan-950"
            >
              <Plus className="h-3 w-3 text-[#007A91]" aria-hidden="true" />
              <span>{suggestion}</span>
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}
