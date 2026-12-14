import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
  Zap,
  ZapOff,
} from "lucide-react";
import {
  formatVerificationRelativeTime,
  moderateCitizenVerification,
  deleteCitizenVerification,
} from "../services/verificationService.js";
import {
  deleteOutage,
  getReadableFirestoreError,
  updateOutageStatus,
} from "../services/outageService.js";
import { formatIndonesianDate, formatLastUpdated, formatTimeRangeWita } from "../utils/dateFormatter.js";

function getModerationStatus(item) {
  if (item?.adminStatus === "verified") return "verified";
  if (item?.adminStatus === "rejected") return "rejected";
  return "pending";
}

export default function AdminCitizenVerificationQueue({
  verifications = [],
  outages = [],
  user,
  nowDate = new Date(),
  onPromoteVerificationToOutage,
  onFocusVerificationOnMap,
  onEditOutage,
}) {
  const [queueFilter, setQueueFilter] = useState("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [noteDrafts, setNoteDrafts] = useState({});
  const [mutatingId, setMutatingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const citizenOutageReports = useMemo(
    () => outages.filter((item) => item && item.status === "citizen_report"),
    [outages]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let rejected = 0;
    for (const v of verifications) {
      const st = getModerationStatus(v);
      if (st === "verified") verified += 1;
      else if (st === "rejected") rejected += 1;
      else pending += 1;
    }
    return {
      pending,
      verified,
      rejected,
      all: verifications.length,
    };
  }, [verifications]);

  const filteredVerifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return verifications.filter((item) => {
      const st = getModerationStatus(item);
      if (queueFilter !== "all" && st !== queueFilter) return false;
      if (!q) return true;
      return (
        String(item.areaName || "").toLowerCase().includes(q) ||
        String(item.district || "").toLowerCase().includes(q) ||
        String(item.reporterLabel || "").toLowerCase().includes(q) ||
        String(item.note || "").toLowerCase().includes(q)
      );
    });
  }, [verifications, queueFilter, searchQuery]);

  async function handleModerate(item, nextStatus, conditionOverride = null) {
    setMutatingId(item.id);
    setFeedback({ type: "", message: "" });
    const draftNote =
      noteDrafts[item.id] !== undefined
        ? noteDrafts[item.id]
        : item.adminNote || "";
    try {
      await moderateCitizenVerification(
        item.id,
        {
          adminStatus: nextStatus,
          adminNote: draftNote,
          ...(conditionOverride ? { condition: conditionOverride } : {}),
        },
        user
      );
      setFeedback({
        type: "success",
        message:
          nextStatus === "verified"
            ? `Laporan ${item.areaName} berhasil diverifikasi.`
            : nextStatus === "rejected"
              ? `Laporan ${item.areaName} ditandai ditolak/tidak valid.`
              : `Status verifikasi ${item.areaName} dikembalikan ke antrean menunggu.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: getReadableFirestoreError(
          error,
          "Gagal menyimpan moderasi laporan warga."
        ),
      });
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteVerificationItem(id) {
    setMutatingId(id);
    setFeedback({ type: "", message: "" });
    try {
      await deleteCitizenVerification(id);
      setConfirmDeleteId(null);
      setFeedback({
        type: "success",
        message: "Laporan verifikasi warga telah dihapus dari peta.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: getReadableFirestoreError(
          error,
          "Gagal menghapus laporan verifikasi warga."
        ),
      });
    } finally {
      setMutatingId(null);
    }
  }

  async function handlePromoteCitizenOutage(outage) {
    setMutatingId(outage.id);
    setFeedback({ type: "", message: "" });
    try {
      await updateOutageStatus(outage.id, "scheduled");
      setFeedback({
        type: "success",
        message: `Laporan "${outage.title}" diresmikan menjadi jadwal pemadaman PLN.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: getReadableFirestoreError(
          error,
          "Gagal meresmikan laporan warga."
        ),
      });
    } finally {
      setMutatingId(null);
    }
  }

  async function handleCompleteCitizenOutage(outage) {
    setMutatingId(outage.id);
    setFeedback({ type: "", message: "" });
    try {
      await updateOutageStatus(outage.id, "completed");
      setFeedback({
        type: "success",
        message: `Laporan "${outage.title}" ditandai selesai.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: getReadableFirestoreError(
          error,
          "Gagal menandai laporan warga sebagai selesai."
        ),
      });
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteCitizenOutage(id) {
    setMutatingId(id);
    setFeedback({ type: "", message: "" });
    try {
      await deleteOutage(id);
      setConfirmDeleteId(null);
      setFeedback({
        type: "success",
        message: "Entri laporan warga berhasil dihapus.",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: getReadableFirestoreError(
          error,
          "Gagal menghapus laporan warga."
        ),
      });
    } finally {
      setMutatingId(null);
    }
  }

  const tabs = [
    { id: "pending", label: "Menunggu Verifikasi", count: counts.pending },
    { id: "verified", label: "Terverifikasi", count: counts.verified },
    { id: "rejected", label: "Ditolak", count: counts.rejected },
    { id: "all", label: "Semua Pin Warga", count: counts.all },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold tracking-tight text-[var(--pls-text)] sm:text-lg">
          Verifikasi Pelaporan Pemadaman Listrik dari Warga
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--pls-text-muted)] sm:text-sm">
          Tinjau laporan lapangan warga pada layer peta, beri status verifikasi admin, atau promosikan menjadi pengumuman resmi PLN ULP Samarinda Ilir.
        </p>
      </div>

      {/* Ringkasan Antrean */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/45">
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">Menunggu Review</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-950 tabular-nums dark:text-amber-100">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/45">
          <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">Terverifikasi</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-950 tabular-nums dark:text-emerald-100">
            {counts.verified}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/60 p-3.5 dark:border-rose-800/60 dark:bg-rose-950/45">
          <p className="text-xs font-semibold text-rose-900 dark:text-rose-300">Ditolak</p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-950 tabular-nums dark:text-rose-100">
            {counts.rejected}
          </p>
        </div>
        <div className="rounded-2xl border border-cyan-200/80 bg-cyan-50/60 p-3.5 dark:border-cyan-800/60 dark:bg-cyan-950/45">
          <p className="text-xs font-semibold text-cyan-900 dark:text-cyan-300">Laporan Jadwal Warga</p>
          <p className="mt-1 font-mono text-2xl font-bold text-cyan-950 tabular-nums dark:text-cyan-100">
            {citizenOutageReports.length}
          </p>
        </div>
      </div>

      {feedback.message && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Filter Tabs & Pencarian */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter status verifikasi laporan warga"
          className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-[var(--pls-surface-muted)] p-1"
        >
          {tabs.map((tab) => {
            const active = queueFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setQueueFilter(tab.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[var(--pls-surface)] text-[var(--pls-brand-strong)] shadow-2xs dark:text-[var(--pls-brand)]"
                    : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] text-[var(--pls-text-subtle)] tabular-nums">
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--pls-text-subtle)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari jalan, kecamatan, pelapor..."
            aria-label="Cari laporan warga"
            className="min-h-[40px] w-full rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] py-1.5 pr-3 pl-9 text-xs text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {/* Daftar Laporan Verifikasi Pin Warga */}
      {filteredVerifications.length === 0 ? (
        <div className="rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-8 text-center">
          <Radio className="mx-auto h-8 w-8 text-[var(--pls-text-subtle)]" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-semibold text-[var(--pls-text)]">
            Tidak ada laporan warga pada kategori ini
          </p>
          <p className="mt-1 text-xs text-[var(--pls-text-muted)]">
            Laporan konfirmasi padam atau menyala yang dikirim warga akan tampil di sini untuk diverifikasi admin.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredVerifications.map((item) => {
            const isOutage = item.condition === "outage";
            const modStatus = getModerationStatus(item);
            const busy = mutatingId === item.id;
            const noteVal =
              noteDrafts[item.id] !== undefined
                ? noteDrafts[item.id]
                : item.adminNote || "";
            const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${item.lat},${item.lng}`
            )}`;

            return (
              <article
                key={item.id}
                className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--pls-divider)] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          isOutage
                            ? "text-red-700 dark:text-red-300"
                            : "text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {isOutage ? (
                          <ZapOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isOutage
                            ? "Lapor Listrik Padam"
                            : "Lapor Listrik Menyala"}
                        </span>
                      </span>

                      <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>

                      <span
                        className={`font-semibold ${
                          modStatus === "verified"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : modStatus === "rejected"
                              ? "text-rose-700 dark:text-rose-400"
                              : "text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {modStatus === "verified"
                          ? "Terverifikasi Admin"
                          : modStatus === "rejected"
                            ? "Ditolak"
                            : "Menunggu Verifikasi"}
                      </span>

                      <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>

                      <span className="font-mono text-[11px] text-[var(--pls-text-subtle)] tabular-nums">
                        {formatVerificationRelativeTime(
                          item.updatedAtIso || item.createdAtIso,
                          nowDate
                        )}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[var(--pls-text)]">
                      {item.areaName}
                    </h3>

                    <p className="text-xs text-[var(--pls-text-muted)]">
                      Pelapor:{" "}
                      <strong className="font-semibold text-[var(--pls-text)]">
                        {item.reporterLabel || "Warga Samarinda"}
                      </strong>
                      {item.district ? ` · Kecamatan ${item.district}` : ""} ·{" "}
                      <span className="font-mono text-[11px] text-[var(--pls-text-subtle)]">
                        {formatLastUpdated(
                          item.createdAtIso || item.updatedAtIso,
                          "Asia/Makassar"
                        )}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {onFocusVerificationOnMap && (
                      <button
                        type="button"
                        onClick={() => onFocusVerificationOnMap(item.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 font-semibold text-[var(--pls-text)] hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
                        <span>Lihat di Peta</span>
                      </button>
                    )}

                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 font-medium text-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--pls-text-muted)]">
                    <span>
                      Koordinat:{" "}
                      <span className="font-mono text-[var(--pls-text)] tabular-nums">
                        {Number(item.lat).toFixed(5)}, {Number(item.lng).toFixed(5)}
                      </span>{" "}
                      ({item.coordinateSource})
                    </span>
                    {item.relatedScheduleTitle && (
                      <span>
                        Terkait jadwal:{" "}
                        <strong className="text-[var(--pls-text)]">
                          {item.relatedScheduleTitle}
                        </strong>
                      </span>
                    )}
                  </div>

                  {item.note && (
                    <p className="rounded-xl border border-[var(--pls-border)]/70 bg-[var(--pls-surface-muted)] px-3.5 py-2.5 text-[var(--pls-text)]">
                      “{item.note}”
                    </p>
                  )}

                  {item.promotedOutageId && (
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--pls-brand)]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Sudah diterbitkan ke jadwal (ID: {item.promotedOutageId})
                      </span>
                    </p>
                  )}

                  {/* Input Catatan Tindak Lanjut Admin */}
                  <div className="pt-1">
                    <label
                      htmlFor={`admin-note-${item.id}`}
                      className="mb-1 block text-[11px] font-semibold text-[var(--pls-text-muted)]"
                    >
                      Catatan Tindak Lanjut Admin (Opsional)
                    </label>
                    <input
                      id={`admin-note-${item.id}`}
                      type="text"
                      maxLength={300}
                      value={noteVal}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="Mis. Sudah diteruskan ke tim teknik ULP Samarinda Ilir..."
                      className="min-h-[40px] w-full rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 text-xs text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Tombol Aksi Moderasi Admin */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--pls-divider)] pt-3">
                  {modStatus !== "verified" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(item, "verified")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verifikasi Laporan</span>
                    </button>
                  )}

                  {modStatus !== "rejected" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(item, "rejected")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/55 dark:text-rose-200 dark:hover:bg-rose-900/60"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tolak / Tidak Valid</span>
                    </button>
                  )}

                  {modStatus !== "pending" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(item, "pending")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--pls-text-muted)] hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)] disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Set Menunggu</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleModerate(
                        item,
                        modStatus,
                        isOutage ? "power_on" : "outage"
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/75 px-3 py-1.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-60 dark:border-cyan-800/60 dark:bg-cyan-950/55 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isOutage ? "Ubah ke Menyala" : "Ubah ke Padam"}
                    </span>
                  </button>

                  {onPromoteVerificationToOutage && isOutage && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onPromoteVerificationToOutage(item)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-3.5 py-1.5 text-xs font-semibold text-white hover:from-[#005B6E] hover:to-[#007A91] disabled:opacity-60"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Terbitkan Jadi Jadwal</span>
                    </button>
                  )}

                  <div className="ml-auto flex items-center gap-1.5">
                    {confirmDeleteId === item.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteVerificationItem(item.id)}
                          className="min-h-[40px] rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Konfirmasi Hapus
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-xs text-[var(--pls-text-muted)]"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Hapus laporan ${item.areaName}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-subtle)] hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:hover:border-red-800/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bagian Laporan Jadwal Warga (Outages bertipe citizen_report) */}
      {citizenOutageReports.length > 0 && (
        <section className="space-y-3 border-t border-[var(--pls-divider)] pt-5">
          <div>
            <h3 className="text-sm font-bold text-[var(--pls-text)]">
              Laporan Jadwal Pemadaman Warga ({citizenOutageReports.length})
            </h3>
            <p className="text-xs text-[var(--pls-text-subtle)]">
              Entri gangguan yang dikirim warga ke daftar pengumuman utama.
            </p>
          </div>

          <div className="space-y-3">
            {citizenOutageReports.map((outage) => {
              const busy = mutatingId === outage.id;
              return (
                <article
                  key={outage.id}
                  className="rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-rose-700 dark:text-rose-400">Laporan Warga</p>
                      <h4 className="mt-0.5 text-sm font-bold text-[var(--pls-text)]">
                        {outage.title}
                      </h4>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--pls-brand)] tabular-nums">
                        {formatIndonesianDate(outage.date, outage.timezone)} ·{" "}
                        {formatTimeRangeWita(outage.start_time, outage.end_time)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handlePromoteCitizenOutage(outage)}
                        className="min-h-[38px] rounded-xl bg-[#007087] px-3 py-1.5 font-semibold text-white hover:bg-[#005B6E]"
                      >
                        Resmikan Terjadwal
                      </button>
                      {onEditOutage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onEditOutage(outage)}
                          className="min-h-[38px] rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 font-semibold text-[var(--pls-text)] hover:bg-[var(--pls-surface-hover)]"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCompleteCitizenOutage(outage)}
                        className="min-h-[38px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/55 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                      >
                        Selesai
                      </button>
                      {confirmDeleteId === outage.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteCitizenOutage(outage.id)}
                            className="min-h-[38px] rounded-xl bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
                          >
                            Konfirmasi Hapus
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-[var(--pls-text-muted)]"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(outage.id)}
                          className="min-h-[38px] rounded-xl border border-red-200 bg-[var(--pls-surface)] px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 dark:border-red-800/60 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-[var(--pls-text-muted)]">
                    Wilayah: {(outage.areas || []).join(", ")}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
