import {
  KNOWN_AREA_COORDINATES,
  SAMARINDA_CITY_CENTER,
} from "../data/outages.js";

const CACHE_STORAGE_KEY = "pls_osm_geocode_cache_v1";

const KNOWN_AREA_LOOKUP_CI = new Map(
  Object.entries(KNOWN_AREA_COORDINATES).map(([name, coord]) => [
    name.trim().toLowerCase(),
    { name, ...coord },
  ])
);

let memoryCache = null;

function isValidCachedPin(entry) {
  if (!entry || typeof entry !== "object") return false;
  const lat = Number(entry.lat);
  const lng = Number(entry.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -1.2 &&
    lat <= 0.2 &&
    lng >= 116.5 &&
    lng <= 118.0
  );
}

function loadCache() {
  if (memoryCache !== null) {
    return memoryCache;
  }
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw || raw.length > 250_000) {
      memoryCache = {};
      return memoryCache;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      memoryCache = {};
      return memoryCache;
    }
    const sanitized = {};
    for (const [key, val] of Object.entries(parsed).slice(0, 300)) {
      if (typeof key === "string" && isValidCachedPin(val)) {
        sanitized[key] = {
          lat: Number(val.lat),
          lng: Number(val.lng),
          displayName: String(val.displayName || key).slice(0, 240),
          source: String(val.source || "OpenStreetMap Nominatim").slice(0, 100),
        };
      }
    }
    memoryCache = sanitized;
  } catch {
    memoryCache = {};
  }
  return memoryCache;
}

function saveCache(cache) {
  const entries = Object.entries(cache || {}).slice(-300);
  const bounded = Object.fromEntries(entries);
  memoryCache = bounded;
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(bounded));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function cleanAreaQuery(rawName) {
  return String(rawName || "")
    .replace(/\(.*?\)/g, "")
    .replace(/\bsebagian\b/gi, "")
    .replace(/\bKomplek\b/gi, "")
    .replace(/^Jl\.?\s+/i, "Jalan ")
    .replace(/\s+/g, " ")
    .trim();
}

function hashAreaName(text) {
  let hash = 2166136261;
  const input = String(text || "").toLowerCase();
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Mengonversi nama jalan atau area menjadi koordinat titik pusat Kota Samarinda
 * sebagai penanda awal yang deterministik (dengan sebaran radius kecil di pusat kota
 * agar penanda tidak saling bertumpuk tepat di satu piksel).
 */
export function convertAreaNameToSamarindaCenter(areaName) {
  const cleanName = String(areaName || "").trim() || "Wilayah Samarinda";
  const hash = hashAreaName(cleanName);

  // Sebaran radial kecil (~120m–420m) di sekitar titik pusat Kota Samarinda
  const angle = ((hash % 360) * Math.PI) / 180;
  const ringRatio = 0.35 + ((hash >>> 9) % 65) / 100;
  const radiusDeg = 0.0038 * ringRatio;

  const lat = Number(
    (SAMARINDA_CITY_CENTER.lat + Math.sin(angle) * radiusDeg).toFixed(6)
  );
  const lng = Number(
    (SAMARINDA_CITY_CENTER.lng + Math.cos(angle) * radiusDeg).toFixed(6)
  );

  return {
    name: cleanName,
    lat,
    lng,
    displayName: `${cleanName} — Penanda awal titik pusat Kota Samarinda`,
    source: "Titik pusat Samarinda (penanda awal)",
    isInitialCenterMarker: true,
  };
}

/**
 * Mengembalikan koordinat marker untuk sebuah nama jalan/area secara sinkron:
 * 1. Pin eksisting yang sudah memiliki koordinat terverifikasi
 * 2. Indeks koordinat terverifikasi OpenStreetMap lokal (KNOWN_AREA_COORDINATES)
 * 3. Cache OpenStreetMap di browser
 * 4. Konversi otomatis ke titik pusat Kota Samarinda sebagai penanda awal
 */
export function getAreaMarkerCoordinate(areaName, existingPin = null) {
  const cleanName = String(areaName || "").trim();
  if (!cleanName) return null;

  if (
    existingPin &&
    Number.isFinite(Number(existingPin.lat)) &&
    Number.isFinite(Number(existingPin.lng)) &&
    !existingPin.isInitialCenterMarker
  ) {
    return {
      name: cleanName,
      lat: Number(existingPin.lat),
      lng: Number(existingPin.lng),
      displayName: existingPin.displayName || cleanName,
      source: existingPin.source || "OpenStreetMap Nominatim",
      isInitialCenterMarker: false,
    };
  }

  const known =
    KNOWN_AREA_COORDINATES[cleanName] ||
    KNOWN_AREA_LOOKUP_CI.get(cleanName.toLowerCase());

  if (known) {
    return {
      name: cleanName,
      lat: known.lat,
      lng: known.lng,
      displayName: known.displayName || cleanName,
      source: known.source || "OpenStreetMap Nominatim",
      isInitialCenterMarker: false,
    };
  }

  const cache = loadCache();
  const cached = cache[cleanName.toLowerCase()];
  if (cached && Number.isFinite(cached.lat) && Number.isFinite(cached.lng)) {
    return {
      name: cleanName,
      lat: cached.lat,
      lng: cached.lng,
      displayName: cached.displayName || cleanName,
      source: cached.source || "OpenStreetMap Nominatim",
      isInitialCenterMarker: false,
    };
  }

  return convertAreaNameToSamarindaCenter(cleanName);
}

async function queryNominatim(query) {
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&viewbox=117.05,-0.65,117.55,-0.25&bounded=1&q=" +
    encodeURIComponent(query);

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    return null;
  }

  const results = await response.json();
  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }

  const top = results[0];
  const lat = Number(top.lat);
  const lng = Number(top.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat,
    lng,
    displayName: top.display_name || query,
    source: "OpenStreetMap Nominatim",
  };
}

