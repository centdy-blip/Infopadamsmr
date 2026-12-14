import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCheck,
  Download,
  ImagePlus,
  Loader2,
  LogIn,
  LogOut,
  MapPinned,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import { parseAnnouncementText } from "../utils/announcementParser.js";
import { getWitaTodayIso } from "../utils/dateFormatter.js";
import { exportOutagesToCsv } from "../utils/outageExport.js";
import { sanitizeHttpUrl } from "../utils/urlSanitizer.js";
import { resolveAreaPins } from "../services/geocodingService.js";
import {
  createOutage,
  getReadableFirestoreError,
  updateOutage,
} from "../services/outageService.js";

const SAMPLE_PASTE_PLACEHOLDER = `Contoh format pengumuman yang dapat ditempel:

Pelanggan Yth.,
Hari/Tanggal : Selasa, 17 November 2026
Estimasi Waktu : 13.00 s.d. 17.00 WITA
Wilayah : Jl. Muang Ilir, Jl. Belimau, Jl. Girirejo`;

function readImageAsCompressedBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => {
        const base64 = dataUrl.split(",")[1] || "";
        resolve({ base64, mimeType: file.type || "image/png", previewUrl: dataUrl });
      };
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && file.size <= 2 * 1024 * 1024) {
          resolve({
            base64: dataUrl.split(",")[1] || "",
            mimeType: file.type || "image/png",
            previewUrl: dataUrl,
          });
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            base64: dataUrl.split(",")[1] || "",
            mimeType: file.type || "image/png",
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outUrl = canvas.toDataURL("image/jpeg", 0.88);
        resolve({
          base64: outUrl.split(",")[1] || "",
          mimeType: "image/jpeg",
          previewUrl: outUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const DEFAULT_TITLE =
  "Penghentian sementara aliran listrik (gangguan dan pemeliharaan pembangkit)";
const DEFAULT_UNIT = "PLN ULP Samarinda Ilir · Manager PLN UP3 Samarinda";
const DEFAULT_SOURCE_URL =
  "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46";

export default function AnnouncementModal({
  isOpen,
  onClose,
  editingOutage = null,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authLoading,
  authError,
  isSyncedFromFirestore,
  onSeedInitialData,
  isSeeding,
  expiredActiveCount = 0,
  onCompleteExpired,
  isCompletingExpired = false,
  allOutages = [],
  onOutageSaved,
}) {
  const imageInputRef = useRef(null);
  const [rawText, setRawText] = useState("");
  const [parseFeedback, setParseFeedback] = useState("");
  const [posterPreviewUrl, setPosterPreviewUrl] = useState("");
  const [isParsingImage, setIsParsingImage] = useState(false);

  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [status, setStatus] = useState("scheduled");
  const [category, setCategory] = useState("maintenance");
  const [restorationStage, setRestorationStage] = useState("outage");
  const [actualRestoredAt, setActualRestoredAt] = useState("");
  const [unit, setUnit] = useState(DEFAULT_UNIT);
  const [date, setDate] = useState(() => getWitaTodayIso());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("13:00");
  const [areasText, setAreasText] = useState("");
  const [facilitiesText, setFacilitiesText] = useState("");
  const [reason, setReason] = useState("");
  const [advisory, setAdvisory] = useState("");
  const [sourceUrl, setSourceUrl] = useState(DEFAULT_SOURCE_URL);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [geocodeProgress, setGeocodeProgress] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const isEditMode = Boolean(editingOutage?.id);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage("");
    setParseFeedback("");
    setPosterPreviewUrl("");
    setGeocodeProgress("");

    if (editingOutage) {
      setTitle(editingOutage.title || DEFAULT_TITLE);
      setStatus(editingOutage.status || "scheduled");
      setCategory(editingOutage.category || "maintenance");
      setRestorationStage(
        editingOutage.restoration_stage ||
          (editingOutage.status === "completed" ? "restored" : "outage")
      );
      const rawRestored = editingOutage.actual_restored_at || "";
      setActualRestoredAt(/^\d{2}:\d{2}$/.test(rawRestored) ? rawRestored : "");
      setUnit(editingOutage.unit || DEFAULT_UNIT);
      setDate(editingOutage.date || getWitaTodayIso());
      setStartTime(editingOutage.start_time || "09:00");
      setEndTime(editingOutage.end_time || "13:00");
      setAreasText(
        Array.isArray(editingOutage.areas) ? editingOutage.areas.join("\n") : ""
      );
      setFacilitiesText(
        Array.isArray(editingOutage.affected_facilities)
          ? editingOutage.affected_facilities.join(", ")
          : ""
      );
      setReason(editingOutage.reason || "");
      setAdvisory(editingOutage.advisory || "");
      setSourceUrl(editingOutage.source_url || DEFAULT_SOURCE_URL);
      setRawText("");
    } else {
      setTitle(DEFAULT_TITLE);
      setStatus("scheduled");
      setCategory("maintenance");
      setRestorationStage("outage");
      setActualRestoredAt("");
      setUnit(DEFAULT_UNIT);
      setDate(getWitaTodayIso());
      setStartTime("09:00");
      setEndTime("13:00");
      setAreasText("");
      setFacilitiesText("");
      setReason("");
      setAdvisory("");
      setSourceUrl(DEFAULT_SOURCE_URL);
      setRawText("");
    }
  }, [isOpen, editingOutage]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape" && !isSubmitting && !isParsingImage) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, isSubmitting, isParsingImage]);

  function handleAutoParse() {
    setErrorMessage("");
    const parsed = parseAnnouncementText(rawText);
    if (!parsed) {
      setParseFeedback("Tempelkan teks pengumuman terlebih dahulu.");
      return;
    }

    setTitle(parsed.title);
    setStatus("scheduled");
    setUnit(parsed.unit);
    setDate(parsed.date);
    setStartTime(parsed.start_time);
    setEndTime(parsed.end_time);
    setAreasText(parsed.areas.join("\n"));
    setReason(parsed.reason);
    setAdvisory(parsed.advisory);
    setSourceUrl(parsed.source_url);
    setParseFeedback(
      `Berhasil mengurai ${parsed.areas.length} wilayah (${parsed.date}, ${parsed.start_time.replace(":", ".")}–${parsed.end_time.replace(":", ".")} WITA). Silakan periksa lalu simpan.`
    );
  }

  async function handleImageFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!user || !isAdmin || typeof user.getIdToken !== "function") {
      setErrorMessage(
        "Hanya akun pengelola terverifikasi yang dapat memindai gambar poster."
      );
      return;
    }

    if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) {
      setErrorMessage("Pilih file gambar valid berukuran maksimal 12 MB.");
      return;
    }

    setErrorMessage("");
    setParseFeedback("");
    setIsParsingImage(true);

    try {
      const [{ base64, mimeType, previewUrl }, idToken] = await Promise.all([
        readImageAsCompressedBase64(file),
        user.getIdToken(),
      ]);
      setPosterPreviewUrl(previewUrl);

      const response = await fetch("/api/parse-announcement-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.parsed) {
        throw new Error(
          payload?.error || "Gagal mengekstrak teks dari gambar pengumuman."
        );
      }

      const extracted = payload.parsed;
      if (extracted.title) setTitle(extracted.title);
      if (extracted.unit) setUnit(extracted.unit);
      if (extracted.date) setDate(extracted.date);
      if (extracted.start_time) setStartTime(extracted.start_time);
      if (extracted.end_time) setEndTime(extracted.end_time);
      if (Array.isArray(extracted.areas) && extracted.areas.length > 0) {
        setAreasText(extracted.areas.join("\n"));
      }
      if (extracted.reason) setReason(extracted.reason);
      if (extracted.advisory) setAdvisory(extracted.advisory);

      setParseFeedback(
        `Berhasil mengekstrak ${extracted.areas?.length || 0} wilayah dari gambar poster. Silakan periksa kembali sebelum menyimpan.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal membaca gambar pengumuman."
      );
    } finally {
      setIsParsingImage(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    if (!user || !isAdmin) {
      setErrorMessage(
        "Hanya akun pengelola terverifikasi yang dapat menyimpan jadwal."
      );
      return;
    }

    if (title.trim().length < 3) {
      setErrorMessage("Judul pengumuman minimal 3 karakter.");
      return;
    }

    if (unit.trim().length < 2) {
      setErrorMessage("Nama Unit PLN minimal 2 karakter.");
      return;
    }

    const parsedAreas = [
      ...new Set(
        areasText
          .split(/\n|,/)
          .map((item) => item.trim().slice(0, 160))
          .filter(Boolean)
      ),
    ].slice(0, 50);

    if (parsedAreas.length === 0) {
      setErrorMessage("Masukkan minimal satu nama jalan atau wilayah.");
      return;
    }

    if (sourceUrl.trim() && !sanitizeHttpUrl(sourceUrl)) {
      setErrorMessage(
        "Tautan rujukan harus diawali https:// atau http:// yang valid."
      );
      return;
    }

    setIsSubmitting(true);
    setGeocodeProgress("Menyiapkan koordinat lokasi untuk peta Samarinda...");

    try {
      // Gunakan kembali koordinat pin terverifikasi yang sudah ada saat mode Edit
      const existingPinByName = new Map(
        (editingOutage?.areaPins || [])
          .filter((p) => p && p.name && !p.isInitialCenterMarker)
          .map((p) => [p.name.toLowerCase(), p])
      );
      const areasNeedingLookup = parsedAreas.filter(
        (name) => !existingPinByName.has(name.toLowerCase())
      );

      let resolvedNewPins = [];
      let unresolved = [];
      if (areasNeedingLookup.length > 0) {
        const res = await resolveAreaPins(
          areasNeedingLookup,
          (current, total, name) => {
            setGeocodeProgress(
              `Mencari titik peta (${current}/${total}): ${name}`
            );
          }
        );
        resolvedNewPins = res.pins;
        unresolved = res.unresolved;
      }

      const newPinByName = new Map(
        resolvedNewPins.map((p) => [p.name.toLowerCase(), p])
      );
      const mergedPins = parsedAreas
        .map(
          (name) =>
            existingPinByName.get(name.toLowerCase()) ||
            newPinByName.get(name.toLowerCase())
        )
        .filter(Boolean);

      setGeocodeProgress(
        isEditMode
          ? "Menyimpan perubahan jadwal ke database real-time..."
          : "Menyimpan pengumuman ke database real-time..."
      );

      const parsedFacilities = [
        ...new Set(
          facilitiesText
            .split(/\n|,/)
            .map((item) => item.trim().slice(0, 100))
            .filter((item) => item.length >= 2)
        ),
      ].slice(0, 15);

      const finalRestorationStage =
        status === "completed" ? "restored" : restorationStage;
      const finalActualRestoredAt =
        status === "completed"
          ? actualRestoredAt.trim() ||
            editingOutage?.actual_restored_at ||
            new Date().toISOString()
          : "";

      let savedOutageId = editingOutage?.id || null;
      if (isEditMode) {
        await updateOutage(editingOutage.id, {
          title,
          status,
          category,
          restoration_stage: finalRestorationStage,
          actual_restored_at: finalActualRestoredAt,
          unit,
          date,
          start_time: startTime,
          end_time: endTime,
          areas: parsedAreas,
          areaPins: mergedPins,
          affected_facilities: parsedFacilities,
          reason,
          advisory,
          schedule_may_change: editingOutage.schedule_may_change ?? true,
          schedule_change_note: editingOutage.schedule_change_note || "",
          source_label: editingOutage.source_label,
          source_url: sourceUrl,
        });
      } else {
        savedOutageId = await createOutage(
          {
            title,
            status,
            category,
            restoration_stage: finalRestorationStage,
            actual_restored_at: finalActualRestoredAt,
            unit,
            date,
            start_time: startTime,
            end_time: endTime,
            areas: parsedAreas,
            areaPins: mergedPins,
            affected_facilities: parsedFacilities,
            reason,
            advisory,
            schedule_may_change: true,
            source_label:
              "Diinputkan langsung oleh pengelola melalui dashboard Pantau Listrik Samarinda",
            source_url: sourceUrl,
          },
          user
        );
      }

      if (savedOutageId && onOutageSaved) {
        await Promise.resolve(onOutageSaved(savedOutageId, editingOutage));
      }

      if (unresolved.length > 0) {
        console.info(
          "Lokasi belum ditemukan koordinat OSM-nya:",
          unresolved.join(", ")
        );
      }

      setRawText("");
      setAreasText("");
      setFacilitiesText("");
      setReason("");
      setAdvisory("");
      setParseFeedback("");
      setPosterPreviewUrl("");
      setGeocodeProgress("");
      onClose();
    } catch (error) {
      setErrorMessage(
        getReadableFirestoreError(
          error,
          "Gagal menyimpan pengumuman ke database."
        )
      );
    } finally {
      setIsSubmitting(false);
      setGeocodeProgress("");
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-input-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--pls-divider)] pb-4">
              <div>
                <h2
                  id="modal-input-title"
                  className="text-lg font-bold text-[var(--pls-text)]"
                >
                  {isEditMode
                    ? "Edit Pengumuman Pemadaman"
                    : "Input Pengumuman Pemadaman"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--pls-text-muted)]">
                  {isEditMode
                    ? "Perbarui jadwal, rentang jam, atau daftar lokasi terdampak lalu simpan perubahan ke database real-time."
                    : "Unggah poster/gambar pengumuman PLN, tempel teks WhatsApp, atau isi formulir manual. Data tersimpan real-time dan dipetakan ke peta Samarinda."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting || isParsingImage}
                aria-label="Tutup jendela input"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[var(--pls-text-subtle)] transition-colors hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)] disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {!user ? (
              <div className="mt-5 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-5 text-center">
                <p className="text-sm font-semibold text-[var(--pls-text)]">
                  Masuk Pengelola untuk Mengakses Menu Input
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--pls-text-muted)]">
                  Masuk dengan akun Google pengelola untuk menerbitkan atau
                  memperbarui jadwal pemadaman di database real-time.
                </p>
                {authError && (
                  <div
                    role="alert"
                    className="mx-auto mt-3 max-w-md rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
                  >
                    {authError}
                  </div>
                )}
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authLoading}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-cyan-700/20 transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {authLoading ? "Menghubungkan..." : "Masuk dengan Google"}
                  </span>
                </button>
              </div>
            ) : !isAdmin ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 text-center dark:border-amber-800/60 dark:bg-amber-950/45">
                <p className="text-sm font-semibold text-[var(--pls-text)]">
                  Akun bukan pengelola ({user.email})
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--pls-text-muted)]">
                  Hanya akun pengelola terverifikasi yang memiliki izin untuk
                  menambahkan atau mengubah jadwal pemadaman.
                </p>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-2 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Keluar &amp; Ganti Akun</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-[var(--pls-text)]">
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span className="font-medium">
                      Masuk sebagai {user.displayName || user.email}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isSyncedFromFirestore && onSeedInitialData && (
                      <button
                        type="button"
                        onClick={onSeedInitialData}
                        disabled={isSeeding}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#007A91] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#005B6E] disabled:opacity-60"
                      >
                        <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isSeeding
                            ? "Menyimpan..."
                            : "Simpan 4 Jadwal Awal"}
                        </span>
                      </button>
                    )}
                    {isSyncedFromFirestore &&
                      expiredActiveCount > 0 &&
                      onCompleteExpired && (
                        <button
                          type="button"
                          onClick={onCompleteExpired}
                          disabled={isCompletingExpired || isSubmitting}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                        >
                          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isCompletingExpired
                              ? "Menyelesaikan..."
                              : `Selesaikan Jadwal Lewat (${expiredActiveCount})`}
                          </span>
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={!Array.isArray(allOutages) || allOutages.length === 0}
                      onClick={() => exportOutagesToCsv(allOutages)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-200 bg-[var(--pls-surface)] px-2.5 py-1 text-xs font-medium text-cyan-900 transition-colors hover:bg-cyan-50 disabled:opacity-50 dark:border-cyan-800/60 dark:text-cyan-200 dark:hover:bg-cyan-950/50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ekspor CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-1 text-xs font-medium text-[var(--pls-text-muted)] transition-colors hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="raw-announcement-paste"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pls-text)]"
                    >
                      <Sparkles
                        className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <span>Impor Cepat: Poster Gambar atau Teks WhatsApp</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isParsingImage || isSubmitting}
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-950 transition-colors hover:bg-cyan-100 disabled:opacity-60 dark:border-cyan-800/60 dark:bg-cyan-950/55 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
                      >
                        {isParsingImage ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isParsingImage
                            ? "Membaca Poster..."
                            : "Impor Gambar / Poster"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isParsingImage || isSubmitting}
                        onClick={handleAutoParse}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)] disabled:opacity-60"
                      >
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Urai Teks Otomatis</span>
                      </button>
                    </div>
                  </div>

                  {posterPreviewUrl && (
                    <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] p-2">
                      <img
                        src={posterPreviewUrl}
                        alt="Pratinjau poster pengumuman PLN"
                        className="h-14 w-14 shrink-0 rounded-md object-cover ring-1 ring-[var(--pls-border)]"
                      />
                      <div className="min-w-0 flex-1 text-xs text-[var(--pls-text-muted)]">
                        <p className="font-semibold text-[var(--pls-text)]">
                          Poster pengumuman diunggah
                        </p>
                        <p className="truncate text-[11px]">
                          {isParsingImage
                            ? "Sedang mengekstrak tanggal, jam, unit, dan daftar jalan..."
                            : "Hasil ekstraksi telah diisikan ke formulir di bawah."}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPosterPreviewUrl("")}
                        aria-label="Hapus pratinjau poster"
                        className="rounded-lg p-1 text-[var(--pls-text-subtle)] hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <textarea
                    id="raw-announcement-paste"
                    rows={3}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder={SAMPLE_PASTE_PLACEHOLDER}
                    className="mt-2 w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] p-2.5 text-xs leading-relaxed text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:outline-none"
                  />
                  {parseFeedback && (
                    <p className="mt-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {parseFeedback}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="outage-title"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Judul Pengumuman
                    </label>
                    <input
                      id="outage-title"
                      type="text"
                      required
                      minLength={3}
                      maxLength={160}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="outage-status"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Status Publikasi
                    </label>
                    <select
                      id="outage-status"
                      value={status}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setStatus(nextVal);
                        if (nextVal === "completed") {
                          setRestorationStage("restored");
                        }
                      }}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                    >
                      <option value="scheduled">Pemadaman terjadwal</option>
                      <option value="citizen_report">Laporan Warga</option>
                      <option value="completed">Selesai</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="outage-category"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Kategori Penyebab
                    </label>
                    <select
                      id="outage-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                    >
                      <option value="maintenance">Pemeliharaan Terencana</option>
                      <option value="emergency">Gangguan / Darurat</option>
                      <option value="grid_work">Pekerjaan Jaringan</option>
                      <option value="citizen">Laporan Warga</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="outage-restoration-stage"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Tahap Pemulihan
                    </label>
                    <select
                      id="outage-restoration-stage"
                      value={status === "completed" ? "restored" : restorationStage}
                      onChange={(e) => setRestorationStage(e.target.value)}
                      disabled={status === "completed"}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none disabled:bg-[var(--pls-surface-muted)] disabled:opacity-65"
                    >
                      <option value="outage">Sedang Penanganan</option>
                      <option value="gradual_restoration">Pemulihan Bertahap</option>
                      <option value="testing">Uji Coba Penormalan</option>
                      <option value="restored">Aliran Sudah Pulih</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="outage-unit"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Unit PLN
                    </label>
                    <input
                      id="outage-unit"
                      type="text"
                      required
                      minLength={2}
                      maxLength={140}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="outage-date"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Tanggal
                    </label>
                    <input
                      id="outage-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="outage-start"
                        className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                      >
                        Jam Mulai (WITA)
                      </label>
                      <input
                        id="outage-start"
                        type="time"
                        required
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="outage-end"
                        className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                      >
                        Jam Selesai (WITA)
                      </label>
                      <input
                        id="outage-end"
                        type="time"
                        required
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-2.5 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {status === "completed" && (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="outage-actual-restored"
                        className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                      >
                        Jam Realisasi Listrik Pulih (WITA, Opsional)
                      </label>
                      <input
                        id="outage-actual-restored"
                        type="time"
                        value={actualRestoredAt}
                        onChange={(e) => setActualRestoredAt(e.target.value)}
                        className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:outline-none sm:w-52"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="outage-areas"
                      className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      <span>
                        Daftar Wilayah / Jalan Terdampak (1 per baris atau pisah
                        koma)
                      </span>
                      <span className="font-mono text-[11px] font-medium text-[var(--pls-text-subtle)] tabular-nums">
                        {
                          areasText
                            .split(/\n|,/)
                            .map((s) => s.trim())
                            .filter(Boolean).length
                        }
                        /50 lokasi · Otomatis ke pin peta
                      </span>
                    </label>
                    <textarea
                      id="outage-areas"
                      rows={4}
                      required
                      value={areasText}
                      onChange={(e) => setAreasText(e.target.value)}
                      placeholder="Jl. Gerilya&#10;Jl. Pelita&#10;Perumahan Griyatama"
                      className="w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] p-3 text-sm text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="outage-facilities"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Fasilitas Publik Terdampak (Opsional, pisah koma)
                    </label>
                    <input
                      id="outage-facilities"
                      type="text"
                      value={facilitiesText}
                      onChange={(e) => setFacilitiesText(e.target.value)}
                      placeholder="Mis. Puskesmas Lempake, SDN 005 Samarinda, Kantor Kelurahan"
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="outage-reason"
                      className="mb-1 block text-xs font-semibold text-[var(--pls-text-muted)]"
                    >
                      Keterangan / Penyebab (Opsional)
                    </label>
                    <input
                      id="outage-reason"
                      type="text"
                      maxLength={600}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Mis. Gangguan dan pemeliharaan pembangkit"
                      className="min-h-[42px] w-full rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-2 text-sm text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:outline-none"
                    />
                  </div>
                </div>

                {geocodeProgress && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
                    <MapPinned className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{geocodeProgress}</span>
                  </div>
                )}

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse gap-2 border-t border-[var(--pls-divider)] pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-2 text-sm font-medium text-[var(--pls-text)] hover:bg-[var(--pls-surface-hover)]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || isParsingImage}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-cyan-700/20 transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:opacity-60"
                  >
                    <MapPinned className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isSubmitting
                        ? "Memproses & Menyimpan..."
                        : isEditMode
                          ? "Simpan Perubahan Jadwal"
                          : "Simpan & Tampilkan di Peta"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
