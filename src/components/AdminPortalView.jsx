import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  CheckCheck,
  History,
  LogIn,
  LogOut,
  Plus,
  Radio,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import AdminCitizenVerificationQueue from "./AdminCitizenVerificationQueue.jsx";
import AdminDurationHistory from "./AdminDurationHistory.jsx";

export default function AdminPortalView({
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authLoading,
  authError,
  firestoreOutages = [],
  isSyncedFromFirestore = false,
  verifications = [],
  nowDate = new Date(),
  expiredActiveCount = 0,
  onCompleteExpired,
  isCompletingExpired = false,
  onSeedInitialData,
  isSeeding = false,
  onOpenNewAnnouncementModal,
  onEditOutage,
  onMarkCompleted,
  onDeleteOutage,
  onPromoteVerificationToOutage,
  onFocusVerificationOnMap,
  onExitAdmin,
  isDarkTheme = false,
}) {
  const [activeTab, setActiveTab] = useState("history");

  const pendingVerificationsCount = useMemo(
    () =>
      verifications.filter(
        (v) => v?.adminStatus !== "verified" && v?.adminStatus !== "rejected"
      ).length,
    [verifications]
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Portal khusus pengelola PLN ULP Samarinda Ilir"
      className="space-y-5"
    >
      {/* Header Banner Portal Admin Modern */}
      <div
        style={{
          backgroundImage:
            "linear-gradient(135deg, var(--pls-hero-from) 0%, var(--pls-hero-via) 52%, var(--pls-hero-to) 100%)",
        }}
        className="relative overflow-hidden rounded-3xl border border-cyan-400/20 p-5 text-white shadow-[0_16px_40px_-12px_rgba(8,46,58,0.45)] sm:p-6"
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FACC15] via-cyan-300 to-[#FACC15]"
        />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-cyan-200">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#FACC15]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Portal Khusus Admin</span>
              </span>
              <span className="text-white/25" aria-hidden="true">·</span>
              <span>PLN ULP Samarinda Ilir</span>
              {user && isAdmin && (
                <>
                  <span className="text-white/25" aria-hidden="true">·</span>
                  <span className="font-mono text-white/90">{user.email}</span>
                </>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Pusat Riwayat Durasi &amp; Verifikasi Laporan Warga
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-cyan-100/85 sm:text-sm">
              Pantau akumulasi lama durasi pemadaman sejak awal aplikasi dibangun serta moderasi laporan pemadaman listrik dari warga secara real-time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali ke Publik</span>
            </button>

            {user && isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onOpenNewAnnouncementModal}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FACC15] px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xs transition-colors hover:bg-[#FDE047]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Input Jadwal / Poster</span>
                </button>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bar Tindakan Operasional Cepat Admin */}
        {user && isAdmin && (isSyncedFromFirestore ? expiredActiveCount > 0 : true) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/15 pt-3.5 text-xs">
            {!isSyncedFromFirestore && onSeedInitialData && (
              <button
                type="button"
                onClick={onSeedInitialData}
                disabled={isSeeding}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-300/40 bg-cyan-500/20 px-3 py-1.5 font-semibold text-white hover:bg-cyan-500/30 disabled:opacity-60"
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isSeeding
                    ? "Mengunggah jadwal awal..."
                    : "Sinkronkan 4 Jadwal Awal ke Firestore"}
                </span>
              </button>
            )}

            {isSyncedFromFirestore && expiredActiveCount > 0 && onCompleteExpired && (
              <button
                type="button"
                onClick={onCompleteExpired}
                disabled={isCompletingExpired}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-60"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isCompletingExpired
                    ? "Menandai selesai..."
                    : `Tandai ${expiredActiveCount} Jadwal Lewat Waktu Selesai`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Gerbang Autentikasi Admin */}
      {!user ? (
        <div className="mx-auto max-w-lg rounded-3xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-6 text-center shadow-xs sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--pls-brand-soft)] text-[var(--pls-brand)]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--pls-text)]">
            Masuk sebagai Admin Pengelola
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--pls-text-muted)]">
            Halaman riwayat durasi pemadaman dan verifikasi pelaporan warga khusus untuk pengelola resmi yang terdaftar.
          </p>
          {authError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
            >
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={onSignIn}
            disabled={authLoading}
            className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>
              {authLoading ? "Menghubungkan..." : "Masuk dengan Akun Google Admin"}
            </span>
          </button>
        </div>
      ) : !isAdmin ? (
        <div className="mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50/80 p-6 text-center sm:p-8 dark:border-amber-800/60 dark:bg-amber-950/45">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--pls-text)]">
            Akses Terbatas Khusus Admin
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--pls-text-muted)]">
            Akun <strong className="font-mono text-[var(--pls-text)]">{user.email}</strong> masuk sebagai akun warga. Untuk mengirim laporan kondisi listrik, gunakan tombol <strong>Konfirmasi Listrik</strong> di halaman publik.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#007A91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005B6E]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali ke Halaman Warga</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-2 text-xs font-semibold text-[var(--pls-text)] hover:bg-[var(--pls-surface-hover)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Ganti Akun</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Navigasi Tab Halaman Khusus Admin */}
          <div
            role="tablist"
            aria-label="Menu halaman khusus admin"
            className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-1.5 sm:grid-cols-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => setActiveTab("history")}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                activeTab === "history"
                  ? "bg-gradient-to-r from-[#006B80] to-[#008EA8] text-white shadow-xs"
                  : "text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
              }`}
            >
              <History className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>History Lama Durasi Pemadaman</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "verifications"}
              onClick={() => setActiveTab("verifications")}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                activeTab === "verifications"
                  ? "bg-gradient-to-r from-[#006B80] to-[#008EA8] text-white shadow-xs"
                  : "text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Verifikasi Pelaporan Warga</span>
              {pendingVerificationsCount > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    activeTab === "verifications"
                      ? "bg-[#FACC15] text-slate-950"
                      : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {pendingVerificationsCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === "history" ? (
            <AdminDurationHistory
              firestoreOutages={firestoreOutages}
              isSyncedFromFirestore={isSyncedFromFirestore}
              onEditOutage={onEditOutage}
              onMarkCompleted={onMarkCompleted}
              onDeleteOutage={onDeleteOutage}
              isDarkTheme={isDarkTheme}
            />
          ) : (
            <AdminCitizenVerificationQueue
              verifications={verifications}
              outages={firestoreOutages}
              user={user}
              nowDate={nowDate}
              onPromoteVerificationToOutage={onPromoteVerificationToOutage}
              onFocusVerificationOnMap={onFocusVerificationOnMap}
              onEditOutage={onEditOutage}
            />
          )}
        </>
      )}
    </motion.section>
  );
}