/**
 * Mengambil koordinat peta untuk daftar nama jalan/perumahan.
 * Menggunakan indeks koordinat terverifikasi OpenStreetMap lokal terlebih dahulu,
 * menanyakan OpenStreetMap Nominatim untuk lokasi baru, dan mengonversi wilayah
 * yang belum ditemukan ke titik pusat Kota Samarinda sebagai penanda awal.
 */
export async function resolveAreaPins(areaNames, onProgress) {
  const cache = loadCache();
  const pins = [];
  const unresolved = [];

  for (let i = 0; i < areaNames.length; i += 1) {
    const rawName = areaNames[i].trim();
    if (!rawName) continue;

    if (onProgress) {
      onProgress(i + 1, areaNames.length, rawName);
    }

    const known =
      KNOWN_AREA_COORDINATES[rawName] ||
      KNOWN_AREA_LOOKUP_CI.get(rawName.toLowerCase());
    if (known) {
      pins.push({
        name: rawName,
        lat: known.lat,
        lng: known.lng,
        displayName: known.displayName || rawName,
        source: known.source || "OpenStreetMap Nominatim",
        isInitialCenterMarker: false,
      });
      continue;
    }

    const cacheKey = rawName.toLowerCase();
    if (cache[cacheKey]) {
      pins.push({
        name: rawName,
        lat: cache[cacheKey].lat,
        lng: cache[cacheKey].lng,
        displayName: cache[cacheKey].displayName,
        source: cache[cacheKey].source,
        isInitialCenterMarker: false,
      });
      continue;
    }

    const cleaned = cleanAreaQuery(rawName);
    const isMuaraBadak =
      /badak|limau|saliki|salo|batu|trifita|charoen|tsb|kojo|suan/i.test(
        rawName
      );

    const candidates = isMuaraBadak
      ? [
          `${cleaned}, Muara Badak, Kalimantan Timur`,
          `${cleaned}, Kutai Kartanegara, Kalimantan Timur`,
          `${cleaned}, Kalimantan Timur`,
        ]
      : [
          `${cleaned}, Samarinda, Kalimantan Timur`,
          `${cleaned}, Kalimantan Timur`,
        ];

    let found = null;
    for (const candidate of candidates) {
      try {
        found = await queryNominatim(candidate);
      } catch {
        found = null;
      }
      // Hormati batas kecepatan Nominatim (~1 permintaan/detik)
      await new Promise((resolve) => setTimeout(resolve, 1050));
      if (found) break;
    }

    if (found) {
      cache[cacheKey] = found;
      saveCache(cache);
      pins.push({
        name: rawName,
        lat: found.lat,
        lng: found.lng,
        displayName: found.displayName,
        source: found.source,
        isInitialCenterMarker: false,
      });
    } else {
      const initialMarker = convertAreaNameToSamarindaCenter(rawName);
      pins.push(initialMarker);
      unresolved.push(rawName);
    }
  }

  return { pins, unresolved };
}
