import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase.js";
import { SAMARINDA_CITY_CENTER } from "../data/outages.js";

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

const VERIFICATIONS_CACHE_KEY = "pls_cached_verifications_v1";

export function saveCachedVerifications(items) {
  if (typeof window === "undefined" || !Array.isArray(items)) return;
  try {
    window.localStorage.setItem(VERIFICATIONS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika penyimpanan lokal penuh
  }
}

export function loadCachedVerifications() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VERIFICATIONS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.areaName === "string" &&
        isWithinSamarindaBounds(Number(item.lat), Number(item.lng))
    );
  } catch {
    return [];
  }
}

export function isWithinSamarindaBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -1.2 &&
    lat <= 0.2 &&
    lng >= 116.5 &&
    lng <= 118.0
  );
}

/**
 * Langganan real-time ke koleksi Firestore `verifications` untuk layer peta 'verifikasi warga'.
 */
export function subscribeToVerifications(onData, onError) {
  const pathForOnSnapshot = "verifications";
  const verificationsQuery = query(
    collection(db, pathForOnSnapshot),
    where("timezone", "==", "Asia/Makassar")
  );

  return onSnapshot(
    verificationsQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          createdAtIso: normalizeTimestamp(data.createdAt),
          updatedAtIso: normalizeTimestamp(data.updatedAt) || normalizeTimestamp(data.createdAt),
        };
      });

      items.sort((a, b) => {
        const aTime = Date.parse(a.updatedAtIso || a.createdAtIso || "") || 0;
        const bTime = Date.parse(b.updatedAtIso || b.createdAtIso || "") || 0;
        return bTime - aTime;
      });

      saveCachedVerifications(items);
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
 * Menyimpan laporan verifikasi mandiri warga (benar-benar padam / masih menyala) ke Firestore.
 */
export async function createCitizenVerification(input, user) {
  if (!user?.uid || !user?.emailVerified) {
    throw new Error("Silakan masuk dengan akun Google terverifikasi terlebih dahulu.");
  }

  const areaName = String(input.areaName || "").trim().slice(0, 160);
  if (areaName.length < 2) {
    throw new Error("Nama jalan, perumahan, atau area minimal 2 karakter.");
  }

  const condition = input.condition === "power_on" ? "power_on" : "outage";

  const rawLat = Number(input.lat);
  const rawLng = Number(input.lng);
  let lat = rawLat;
  let lng = rawLng;
  let coordinateSource = String(
    input.coordinateSource || "OpenStreetMap Nominatim"
  )
    .trim()
    .slice(0, 100);

  if (!isWithinSamarindaBounds(lat, lng)) {
    if (input.strictGpsBounds) {
      throw new Error(
        "Koordinat GPS Anda berada di luar wilayah Samarinda dan sekitarnya. Silakan masukkan nama jalan di Samarinda."
      );
    }
    lat = SAMARINDA_CITY_CENTER.lat;
    lng = SAMARINDA_CITY_CENTER.lng;
    coordinateSource = "Titik pusat Samarinda (penanda awal)";
  }

  const rawReporter = String(
    input.reporterLabel ||
      (user.displayName ? user.displayName.split(" ")[0] : "") ||
      "Warga Samarinda"
  )
    .trim()
    .slice(0, 60);
  const reporterLabel =
    rawReporter.length >= 2 ? rawReporter : "Warga Samarinda";

  const docId = `verif-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const path = `verifications/${docId}`;

  const payload = {
    condition,
    areaName,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    coordinateSource:
      coordinateSource.length >= 3 ? coordinateSource : "Lokasi Samarinda",
    reporterLabel,
    timezone: "Asia/Makassar",
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.district?.trim()) {
    payload.district = input.district.trim().slice(0, 80);
  }
  if (input.relatedScheduleTitle?.trim()) {
    payload.relatedScheduleTitle = input.relatedScheduleTitle
      .trim()
      .slice(0, 160);
  }
  if (input.note?.trim()) {
    payload.note = input.note.trim().slice(0, 300);
  }

  try {
    await setDoc(doc(db, "verifications", docId), payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Memperbarui kondisi laporan verifikasi warga (misalnya dari padam menjadi menyala/pulih).
 */
export async function updateCitizenVerification(
  verificationId,
  nextCondition,
  nextNote
) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(String(verificationId || ""))) {
    throw new Error("ID verifikasi tidak valid.");
  }
  const path = `verifications/${verificationId}`;
  const condition = nextCondition === "power_on" ? "power_on" : "outage";
  const updates = {
    condition,
    updatedAt: serverTimestamp(),
  };

  if (typeof nextNote === "string") {
    const trimmed = nextNote.trim().slice(0, 300);
    updates.note = trimmed ? trimmed : deleteField();
  }

  try {
    await updateDoc(doc(db, "verifications", verificationId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Menghapus laporan verifikasi warga.
 */
export async function deleteCitizenVerification(verificationId) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(String(verificationId || ""))) {
    throw new Error("ID verifikasi tidak valid.");
  }
  const path = `verifications/${verificationId}`;
  try {
    await deleteDoc(doc(db, "verifications", verificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function formatVerificationRelativeTime(isoString, now = new Date()) {
  if (!isoString) return "Baru saja";
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return "Baru saja";

  const diffSeconds = Math.max(
    0,
    Math.floor(((now instanceof Date ? now.getTime() : Date.now()) - parsed) / 1000)
  );
  if (diffSeconds < 60) return "Baru saja";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} mnt lalu`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;

  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      day: "numeric",
      month: "short",
    }).format(new Date(parsed));
  } catch {
    return "Tercatat";
  }
}
