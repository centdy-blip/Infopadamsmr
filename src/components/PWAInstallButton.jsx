import { useState } from "react";
import { motion } from "motion/react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export default function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={install}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-cyan-700/20 transition-all hover:from-[#005B6E] hover:to-[#007A91]"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="whitespace-nowrap">Instal Aplikasi</span>
      </motion.button>
    );
  }

  if (isIOS) {
    return (
      <>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[var(--pls-brand)]" aria-hidden="true" />
          <span className="whitespace-nowrap">Instal di iOS</span>
        </motion.button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div className="w-full max-w-sm rounded-t-3xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-5 shadow-2xl sm:rounded-2xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="ios-install-title"
                  className="text-base font-bold text-[var(--pls-text)]"
                >
                  Instal di iPhone / iPad
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan instalasi iOS"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[var(--pls-text-subtle)] hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--pls-text-muted)] sm:text-sm">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[var(--pls-brand)]">1.</span>
                  <span>
                    Ketuk ikon{" "}
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--pls-text)]">
                      Bagikan <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>{" "}
                    pada bilah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[var(--pls-brand)]">2.</span>
                  <span>
                    Gulir ke bawah lalu pilih{" "}
                    <strong className="text-[var(--pls-text)]">
                      Tambah ke Layar Utama (Add to Home Screen)
                    </strong>
                    .
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-sm font-semibold text-white hover:from-[#005B6E] hover:to-[#007A91]"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
