import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  History,
  Pencil,
  Search,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  buildAdminOutageHistory,
  formatMinutesReadable,
  summarizeOutageDurationHistory,
} from "../utils/outageDurationStats.js";
import { getReadableFirestoreError } from "../services/outageService.js";
import { exportOutagesToCsv } from "../utils/outageExport.js";

function ChartCustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-sm">
      <p className="font-bold text-[var(--pls-text)]">{label}</p>
      <p className="mt-0.5 text-[11px] text-[var(--pls-text-subtle)]">
        {row?.incidentsCount || 0} kejadian · {row?.areasCount || 0} titik lokasi
      </p>
      <div className="mt-2 space-y-1 font-mono tabular-nums">
        <p className="flex items-center justify-between gap-4 text-[var(--pls-brand)]">
          <span>Durasi Terencana:</span>
          <strong>{row?.plannedHours ?? 0} jam</strong>
        </p>
        <p className="flex items-center justify-between gap-4 text-amber-600 dark:text-amber-400">
          <span>Durasi Realisasi:</span>
          <strong>{row?.actualHours ?? 0} jam</strong>
        </p>
      </div>
    </div>
  );
}

export default function AdminDurationHistory({
  firestoreOutages = [],
  isSyncedFromFirestore = false,
  onEditOutage,
  onMarkCompleted,
  onDeleteOutage,
  isDarkTheme = false,
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [mutatingId, setMutatingId] = useState(null);
  const [actionError, setActionError] = useState("");

  const allHistory = useMemo(
    () => buildAdminOutageHistory(firestoreOutages, isSyncedFromFirestore),
    [firestoreOutages, isSyncedFromFirestore]
  );

  const summary = useMemo(
    () => summarizeOutageDurationHistory(allHistory),
    [allHistory]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allHistory.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.title || "").toLowerCase().includes(q) ||
        String(item.unit || "").toLowerCase().includes(q) ||
        String(item.date || "").toLowerCase().includes(q) ||
        (item.areas || []).some((area) => area.toLowerCase().includes(q))
      );
    });
  }, [allHistory, statusFilter, searchQuery]);

  async function handleComplete(id) {
    if (!onMarkCompleted) return;
    setMutatingId(id);
    setActionError("");
    try {
      await onMarkCompleted(id);
    } catch (error) {
      setActionError(
        getReadableFirestoreError(
          error,
          "Gagal memperbarui status jadwal menjadi selesai."
        )
      );
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDelete(id) {
    if (!onDeleteOutage) return;
    setMutatingId(id);
    setActionError("");
    try {
      await onDeleteOutage(id);
      setConfirmDeleteId(null);
    } catch (error) {
      setActionError(
        getReadableFirestoreError(
          error,
          "Gagal menghapus entri jadwal dari Firestore."
        )
      );
    } finally {
      setMutatingId(null);
    }
  }

  const filterTabs = [
    { id: "all", label: "Semua Riwayat", count: allHistory.length },
    { id: "completed", label: "Selesai", count: summary.completedIncidents },
    {
      id: "scheduled",
      label: "Terjadwal Aktif",
      count: allHistory.filter((r) => r.status === "scheduled").length,
    },
    {
      id: "citizen_report",
      label: "Laporan Warga",
      count: summary.citizenIncidents,
    },
  ];

  const chartGridColor = isDarkTheme ? "#1E3B49" : "#E2E8F0";
  const chartTickColor = isDarkTheme ? "#A6C0CC" : "#475569";
  const chartAxisColor = isDarkTheme ? "#2B4F60" : "#CBD5E1";
  const plannedBarFill = isDarkTheme ? "#22D3EE" : "#007087";
  const actualBarFill = isDarkTheme ? "#FBBF24" : "#F59E0B";

  return (
    <div className="space-y-5">
      {/* Header Kontekstual */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold tracking-tight text-[var(--pls-text)] sm:text-lg">
            History Lama Durasi Pemadaman (Sejak Awal Aplikasi Dibangun)
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--pls-text-muted)] sm:text-sm">
            Rekap kronologis durasi pemadaman terencana dan realisasi pemulihan sejak{" "}
            <span className="font-mono font-semibold text-[var(--pls-text)]">
              {summary.earliestDate || "2026-11-17"}
            </span>{" "}
            hingga{" "}
            <span className="font-mono font-semibold text-[var(--pls-text)]">
              {summary.latestDate || "hari ini"}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportOutagesToCsv(filteredRecords)}
          disabled={filteredRecords.length === 0}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-2 text-xs font-semibold text-[var(--pls-text)] shadow-2xs transition-colors hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)] disabled:opacity-50"
        >
          <Download className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
          <span>Ekspor CSV ({filteredRecords.length})</span>
        </button>
      </div>

      {/* 4 Kartu Metrik Eksekutif */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--pls-text-muted)]">
              Total Kejadian
            </span>
            <History className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--pls-text)] tabular-nums">
            {summary.totalIncidents}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--pls-text-subtle)]">
            {summary.completedIncidents} selesai · {summary.activeIncidents} aktif
          </p>
        </div>

        <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--pls-text-muted)]">
              Akumulasi Durasi
            </span>
            <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--pls-text)] tabular-nums">
            {String(summary.totalEffectiveHours).replace(".", ",")} jam
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--pls-text-subtle)]">
            Estimasi rencana {String(summary.totalPlannedHours).replace(".", ",")} jam
          </p>
        </div>

        <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--pls-text-muted)]">
              Rata-rata / Kejadian
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-bold text-[var(--pls-text)] tabular-nums sm:text-2xl">
            {summary.avgDurationLabel}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--pls-text-subtle)]">
            Berdasarkan seluruh riwayat
          </p>
        </div>

        <div className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--pls-text-muted)]">
              Durasi Terlama
            </span>
            <CalendarClock className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-bold text-[var(--pls-text)] tabular-nums sm:text-2xl">
            {summary.longestRecord
              ? formatMinutesReadable(summary.longestRecord.effectiveMinutes)
              : "-"}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[var(--pls-text-subtle)]">
            {summary.longestRecord
              ? `${summary.longestRecord.shortDate} · ${summary.longestRecord.areasCount} lokasi`
              : "Belum ada catatan"}
          </p>
        </div>
      </div>

      {/* Grafik Recharts Durasi Harian */}
      {summary.chartSeries.length > 0 && (
        <section
          aria-label="Grafik perbandingan durasi terencana dan realisasi"
          className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--pls-text)]">
                Grafik Lama Durasi Pemadaman per Tanggal (Jam)
              </h3>
              <p className="text-xs text-[var(--pls-text-muted)]">
                Perbandingan estimasi jadwal PLN vs realisasi durasi pemadaman sejak awal rilis
              </p>
            </div>
          </div>

          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.chartSeries}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: chartTickColor, fontSize: 11 }}
                  axisLine={{ stroke: chartAxisColor }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: chartTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit=" j"
                />
                <Tooltip content={<ChartCustomTooltip />} />
                <Legend
                  wrapperStyle={{
                    fontSize: "12px",
                    paddingTop: "8px",
                    color: chartTickColor,
                  }}
                />
                <Bar
                  dataKey="plannedHours"
                  name="Durasi Terencana (Jam)"
                  fill={plannedBarFill}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="actualHours"
                  name="Durasi Realisasi / Efektif (Jam)"
                  fill={actualBarFill}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Filter & Pencarian Riwayat */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter status riwayat pemadaman"
          className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-[var(--pls-surface-muted)] p-1"
        >
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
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
            placeholder="Cari jalan, tanggal, atau judul..."
            aria-label="Cari riwayat durasi pemadaman"
            className="min-h-[40px] w-full rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] py-1.5 pr-3 pl-9 text-xs text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none sm:text-sm"
          />
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
        >
          {actionError}
        </div>
      )}

      {/* Tabel Desktop + Kartu Mobile */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-8 text-center text-sm text-[var(--pls-text-muted)]">
          Tidak ada catatan riwayat pemadaman yang sesuai filter.
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] lg:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--pls-border)] bg-[var(--pls-surface-muted)] text-[11px] font-bold tracking-wide text-[var(--pls-text-muted)] uppercase">
                    <th className="px-4 py-3">Tanggal &amp; Jam (WITA)</th>
                    <th className="px-4 py-3">Jadwal &amp; Wilayah</th>
                    <th className="px-4 py-3">Durasi Rencana</th>
                    <th className="px-4 py-3">Realisasi &amp; Selisih</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pls-divider)]">
                  {filteredRecords.map((item) => {
                    const isFirestoreDoc = item.sourceOrigin === "firestore";
                    const busy = mutatingId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-[var(--pls-surface-hover)]/60">
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <p className="font-semibold text-[var(--pls-text)]">
                            {item.formattedDate}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--pls-brand)] tabular-nums">
                            {item.formattedTime}
                          </p>
                        </td>

                        <td className="max-w-md px-4 py-3.5 align-top">
                          <p className="font-semibold text-[var(--pls-text)]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--pls-text-subtle)]">
                            {item.unit} ·{" "}
                            <span className="font-mono font-semibold text-[var(--pls-text-muted)]">
                              {item.areasCount} lokasi
                            </span>
                            {item.sourceOrigin === "baseline" &&
                              " · Arsip Awal Aplikasi"}
                          </p>
                          {item.areas?.length > 0 && (
                            <p className="mt-1 line-clamp-1 text-[11px] text-[var(--pls-text-muted)]">
                              {item.areas.slice(0, 4).join(", ")}
                              {item.areas.length > 4
                                ? ` (+${item.areas.length - 4} lainnya)`
                                : ""}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top whitespace-nowrap font-mono font-semibold text-[var(--pls-text)] tabular-nums">
                          {formatMinutesReadable(item.plannedMinutes)}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {item.variance ? (
                            <div>
                              <p className="font-mono font-semibold text-[var(--pls-text)] tabular-nums">
                                {formatMinutesReadable(item.effectiveMinutes)}
                              </p>
                              <p
                                className={`mt-0.5 text-[11px] font-medium ${
                                  item.variance.tone === "faster" ||
                                  item.variance.tone === "ontime"
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : item.variance.tone === "later"
                                      ? "text-amber-700 dark:text-amber-300"
                                      : "text-[var(--pls-text-subtle)]"
                                }`}
                              >
                                {item.variance.label}
                              </p>
                            </div>
                          ) : item.status === "completed" ? (
                            <span className="font-mono text-[var(--pls-text-muted)] tabular-nums">
                              {formatMinutesReadable(item.effectiveMinutes)}
                            </span>
                          ) : (
                            <span className="text-[var(--pls-text-subtle)]">
                              Belum selesai
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              item.status === "completed"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : item.status === "citizen_report"
                                  ? "text-rose-700 dark:text-rose-400"
                                  : "text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {item.statusLabel}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                          {isFirestoreDoc ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onEditOutage && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onEditOutage(item)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--pls-text)] hover:border-[var(--pls-brand)] hover:bg-[var(--pls-surface-hover)]"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {item.status !== "completed" && onMarkCompleted && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleComplete(item.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/55 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                                >
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Selesai</span>
                                </button>
                              )}
                              {confirmDeleteId === item.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDelete(item.id)}
                                    className="min-h-[34px] rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[34px] rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2 py-1 text-[11px] text-[var(--pls-text-muted)]"
                                  >
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`Hapus ${item.title}`}
                                  className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-subtle)] hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:hover:border-red-800/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[var(--pls-text-subtle)]">
                              Arsip lokal
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tampilan Kartu Mobile / Tablet */}
          <div className="space-y-3 lg:hidden">
            {filteredRecords.map((item) => {
              const isFirestoreDoc = item.sourceOrigin === "firestore";
              const busy = mutatingId === item.id;
              return (
                <article
                  key={item.id}
                  className="space-y-2.5 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`font-bold ${
                        item.status === "completed"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : item.status === "citizen_report"
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {item.statusLabel}
                    </span>
                    <span className="font-mono font-semibold text-[var(--pls-text-muted)] tabular-nums">
                      Durasi: {formatMinutesReadable(item.effectiveMinutes)}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-[var(--pls-text)]">
                      {item.title}
                    </h4>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--pls-brand)] tabular-nums">
                      {item.formattedDate} · {item.formattedTime}
                    </p>
                  </div>

                  {item.variance && (
                    <p className="text-[11px] font-medium text-[var(--pls-text-muted)]">
                      Realisasi: {item.variance.label}
                    </p>
                  )}

                  <p className="text-[11px] text-[var(--pls-text-muted)]">
                    {item.areasCount} wilayah: {item.areas.slice(0, 4).join(", ")}
                    {item.areas.length > 4
                      ? ` (+${item.areas.length - 4} lainnya)`
                      : ""}
                  </p>

                  {isFirestoreDoc && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--pls-divider)] pt-2.5">
                      {onEditOutage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onEditOutage(item)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--pls-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      {item.status !== "completed" && onMarkCompleted && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleComplete(item.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/55 dark:text-emerald-200"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tandai Selesai</span>
                        </button>
                      )}
                      {onDeleteOutage && (
                        <div className="ml-auto flex items-center gap-1.5">
                          {confirmDeleteId === item.id ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDelete(item.id)}
                                className="min-h-[40px] rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                Hapus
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
                              aria-label={`Hapus ${item.title}`}
                              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] text-[var(--pls-text-subtle)] hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:hover:border-red-800/60 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
