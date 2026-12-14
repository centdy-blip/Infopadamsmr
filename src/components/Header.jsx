import { useRef } from "react";
import { motion } from "motion/react";
import { Radio, ShieldCheck } from "lucide-react";
import { PlnEmblemIcon } from "./PlnIcons.jsx";
import PWAInstallButton from "./PWAInstallButton.jsx";

const TRIPLE_TAP_WINDOW_MS = 1500;

export default function Header({
  onOpenAdminPortal,
  onOpenVerificationModal,
  onNavigateSection,
  activeMobileTab = "schedule",
  isAdmin = false,
  isAdminView = false,
  pendingVerificationsCount = 0,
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
      onOpenAdminPortal?.();
      return;
    }

    tapTimestampsRef.current = recentTaps;
  }

  const desktopLinks = [
    { id: "schedule", label: "Jadwal Aktif", targetId: "jadwal-utama" },
    { id: "map", label: "Peta Satelit", targetId: "peta-samarinda" },
    { id: "tools", label: "Cek Lokasi", targetId: "cek-lokasi" },
    { id: "guide", label: "Panduan Siaga", targetId: "panduan-siaga" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--pls-border)] bg-[var(--pls-header-bg)] backdrop-blur-xl transition-colors">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-3.5 sm:h-16 sm:px-6 lg:gap-8">
        {/* Zona 1: Brand tunggal (triple-tap ikon untuk masuk Portal Admin) */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={handleLogoIconTap}
            aria-label="Ikon Pantau Listrik Samarinda"
            className="flex h-9 w-9 shrink-0 touch-manipulation select-none items-center justify-center rounded-xl ring-1 ring-cyan-900/15 transition-transform active:scale-95 dark:ring-cyan-300/20"
          >
            <PlnEmblemIcon className="h-9 w-9" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection?.("schedule", "jadwal-utama")}
            className="font-display truncate text-left text-[15px] font-bold tracking-tight whitespace-nowrap text-[var(--pls-text)] sm:text-[17px]"
          >
            Pantau Listrik Samarinda
          </button>
        </div>

        {/* Zona 2: Navigasi satu baris pada desktop */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-7 lg:flex"
        >
          {desktopLinks.map((link) => {
            const isActive = !isAdminView && activeMobileTab === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigateSection?.(link.id, link.targetId)}
                className={`relative flex h-16 items-center text-sm whitespace-nowrap transition-colors ${
                  isActive
                    ? "font-semibold text-[var(--pls-brand)]"
                    : "font-medium text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
                }`}
              >
                <span>{link.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[var(--pls-brand)]"
                  />
                )}
              </button>
            );
          })}

          {(isAdmin || isAdminView) && (
            <button
              type="button"
              onClick={() => onOpenAdminPortal?.()}
              className={`relative inline-flex h-16 items-center gap-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                isAdminView
                  ? "text-[var(--pls-brand)]"
                  : "text-[var(--pls-text-muted)] hover:text-[var(--pls-brand)]"
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
              <span>Portal Admin</span>
              {pendingVerificationsCount > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950 tabular-nums">
                  {pendingVerificationsCount}
                </span>
              )}
              {isAdminView && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[var(--pls-brand)]"
                />
              )}
            </button>
          )}
        </nav>

        {/* Zona 3: 1 CTA utama + tombol instal PWA bila tersedia */}
        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton />

          {onOpenVerificationModal && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOpenVerificationModal(null)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006478] to-[#008EA8] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition-all hover:from-[#005364] hover:to-[#007A91]"
            >
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Konfirmasi Listrik</span>
              <span className="sm:hidden">Konfirmasi</span>
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
}
