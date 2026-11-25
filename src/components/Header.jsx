import { useRef } from "react";
import { motion } from "motion/react";
import { History, MapPin, Radio } from "lucide-react";
import { PlnEmblemIcon } from "./PlnIcons.jsx";
import PWAInstallButton from "./PWAInstallButton.jsx";

const TRIPLE_TAP_WINDOW_MS = 1500;

export default function Header({
  activeView = "pantauan",
  onChangeView,
  onOpenInputModal,
  onOpenVerificationModal,
  onJumpToMap,
}) {
  const tapTimestampsRef = useRef([]);

  function handleLogoIconTap() {
    const now = Date.now();
    const recentTaps = tapTimestampsRef.current.filter(
      (timestamp) => now - timestamp <= TRIPLE_TAP_WINDOW_MS
    );
    recentTaps.push(now);

    if (recentTaps.length >= 3) {
      tapTimestampsRef.current = [];
      onOpenInputModal?.();
      return;
    }

    tapTimestampsRef.current = recentTaps;
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/85 bg-white/95 shadow-[0_2px_12px_rgba(15,23,42,0.04)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Zona 1: Brand / Logo (Triple-tap pada ikon membuka panel pengelola) */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={handleLogoIconTap}
            aria-label="Ikon Pantau Listrik Samarinda"
            className="flex h-9 w-9 shrink-0 touch-manipulation select-none items-center justify-center rounded-xl shadow-xs ring-1 ring-cyan-900/10 transition-transform active:scale-95"
          >
            <PlnEmblemIcon className="h-9 w-9" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight whitespace-nowrap text-slate-900 sm:text-[17px]">
              Pantau Listrik Samarinda
            </h1>
            <p className="hidden truncate text-[11px] font-medium text-slate-500 sm:block">
              Jadwal Pemadaman PLN &amp; Verifikasi Warga (WITA)
            </p>
          </div>
        </div>

        {/* Zona 2: Navigasi tampilan utama pada desktop */}
        {onChangeView && (
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => onChangeView("pantauan")}
              aria-current={activeView === "pantauan" ? "page" : undefined}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeView === "pantauan"
                  ? "bg-white text-[#006B80] shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Pantauan &amp; Peta</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeView("riwayat")}
              aria-current={activeView === "riwayat" ? "page" : undefined}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeView === "riwayat"
                  ? "bg-white text-[#006B80] shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Riwayat 30 Hari</span>
            </button>
          </nav>
        )}

        {/* Zona 3: Aksi cepat pengguna */}
        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton />

          {onOpenVerificationModal && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOpenVerificationModal(null)}
              className="hidden min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005B6E] hover:to-[#007A91] sm:inline-flex"
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Konfirmasi Listrik</span>
            </motion.button>
          )}

          {activeView === "pantauan" && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onJumpToMap}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/90 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-cyan-950 transition-colors hover:bg-cyan-100 lg:hidden"
            >
              <MapPin className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
              <span>Peta</span>
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
}
