import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase.js";
import {
  INITIAL_OUTAGES,
  SCHEDULE_CHANGE_NOTE,
  STATUS_CONFIG,
} from "../data/outages.js";
import { getAreaMarkerCoordinate } from "./geocodingService.js";
import {
  formatIndonesianDate,
  formatLastUpdated,
  formatTimeRangeWita,
  getTimeHours,
  getWitaClockInfo,
  getWitaTodayIso,
} from "../utils/dateFormatter.js";
import { sanitizeHttpUrl } from "../utils/urlSanitizer.js";

const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
};

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getReadableFirestoreError(
  error,
  fallbackMessage = "Terjadi kendala saat menyimpan data. Silakan coba lagi."
) {
  if (!error) return fallbackMessage;
  const rawMessage = error instanceof Error ? error.message : String(error);
  let extracted = rawMessage;

  if (rawMessage.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawMessage);
      if (parsed && typeof parsed.error === "string") {
        extracted = parsed.error;
      }
    } catch {
      // Gunakan pesan asli jika bukan JSON valid
    }
  }

  const lower = extracted.toLowerCase();
  if (lower.includes("permission-denied") || lower.includes("missing or insufficient permissions")) {
    return "Anda tidak memiliki izin untuk mengubah data ini. Pastikan akun sudah masuk dan terverifikasi.";
  }
  if (lower.includes("unauthenticated")) {
    return "Sesi login berakhir. Silakan masuk ulang dengan akun Google Anda.";
  }
  if (lower.includes("unavailable") || lower.includes("network") || lower.includes("offline")) {
    return "Koneksi ke server terputus. Periksa jaringan internet Anda lalu coba lagi.";
  }
  if (lower.includes("not-found")) {
    return "Data yang dimaksud sudah tidak tersedia atau telah dihapus.";
  }
  if (lower.includes("resource-exhausted")) {
    return "Permintaan sedang padat. Tunggu beberapa saat lalu coba lagi.";
  }

  return extracted && !extracted.trim().startsWith("{")
    ? extracted
    : fallbackMessage;
}

function normalizeStrictIsoDate(value) {
  const raw = String(value || "").trim();
  if (/^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(raw)) {
    return raw;
  }
  return getWitaTodayIso();
}

function normalizeStrictTime(value, fallback) {
  const raw = String(value || "").trim();
  const match = raw.match(/^([01]\d|2[0-4]):([0-5]\d)$/);
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh === 24 && mm > 0) return fallback;
  return raw;
}

function normalizeTimestamp(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (typeof value?.seconds === "number") {
    return new Date(value.seconds * 1000).toISOString();
  }
  return value;
}

function attachKnownPins(areas, existingPins = []) {
  const pinMap = new Map();
  if (Array.isArray(existingPins)) {
    for (const pin of existingPins) {
      if (pin && pin.name && Number.isFinite(pin.lat) && Number.isFinite(pin.lng)) {
        pinMap.set(pin.name, pin);
      }
    }
  }

  return areas
    .map((area) => getAreaMarkerCoordinate(area, pinMap.get(area) || null))
    .filter(Boolean);
}

const OUTAGES_CACHE_KEY = "pls_cached_outages_v1";

