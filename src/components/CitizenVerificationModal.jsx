import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  LocateFixed,
  LogIn,
  MapPin,
  Radio,
  Trash2,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import {
  getAreaMarkerCoordinate,
  resolveAreaPins,
} from "../services/geocodingService.js";
import {
  createCitizenVerification,
  deleteCitizenVerification,
  formatVerificationRelativeTime,
  isWithinSamarindaBounds,
  updateCitizenVerification,
} from "../services/verificationService.js";
import {
  DISTRICT_LIST,
  getAreaDistrictId,
  SAMARINDA_DISTRICTS,
} from "../utils/districtMatcher.js";

export default function CitizenVerificationModal({
  isOpen,
  onClose,
  preset = null,
  activeOutages = [],
  user,
  onSignIn,
  authLoading,
  authError,
  userVerifications = [],
  onVerificationCreated,
}) {
  const [condition, setCondition] = useState("outage");
  const [areaName, setAreaName] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [districtTouched, setDistrictTouched] = useState(false);
  const [relatedScheduleTitle, setRelatedScheduleTitle] = useState("");
  const [note, setNote] = useState("");
  const [reporterLabel, setReporterLabel] = useState("");
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [mutatingId, setMutatingId] = useState(null);

  const isVerifiedSignedIn = Boolean(user?.uid && user?.emailVerified);

  const suggestedAreas = useMemo(() => {
    if (Array.isArray(preset?.candidateAreas) && preset.candidateAreas.length > 0) {
      return preset.candidateAreas.slice(0, 8);
    }
    const collected = [];
    const seen = new Set();
    for (const outage of activeOutages) {
      if (outage.status === "completed") continue;
      for (const area of outage.areas || []) {
        const key = area.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          collected.push(area);
          if (collected.length >= 8) return collected;
        }
      }
    }
    return collected;
  }, [preset, activeOutages]);

  useEffect(() => {
    if (!isOpen) return undefined;
    setCondition(preset?.condition === "power_on" ? "power_on" : "outage");
    setAreaName(preset?.areaName || "");
    setDistrictId(preset?.district || "");
    setDistrictTouched(Boolean(preset?.district));
    setRelatedScheduleTitle(preset?.relatedScheduleTitle || "");
    setNote("");
    setGpsCoords(null);
    setGpsError("");
    setSubmitError("");

    const defaultName = user?.displayName
      ? user.displayName.split(" ")[0]
      : "Warga Samarinda";
    setReporterLabel(defaultName);

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, preset, user, onClose]);

  useEffect(() => {
    if (!isOpen || districtTouched || !areaName.trim()) return;
    const detected = getAreaDistrictId(areaName.trim(), "");
    if (detected && detected !== "lainnya") {
      setDistrictId(detected);
    }
  }, [areaName, districtTouched, isOpen]);

  function handleUseMyGps() {
    setGpsError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Perangkat atau browser tidak mendukung layanan lokasi GPS.");
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));

        if (!isWithinSamarindaBounds(lat, lng)) {
          setGpsLoading(false);
          setGpsError(
            "Koordinat GPS terdeteksi di luar wilayah Samarinda & sekitarnya. Ketik nama jalan/perumahan secara manual."
          );
          return;
        }

        setGpsCoords({ lat, lng, source: "GPS Perangkat" });

        if (!areaName.trim()) {
          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`,
              { headers: { Accept: "application/json" } }
            );
            if (resp.ok) {
              const data = await resp.json();
              const road =
                data?.address?.road ||
                data?.address?.suburb ||
                data?.address?.village ||
                data?.address?.neighbourhood ||
                "";
              if (road) {
                setAreaName(road);
              }
            }
          } catch {
            // Biarkan pengguna mengisi nama lokasi sendiri jika reverse geocode gagal
          }
        }
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) {
          setGpsError("Izin GPS ditolak. Anda tetap bisa mengetik nama jalan/area secara manual.");
        } else {
          setGpsError("Tidak dapat mengambil lokasi GPS saat ini.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    if (!isVerifiedSignedIn) {
      setSubmitError("Silakan masuk dengan akun Google terlebih dahulu untuk mengirim konfirmasi.");
      return;
    }

    const trimmedArea = areaName.trim();
    if (trimmedArea.length < 2) {
      setSubmitError("Masukkan nama jalan, perumahan, atau wilayah Anda terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      let resolvedLat = gpsCoords?.lat;
      let resolvedLng = gpsCoords?.lng;
      let resolvedSource = gpsCoords?.source || "";

      if (!Number.isFinite(resolvedLat) || !Number.isFinite(resolvedLng)) {
        const localPin = getAreaMarkerCoordinate(trimmedArea);
        if (localPin && !localPin.isInitialCenterMarker) {
          resolvedLat = localPin.lat;
          resolvedLng = localPin.lng;
          resolvedSource = localPin.source;
        } else {
          const { pins } = await resolveAreaPins([trimmedArea]);
          const firstPin = pins[0] || localPin;
          resolvedLat = firstPin?.lat;
          resolvedLng = firstPin?.lng;
          resolvedSource = firstPin?.source || "Titik pusat Samarinda (penanda awal)";
        }
      }

      const districtLabel =
        districtId && SAMARINDA_DISTRICTS[districtId]
          ? SAMARINDA_DISTRICTS[districtId].label
          : "";

      const docId = await createCitizenVerification(
        {
          condition,
          areaName: trimmedArea,
          district: districtLabel,
          relatedScheduleTitle: relatedScheduleTitle.trim(),
          lat: resolvedLat,
          lng: resolvedLng,
          coordinateSource: resolvedSource,
          note: note.trim(),
          reporterLabel: reporterLabel.trim() || "Warga Samarinda",
          strictGpsBounds: Boolean(gpsCoords),
        },
        user
      );

      onVerificationCreated?.(docId);
      onClose?.();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan konfirmasi warga. Silakan coba lagi."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleExisting(item) {
    setMutatingId(item.id);
    try {
      const nextCondition =
        item.condition === "outage" ? "power_on" : "outage";
      await updateCitizenVerification(item.id, nextCondition, item.note || "");
    } catch {
      setSubmitError("Gagal memperbarui status verifikasi.");
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteExisting(itemId) {
    setMutatingId(itemId);
    try {
      await deleteCitizenVerification(itemId);
    } catch {
      setSubmitError("Gagal menghapus laporan verifikasi.");
    } finally {
      setMutatingId(null);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="citizen-verification-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-cyan-100 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-[#007A91] ring-1 ring-cyan-200/80">
                  <Radio className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="citizen-verification-title"
                    className="text-base font-bold text-slate-900 sm:text-lg"
                  >
                    Verifikasi Kondisi Listrik Warga
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Konfirmasikan apakah listrik di area Anda benar-benar padam
                    atau masih menyala agar tampil di layer peta{" "}
                    <strong className="font-semibold text-slate-800">
                      verifikasi warga
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup form verifikasi warga"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {!isVerifiedSignedIn && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/85 p-3.5 text-xs text-amber-950">
                <p className="font-semibold">
                  Masuk dengan Google diperlukan sebelum mengirim verifikasi
                </p>
                <p className="mt-1 leading-relaxed text-amber-900">
                  Akun Google terverifikasi menjaga keaslian laporan warga dan
                  memungkinkan Anda mengubah atau menghapus status jika listrik
                  sudah menyala kembali. Email Anda tidak ditampilkan ke publik.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authLoading}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#007A91] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005B6E] disabled:opacity-60"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {authLoading
                        ? "Menghubungkan..."
                        : "Masuk dengan Google"}
                    </span>
                  </button>
                  {authError && (
                    <span className="text-xs font-medium text-red-700">
                      {authError}
                    </span>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Pilihan Kondisi Nyata */}
              <fieldset>
                <legend className="text-xs font-bold text-slate-800">
                  1. Kondisi Listrik di Area Anda Saat Ini
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={condition === "outage"}
                    onClick={() => setCondition("outage")}
                    className={`flex min-h-[58px] items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      condition === "outage"
                        ? "border-red-500 bg-red-50/90 ring-2 ring-red-500/20"
                        : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/40"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        condition === "outage"
                          ? "bg-red-600 text-white"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      <ZapOff className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 sm:text-sm">
                        Benar-benar Padam
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        Aliran listrik sedang mati di lokasi ini
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-pressed={condition === "power_on"}
                    onClick={() => setCondition("power_on")}
                    className={`flex min-h-[58px] items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      condition === "power_on"
                        ? "border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-500/20"
                        : "border-slate-200 bg-white hover:border-emerald-200 hover:bg-emerald-50/40"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        condition === "power_on"
                          ? "bg-emerald-600 text-white"
                          : "bg-emerald-50 text-emerald-600"
                      }`}
                    >
                      <Zap className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 sm:text-sm">
                        Masih Menyala / Pulih
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        Listrik masih menyala atau sudah normal kembali
                      </div>
                    </div>
                  </button>
                </div>
              </fieldset>

              {/* Lokasi / Nama Jalan */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="verification-area-input"
                    className="text-xs font-bold text-slate-800"
                  >
                    2. Nama Jalan, Perumahan, atau Wilayah
                  </label>
                  <button
                    type="button"
                    onClick={handleUseMyGps}
                    disabled={gpsLoading}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-900 transition-colors hover:bg-cyan-100 disabled:opacity-60"
                  >
                    <LocateFixed className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                    <span>
                      {gpsLoading ? "Mengambil GPS..." : "Gunakan GPS Saya"}
                    </span>
                  </button>
                </div>

                <input
                  id="verification-area-input"
                  type="text"
                  required
                  maxLength={160}
                  value={areaName}
                  onChange={(e) => {
                    setAreaName(e.target.value);
                    if (gpsCoords) setGpsCoords(null);
                  }}
                  placeholder="Contoh: Jl. Perjuangan, Perumahan Bengkuring, Jl. Pelita 6"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none"
                />

                {gpsCoords && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-cyan-200 bg-cyan-50/70 px-3 py-1.5 text-[11px] text-cyan-950">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <MapPin className="h-3.5 w-3.5 text-[#007A91]" aria-hidden="true" />
                      Titik GPS terkunci: {gpsCoords.lat}, {gpsCoords.lng}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGpsCoords(null)}
                      className="font-semibold text-[#007A91] underline hover:text-cyan-950"
                    >
                      Hapus GPS
                    </button>
                  </div>
                )}

                {gpsError && (
                  <p className="mt-1.5 text-xs text-red-700">{gpsError}</p>
                )}

                {suggestedAreas.length > 0 && (
                  <div className="mt-2">
                    <span className="block text-[11px] font-medium text-slate-500">
                      Pilih cepat dari daftar area jadwal:
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {suggestedAreas.map((area) => (
                        <button
                          key={area}
                          type="button"
                          onClick={() => {
                            setAreaName(area);
                            setGpsCoords(null);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            areaName.trim().toLowerCase() === area.toLowerCase()
                              ? "border-[#007A91] bg-[#007A91] text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:bg-cyan-50"
                          }`}
                        >
                          {area}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Kecamatan & Nama Tampilan Pelapor */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="verification-district-select"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Kecamatan (opsional)
                  </label>
                  <select
                    id="verification-district-select"
                    value={districtId}
                    onChange={(e) => {
                      setDistrictId(e.target.value);
                      setDistrictTouched(true);
                    }}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#007A91] focus:bg-white focus:outline-none sm:text-sm"
                  >
                    <option value="">Otomatis / Lainnya</option>
                    {DISTRICT_LIST.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="verification-reporter-input"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Nama Tampilan Pelapor
                  </label>
                  <input
                    id="verification-reporter-input"
                    type="text"
                    maxLength={60}
                    value={reporterLabel}
                    onChange={(e) => setReporterLabel(e.target.value)}
                    placeholder="Contoh: Warga RT 14 / Budi"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {/* Catatan Singkat */}
              <div>
                <label
                  htmlFor="verification-note-input"
                  className="block text-xs font-bold text-slate-800"
                >
                  Catatan Tambahan (opsional)
                </label>
                <textarea
                  id="verification-note-input"
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Padam sejak pukul 17.15 WITA, atau di Gang 3 masih menyala normal."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none sm:text-sm"
                />
              </div>

              {relatedScheduleTitle && (
                <p className="text-[11px] text-slate-500">
                  Terkait jadwal:{" "}
                  <span className="font-semibold text-slate-700">
                    {relatedScheduleTitle}
                  </span>
                </p>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !isVerifiedSignedIn}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006B80] to-[#008EA8] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-cyan-700/20 transition-all hover:from-[#005B6E] hover:to-[#007A91] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? "Menyimpan ke Layer Peta..."
                      : "Kirim ke Layer Verifikasi Warga"}
                  </span>
                </button>
              </div>
            </form>

            {isVerifiedSignedIn && userVerifications.length > 0 && (
              <div className="mt-5 border-t border-slate-200/80 pt-4">
                <h3 className="text-xs font-bold text-slate-800">
                  Laporan Verifikasi Anda ({userVerifications.length})
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Ubah status jika kondisi listrik di lokasi Anda sudah berubah.
                </p>
                <ul className="mt-2.5 space-y-2">
                  {userVerifications.map((item) => {
                    const isOutage = item.condition === "outage";
                    const busy = mutatingId === item.id;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-slate-900">
                            {item.areaName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            <span
                              className={`font-semibold ${
                                isOutage ? "text-red-700" : "text-emerald-700"
                              }`}
                            >
                              {isOutage ? "Padam" : "Masih Menyala"}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatVerificationRelativeTime(
                                item.updatedAtIso || item.createdAtIso
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleExisting(item)}
                            className="min-h-[34px] rounded-lg border border-cyan-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-cyan-900 transition-colors hover:bg-cyan-50 disabled:opacity-50"
                          >
                            {isOutage ? "Ubah ke Menyala" : "Ubah ke Padam"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteExisting(item.id)}
                            aria-label={`Hapus verifikasi ${item.areaName}`}
                            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