export function saveCachedOutages(items) {
  if (typeof window === "undefined" || !Array.isArray(items)) return;
  try {
    window.localStorage.setItem(OUTAGES_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan lokal penuh atau tidak tersedia
  }
}

function isValidOutageId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function loadCachedOutages() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OUTAGES_CACHE_KEY);
    if (!raw || raw.length > 500_000) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          isValidOutageId(item.id) &&
          typeof item.title === "string" &&
          ["scheduled", "citizen_report", "completed"].includes(item.status) &&
          Array.isArray(item.areas)
      )
      .slice(0, 120)
      .map((item) => {
        const cleanAreas = item.areas
          .filter((a) => typeof a === "string" && a.trim().length > 0)
          .map((a) => a.trim().slice(0, 160))
          .slice(0, 50);
        const safeUrl = sanitizeHttpUrl(item.source_url);
        const normalized = {
          id: item.id,
          title: item.title.trim().slice(0, 160),
          status: item.status,
          unit:
            typeof item.unit === "string" && item.unit.trim()
              ? item.unit.trim().slice(0, 140)
              : "PLN ULP Samarinda Ilir",
          date: normalizeStrictIsoDate(item.date),
          start_time: normalizeStrictTime(item.start_time, "09:00"),
          end_time: normalizeStrictTime(item.end_time, "13:00"),
          timezone: "Asia/Makassar",
          areas: cleanAreas,
          areaPins: attachKnownPins(
            cleanAreas,
            Array.isArray(item.areaPins) ? item.areaPins : []
          ),
          schedule_may_change:
            typeof item.schedule_may_change === "boolean"
              ? item.schedule_may_change
              : true,
        };
        if (typeof item.reason === "string" && item.reason.trim()) {
          normalized.reason = item.reason.trim().slice(0, 600);
        }
        if (typeof item.advisory === "string" && item.advisory.trim()) {
          normalized.advisory = item.advisory.trim().slice(0, 500);
        }
        if (
          typeof item.schedule_change_note === "string" &&
          item.schedule_change_note.trim()
        ) {
          normalized.schedule_change_note = item.schedule_change_note
            .trim()
            .slice(0, 400);
        }
        if (typeof item.source_label === "string" && item.source_label.trim()) {
          normalized.source_label = item.source_label.trim().slice(0, 240);
        }
        if (safeUrl) {
          normalized.source_url = safeUrl;
        }
        if (
          ["maintenance", "emergency", "grid_work", "citizen"].includes(
            item.category
          )
        ) {
          normalized.category = item.category;
        }
        if (Array.isArray(item.affected_facilities)) {
          const facilities = item.affected_facilities
            .filter((f) => typeof f === "string" && f.trim().length >= 2)
            .map((f) => f.trim().slice(0, 100))
            .slice(0, 15);
          if (facilities.length > 0) {
            normalized.affected_facilities = facilities;
          }
        }
        if (
          ["outage", "gradual_restoration", "testing", "restored"].includes(
            item.restoration_stage
          )
        ) {
          normalized.restoration_stage = item.restoration_stage;
        }
        if (
          typeof item.actual_restored_at === "string" &&
          item.actual_restored_at.trim()
        ) {
          normalized.actual_restored_at = item.actual_restored_at
            .trim()
            .slice(0, 40);
        }
        if (typeof item.last_updated === "string" && item.last_updated.trim()) {
          normalized.last_updated = item.last_updated.trim().slice(0, 40);
        }
        if (typeof item.createdBy === "string" && item.createdBy.trim()) {
          normalized.createdBy = item.createdBy.trim().slice(0, 128);
        }
        return normalized;
      })
      .filter((item) => item.areas.length > 0);
  } catch {
    return [];
  }
}

/**
 * Langganan real-time ke koleksi Firestore `outages`.
 */
export function subscribeToOutages(onData, onError) {
  const pathForOnSnapshot = "outages";
  const outagesQuery = query(
    collection(db, pathForOnSnapshot),
    where("timezone", "==", "Asia/Makassar"),
    limit(120)
  );

  return onSnapshot(
    outagesQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const areas = Array.isArray(data.areas) ? data.areas : [];
        return {
          id: docSnap.id,
          ...data,
          areas,
          areaPins: attachKnownPins(areas, data.areaPins),
          last_updated: normalizeTimestamp(data.updatedAt) || normalizeTimestamp(data.createdAt),
        };
      });

      items.sort((a, b) => {
        if (a.date !== b.date) {
          return String(b.date || "").localeCompare(String(a.date || ""));
        }
        return String(a.start_time || "").localeCompare(String(b.start_time || ""));
      });

      saveCachedOutages(items);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, pathForOnSnapshot);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

/**
 * Menyimpan pengumuman baru atau laporan warga ke Firestore secara real-time.
 */
export async function createOutage(outageInput, user) {
  if (!user?.uid) {
    throw new Error("Pengguna harus masuk terlebih dahulu.");
  }

  const sanitizedAreas = (outageInput.areas || [])
    .map((item) => String(item).trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 50);

  if (sanitizedAreas.length === 0) {
    throw new Error("Minimal satu lokasi terdampak harus diisi.");
  }

  const sanitizedPins = (outageInput.areaPins || [])
    .filter(
      (pin) =>
        pin &&
        typeof pin.name === "string" &&
        Number.isFinite(Number(pin.lat)) &&
        Number.isFinite(Number(pin.lng))
    )
    .slice(0, 50)
    .map((pin) => ({
      name: String(pin.name).slice(0, 160),
      lat: Number(pin.lat),
      lng: Number(pin.lng),
      displayName: String(pin.displayName || pin.name).slice(0, 240),
      source: String(pin.source || "OpenStreetMap Nominatim").slice(0, 100),
      isInitialCenterMarker: Boolean(pin.isInitialCenterMarker),
    }));

  const prefix =
    outageInput.status === "citizen_report" ? "report" : "scheduled";
  const safeDate = normalizeStrictIsoDate(outageInput.date);
  const docId = `${prefix}-${safeDate}-${Date.now()}`;
  if (!isValidOutageId(docId)) {
    throw new Error("ID pengumuman tidak valid.");
  }
  const path = `outages/${docId}`;
  const allowedStatus = ["scheduled", "citizen_report", "completed"].includes(
    outageInput.status
  )
    ? outageInput.status
    : "scheduled";

  const payload = {
    title: String(outageInput.title || "Penghentian sementara aliran listrik")
      .trim()
      .slice(0, 160),
    status: allowedStatus,
    unit: String(outageInput.unit || "PLN ULP Samarinda Ilir")
      .trim()
      .slice(0, 140),
    date: safeDate,
    start_time: normalizeStrictTime(outageInput.start_time, "09:00"),
    end_time: normalizeStrictTime(outageInput.end_time, "13:00"),
    timezone: "Asia/Makassar",
    areas: sanitizedAreas,
    areaPins: attachKnownPins(sanitizedAreas, sanitizedPins),
    schedule_may_change: outageInput.schedule_may_change ?? true,
    source_label: String(
      outageInput.source_label ||
        "Diinputkan langsung melalui dashboard Pantau Listrik Samarinda"
    )
      .trim()
      .slice(0, 240),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (outageInput.reason?.trim()) {
    payload.reason = outageInput.reason.trim().slice(0, 600);
  }
  if (outageInput.advisory?.trim()) {
    payload.advisory = outageInput.advisory.trim().slice(0, 500);
  }
  if (outageInput.schedule_change_note?.trim()) {
    payload.schedule_change_note = outageInput.schedule_change_note
      .trim()
      .slice(0, 400);
  }
  if (outageInput.source_url?.trim()) {
    const safeUrl = sanitizeHttpUrl(outageInput.source_url);
    if (!safeUrl) {
      throw new Error("Tautan rujukan harus berupa URL http:// atau https:// yang valid.");
    }
    payload.source_url = safeUrl;
  }
  if (
    outageInput.category &&
    ["maintenance", "emergency", "grid_work", "citizen"].includes(
      outageInput.category
    )
  ) {
    payload.category = outageInput.category;
  }
  if (Array.isArray(outageInput.affected_facilities)) {
    const facilities = outageInput.affected_facilities
      .map((f) => String(f || "").trim().slice(0, 100))
      .filter((f) => f.length >= 2)
      .slice(0, 15);
    if (facilities.length > 0) {
      payload.affected_facilities = facilities;
    }
  }
  if (
    outageInput.restoration_stage &&
    ["outage", "gradual_restoration", "testing", "restored"].includes(
      outageInput.restoration_stage
    )
  ) {
    payload.restoration_stage = outageInput.restoration_stage;
  }
  if (
    typeof outageInput.actual_restored_at === "string" &&
    outageInput.actual_restored_at.trim().length >= 4
  ) {
    payload.actual_restored_at = outageInput.actual_restored_at
      .trim()
      .slice(0, 40);
  }

  try {
    await setDoc(doc(db, "outages", docId), payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Memperbarui isi jadwal pengumuman yang sudah terbit di Firestore.
 */
export async function updateOutage(outageId, outageInput) {
  if (!isValidOutageId(outageId)) {
    throw new Error("ID pengumuman tidak valid.");
  }

  const sanitizedAreas = (outageInput.areas || [])
    .map((item) => String(item).trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 50);

  if (sanitizedAreas.length === 0) {
    throw new Error("Minimal satu lokasi terdampak harus diisi.");
  }

  const sanitizedPins = (outageInput.areaPins || [])
    .filter(
      (pin) =>
        pin &&
        typeof pin.name === "string" &&
        Number.isFinite(Number(pin.lat)) &&
        Number.isFinite(Number(pin.lng))
    )
    .slice(0, 50)
    .map((pin) => ({
      name: String(pin.name).slice(0, 160),
      lat: Number(pin.lat),
      lng: Number(pin.lng),
      displayName: String(pin.displayName || pin.name).slice(0, 240),
      source: String(pin.source || "OpenStreetMap Nominatim").slice(0, 100),
      isInitialCenterMarker: Boolean(pin.isInitialCenterMarker),
    }));

  const safeDate = normalizeStrictIsoDate(outageInput.date);

  const payload = {
    title: String(outageInput.title || "Penghentian sementara aliran listrik")
      .trim()
      .slice(0, 160),
    status: outageInput.status || "scheduled",
    unit: String(outageInput.unit || "PLN ULP Samarinda Ilir")
      .trim()
      .slice(0, 140),
    date: safeDate,
    start_time: normalizeStrictTime(outageInput.start_time, "09:00"),
    end_time: normalizeStrictTime(outageInput.end_time, "13:00"),
    timezone: "Asia/Makassar",
    areas: sanitizedAreas,
    areaPins: attachKnownPins(sanitizedAreas, sanitizedPins),
    schedule_may_change: outageInput.schedule_may_change ?? true,
    reason: outageInput.reason?.trim()
      ? outageInput.reason.trim().slice(0, 600)
      : deleteField(),
    advisory: outageInput.advisory?.trim()
      ? outageInput.advisory.trim().slice(0, 500)
      : deleteField(),
    schedule_change_note: outageInput.schedule_change_note?.trim()
      ? outageInput.schedule_change_note.trim().slice(0, 400)
      : deleteField(),
    source_url: outageInput.source_url?.trim()
      ? sanitizeHttpUrl(outageInput.source_url) || deleteField()
      : deleteField(),
    updatedAt: serverTimestamp(),
  };

  if (outageInput.source_url?.trim() && !sanitizeHttpUrl(outageInput.source_url)) {
    throw new Error("Tautan rujukan harus berupa URL http:// atau https:// yang valid.");
  }

  if (outageInput.source_label?.trim()) {
    payload.source_label = outageInput.source_label.trim().slice(0, 240);
  }
  if (
    outageInput.category &&
    ["maintenance", "emergency", "grid_work", "citizen"].includes(
      outageInput.category
    )
  ) {
    payload.category = outageInput.category;
  }
  if (Array.isArray(outageInput.affected_facilities)) {
    const facilities = outageInput.affected_facilities
      .map((f) => String(f || "").trim().slice(0, 100))
      .filter((f) => f.length >= 2)
      .slice(0, 15);
    payload.affected_facilities =
      facilities.length > 0 ? facilities : deleteField();
  }
  if (
    outageInput.restoration_stage &&
    ["outage", "gradual_restoration", "testing", "restored"].includes(
      outageInput.restoration_stage
    )
  ) {
    payload.restoration_stage = outageInput.restoration_stage;
  }
  if (typeof outageInput.actual_restored_at === "string") {
    const trimmedRestored = outageInput.actual_restored_at.trim().slice(0, 40);
    payload.actual_restored_at =
      trimmedRestored.length >= 4 ? trimmedRestored : deleteField();
  }

  const path = `outages/${outageId}`;
  try {
    await updateDoc(doc(db, "outages", outageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Memperbarui status pengumuman (misalnya menjadi "completed" / Selesai).
 */
export async function updateOutageStatus(outageId, nextStatus, extra = {}) {
  if (!isValidOutageId(outageId)) {
    throw new Error("ID pengumuman tidak valid.");
  }
  if (!["scheduled", "citizen_report", "completed"].includes(nextStatus)) {
    throw new Error("Status pengumuman tidak valid.");
  }
  const path = `outages/${outageId}`;
  const updates = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };

  if (nextStatus === "completed") {
    updates.restoration_stage = "restored";
    updates.actual_restored_at =
      typeof extra?.actual_restored_at === "string" &&
      extra.actual_restored_at.trim().length >= 4
        ? extra.actual_restored_at.trim().slice(0, 40)
        : new Date().toISOString();
  }

  try {
    await updateDoc(doc(db, "outages", outageId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Memperbarui tahap pemulihan bertahap pada jadwal aktif (untuk admin/pengelola).
 */
export async function updateOutageRestorationStage(outageId, nextStage) {
  if (!isValidOutageId(outageId)) {
    throw new Error("ID pengumuman tidak valid.");
  }
  if (
    !["outage", "gradual_restoration", "testing", "restored"].includes(
      nextStage
    )
  ) {
    throw new Error("Tahap pemulihan tidak valid.");
  }
  const path = `outages/${outageId}`;
  try {
    await updateDoc(doc(db, "outages", outageId), {
      restoration_stage: nextStage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Menghapus pengumuman dari Firestore.
 */
export async function deleteOutage(outageId) {
  if (!isValidOutageId(outageId)) {
    throw new Error("ID pengumuman tidak valid.");
  }
  const path = `outages/${outageId}`;
  try {
    await deleteDoc(doc(db, "outages", outageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Mengembalikan daftar jadwal aktif yang tanggal dan jam selesainya (WITA) sudah terlewat.
 */
export function getExpiredActiveOutages(outages, nowDate = new Date()) {
  if (!Array.isArray(outages) || outages.length === 0) return [];
  const clock = getWitaClockInfo(nowDate);

  return outages.filter((item) => {
    if (!item || !item.id || item.status === "completed") return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) return false;

    if (item.date < clock.dateIso) return true;
    if (item.date > clock.dateIso) return false;

    const startMinutes = Math.round(getTimeHours(item.start_time) * 60);
    const rawEndMinutes = Math.round(getTimeHours(item.end_time) * 60);
    const endMinutes =
      rawEndMinutes > startMinutes
        ? rawEndMinutes
        : Math.min(1440, startMinutes + 60);

    return clock.minutesOfDay >= endMinutes;
  });
}

/**
 * Menandai seluruh jadwal aktif yang sudah lewat waktu menjadi "completed" secara batch.
 */
export async function markExpiredOutagesCompleted(outages) {
  const targets = getExpiredActiveOutages(outages);
  if (targets.length === 0) return 0;

  const chunkSize = 400;
  const restoredIso = new Date().toISOString();
  try {
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, "outages", item.id), {
          status: "completed",
          restoration_stage: "restored",
          actual_restored_at: restoredIso,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "outages");
  }
}

/**
 * Mengunggah 4 jadwal awal PLN ULP Samarinda Ilir beserta koordinat OpenStreetMap
 * ke Firestore agar tersinkronisasi secara real-time untuk semua pengguna.
 */
export async function seedInitialOutages(user) {
  if (!user?.uid) {
    throw new Error("Hanya pengelola yang masuk dapat memuat jadwal awal.");
  }

  const batch = writeBatch(db);
  for (const item of INITIAL_OUTAGES) {
    const docRef = doc(db, "outages", item.id);
    const pins = attachKnownPins(item.areas, item.areaPins || []);
    const payload = {
      title: item.title.slice(0, 160),
      status: item.status,
      unit: item.unit.slice(0, 140),
      date: item.date,
      start_time: item.start_time,
      end_time: item.end_time,
      timezone: "Asia/Makassar",
      areas: item.areas.slice(0, 50),
      areaPins: pins,
      schedule_may_change: Boolean(item.schedule_may_change),
      source_label: item.source_label.slice(0, 240),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (item.reason) payload.reason = item.reason.slice(0, 600);
    if (item.advisory) payload.advisory = item.advisory.slice(0, 500);
    if (item.schedule_change_note) {
      payload.schedule_change_note = item.schedule_change_note.slice(0, 400);
    }
    if (item.source_url) payload.source_url = item.source_url.slice(0, 300);

    batch.set(docRef, payload);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "outages");
  }
}

/**
 * Menyusun ringkasan teks pengumuman untuk disalin atau dibagikan.
 */
export function buildOutageSummaryText(outage) {
  const statusLabel =
    STATUS_CONFIG[outage.status]?.label || "Informasi pemadaman";
  const formattedDate = formatIndonesianDate(outage.date, outage.timezone);
  const formattedTime = formatTimeRangeWita(
    outage.start_time,
    outage.end_time
  );
  const lastUpdatedText = formatLastUpdated(
    outage.last_updated,
    outage.timezone
  );

  const changeNote = outage.schedule_change_note || SCHEDULE_CHANGE_NOTE;

  const lines = [
    `[PANTAU LISTRIK SAMARINDA — ${statusLabel.toUpperCase()}]`,
    "",
    `${outage.title}`,
    `Tanggal: ${formattedDate}`,
    `Waktu: ${formattedTime}`,
    `Unit/Sumber: ${outage.unit || "Tidak tercantum"}`,
    `Diperbarui: ${lastUpdatedText}`,
    ...(outage.reason ? [`Keterangan: ${outage.reason}`] : []),
    "",
    `Lokasi terdampak (${outage.areas.length}):`,
    ...outage.areas.map((area, index) => `${index + 1}. ${area}`),
    ...(outage.advisory ? ["", `Imbauan: ${outage.advisory}`] : []),
    "",
    `Sumber: ${outage.source_label}`,
    ...(outage.source_url ? [`Kanal rujukan: ${outage.source_url}`] : []),
    ...(outage.schedule_may_change ? [`Catatan: ${changeNote}`] : []),
  ];

  return lines.join("\n").trim();
}

/**
 * Menghasilkan URL berbagi langsung ke WhatsApp untuk satu jadwal pemadaman.
 */
export function buildWhatsAppShareUrl(outage) {
  const text = buildOutageSummaryText(outage);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
