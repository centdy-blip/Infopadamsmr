/**
 * Data jadwal awal dan indeks koordinat OpenStreetMap (Nominatim) untuk wilayah Samarinda & sekitarnya.
 * Seluruh koordinat di bawah ini diperoleh langsung dari OpenStreetMap Nominatim (bounded Samarinda–Muara Badak).
 */

export const SAMARINDA_MAP_CENTER = {
  lat: -0.47,
  lng: 117.175,
  zoom: 12,
  label: "Kota Samarinda",
};

export const SAMARINDA_CITY_CENTER = {
  lat: -0.4948,
  lng: 117.1436,
  label: "Pusat Kota Samarinda",
};

export const SCHEDULE_CHANGE_NOTE =
  "Jadwal, durasi, maupun pelaksanaan dapat berubah sesuai perkembangan kondisi kelistrikan.";

export const STATUS_CONFIG = {
  scheduled: {
    key: "scheduled",
    label: "Pemadaman terjadwal",
    filterLabel: "Terjadwal",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/70",
    dotClass: "bg-amber-500",
  },
  citizen_report: {
    key: "citizen_report",
    label: "Laporan warga",
    filterLabel: "Laporan warga",
    badgeClass: "bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800/70",
    dotClass: "bg-red-600",
  },
  completed: {
    key: "completed",
    label: "Selesai",
    filterLabel: "Selesai",
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/70",
    dotClass: "bg-emerald-600",
  },
  normal: {
    key: "normal",
    label: "Normal",
    filterLabel: "Normal",
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/70",
    dotClass: "bg-emerald-600",
  },
};

export const CATEGORY_CONFIG = {
  maintenance: {
    key: "maintenance",
    label: "Pemeliharaan Terencana",
    shortLabel: "Terencana",
    textClass: "text-cyan-800 dark:text-cyan-300",
  },
  emergency: {
    key: "emergency",
    label: "Gangguan / Darurat",
    shortLabel: "Gangguan",
    textClass: "text-red-700 dark:text-red-400",
  },
  grid_work: {
    key: "grid_work",
    label: "Pekerjaan Jaringan",
    shortLabel: "Jaringan",
    textClass: "text-amber-800 dark:text-amber-300",
  },
  citizen: {
    key: "citizen",
    label: "Laporan Warga",
    shortLabel: "Warga",
    textClass: "text-rose-700 dark:text-rose-400",
  },
};

export const RESTORATION_STAGE_CONFIG = {
  outage: {
    key: "outage",
    label: "Sedang Penanganan",
    textClass: "text-red-700 dark:text-red-400",
  },
  gradual_restoration: {
    key: "gradual_restoration",
    label: "Pemulihan Bertahap",
    textClass: "text-amber-800 dark:text-amber-300",
  },
  testing: {
    key: "testing",
    label: "Uji Coba Penormalan",
    textClass: "text-cyan-800 dark:text-cyan-300",
  },
  restored: {
    key: "restored",
    label: "Aliran Sudah Pulih",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
};

const SAMARINDA_FACILITY_CORRIDORS = [
  {
    keywords: ["palang merah", "juanda", "vorvo", "sidodadi", "air hitam", "antasari", "dadi mulya"],
    facilities: ["RSUD Abdul Wahab Sjahranie", "Kawasan Kampus & Sekolah Juanda", "Puskesmas Sidodadi"],
  },
  {
    keywords: ["pelita", "sentosa", "kemakmuran", "katamso", "merdeka", "gerilya", "proklamasi", "remaja", "mugirejo"],
    facilities: ["Puskesmas Sungai Pinang Dalam", "Kawasan Sekolah & Niaga Jl. Pelita–Merdeka", "Klinik & Apotek Koridor Mugirejo"],
  },
  {
    keywords: ["perjuangan", "sempaja", "griya mukti", "lempake", "muang", "kebon agung", "joyomulyo", "gunung kapur"],
    facilities: ["Puskesmas Lempake & Sempaja", "Kawasan GOR Kadrie Oening / Sempaja", "Kawasan Pendidikan Lempake"],
  },
  {
    keywords: ["di panjaitan", "gunung lingai", "kesejahteraan", "tridarma", "lempake tepian"],
    facilities: ["Koridor Rumah Sakit & Klinik DI Panjaitan", "Terminal & Jalur Lintas Samarinda–Bontang"],
  },
  {
    keywords: ["kesuma bangsa", "gajah mada", "agus salim", "pasar pagi", "karang mumus", "pelabuhan", "lambung mangkurat"],
    facilities: ["Kawasan Balai Kota & Kantor Pelayanan Publik", "Pasar Pagi Samarinda", "Pelabuhan Penumpang Samarinda"],
  },
  {
    keywords: ["palaran", "mahkota 2", "simpang pasir", "bukuan", "handil bakti", "rawa makmur", "samarinda seberang"],
    facilities: ["RSUD Inche Abdoel Moeis (Seberang)", "Kawasan Pelabuhan Peti Kemas Palaran", "Puskesmas Palaran"],
  },
  {
    keywords: ["pelita 6", "sambutan", "makroman", "sukorejo", "handil kopi", "sungai kapih"],
    facilities: ["Puskesmas Makroman & Sambutan", "SPBU & Area Pelayanan Koridor Sambutan"],
  },
  {
    keywords: ["muara badak", "badak baru", "batu-batu", "gas alam", "tanjung limau", "saliki", "salo palai"],
    facilities: ["Puskesmas Muara Badak", "Kawasan Pelayanan Publik & Industri Muara Badak"],
  },
];

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const numLat1 = Number(lat1);
  const numLng1 = Number(lng1);
  const numLat2 = Number(lat2);
  const numLng2 = Number(lng2);
  if (
    !Number.isFinite(numLat1) ||
    !Number.isFinite(numLng1) ||
    !Number.isFinite(numLat2) ||
    !Number.isFinite(numLng2)
  ) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(numLat2 - numLat1);
  const dLng = toRad(numLng2 - numLng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(numLat1)) *
      Math.cos(toRad(numLat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function inferOutageCategory(outage) {
  if (outage?.category && CATEGORY_CONFIG[outage.category]) {
    return CATEGORY_CONFIG[outage.category];
  }
  if (outage?.status === "citizen_report") {
    return CATEGORY_CONFIG.citizen;
  }
  const haystack = `${outage?.title || ""} ${outage?.reason || ""}`.toLowerCase();
  if (/gangguan|darurat|trip|pembangkit|padam mendadak/.test(haystack)) {
    return CATEGORY_CONFIG.emergency;
  }
  if (/jaringan|trafo|gardu|tiang|kabel|penebangan|pohon/.test(haystack)) {
    return CATEGORY_CONFIG.grid_work;
  }
  return CATEGORY_CONFIG.maintenance;
}

export function inferAffectedFacilities(outage) {
  if (
    Array.isArray(outage?.affected_facilities) &&
    outage.affected_facilities.length > 0
  ) {
    return {
      isExplicit: true,
      items: outage.affected_facilities.slice(0, 15),
    };
  }
  const areas = Array.isArray(outage?.areas) ? outage.areas : [];
  if (areas.length === 0) {
    return { isExplicit: false, items: [] };
  }
  const haystack = areas.join(" | ").toLowerCase();
  const matched = [];
  for (const corridor of SAMARINDA_FACILITY_CORRIDORS) {
    if (corridor.keywords.some((kw) => haystack.includes(kw))) {
      for (const fac of corridor.facilities) {
        if (!matched.includes(fac)) matched.push(fac);
      }
    }
  }
  return {
    isExplicit: false,
    items: matched.slice(0, 4),
  };
}

export function computeCitizenConsensus(outage, verifications, nowDate = new Date()) {
  if (!outage || !Array.isArray(verifications) || verifications.length === 0) {
    return {
      total: 0,
      outageCount: 0,
      powerOnCount: 0,
      isMixedGradual: false,
      latestAtIso: null,
      matchedVerifications: [],
    };
  }

  const nowMs = nowDate instanceof Date ? nowDate.getTime() : Date.now();
  const cutoffMs = nowMs - 18 * 60 * 60 * 1000;
  const outageAreasLower = (Array.isArray(outage.areas) ? outage.areas : [])
    .map((a) => String(a || "").trim().toLowerCase())
    .filter((a) => a.length >= 3);
  const validPins = (Array.isArray(outage.areaPins) ? outage.areaPins : []).filter(
    (p) =>
      p &&
      !p.isInitialCenterMarker &&
      Number.isFinite(Number(p.lat)) &&
      Number.isFinite(Number(p.lng))
  );
  const outageTitleLower = String(outage.title || "").trim().toLowerCase();

  const matched = [];
  for (const v of verifications) {
    if (!v) continue;
    const ts = Date.parse(v.updatedAtIso || v.createdAtIso || "");
    if (!Number.isNaN(ts) && ts < cutoffMs) continue;

    const vArea = String(v.areaName || "").trim().toLowerCase();
    const vRelated = String(v.relatedScheduleTitle || "").trim().toLowerCase();

    const matchesRelated =
      Boolean(vRelated && outageTitleLower && vRelated.includes(outageTitleLower.slice(0, 24)));
    const matchesAreaName = Boolean(
      vArea &&
        outageAreasLower.some(
          (area) => area.includes(vArea) || vArea.includes(area.replace(/^jl\.?\s+/i, ""))
        )
    );
    const matchesProximity = validPins.some(
      (pin) => haversineDistanceKm(pin.lat, pin.lng, v.lat, v.lng) <= 1.2
    );

    if (matchesRelated || matchesAreaName || matchesProximity) {
      matched.push(v);
    }
  }

  let outageCount = 0;
  let powerOnCount = 0;
  let latestMs = 0;
  let latestAtIso = null;

  for (const v of matched) {
    if (v.condition === "power_on") {
      powerOnCount += 1;
    } else {
      outageCount += 1;
    }
    const iso = v.updatedAtIso || v.createdAtIso || "";
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms) && ms >= latestMs) {
      latestMs = ms;
      latestAtIso = iso;
    }
  }

  return {
    total: matched.length,
    outageCount,
    powerOnCount,
    isMixedGradual: outageCount > 0 && powerOnCount > 0,
    latestAtIso,
    matchedVerifications: matched,
  };
}

export const PREPAREDNESS_GUIDES = {
  upcoming: {
    phase: "upcoming",
    title: "Persiapan Sebelum Pemadaman Dimulai",
    subtitle: "Langkah praktis sebelum jadwal padam berikutnya berlangsung",
    items: [
      { id: "charge-devices", text: "Isi penuh daya ponsel, power bank, dan lampu darurat" },
      { id: "water-reserve", text: "Tampung air bersih secukupnya jika memakai pompa listrik" },
      { id: "save-work", text: "Simpan pekerjaan komputer/laptop dan aktifkan mode hemat daya" },
      { id: "unplug-sensitive", text: "Siapkan pencabutan perangkat sensitif (TV, AC, kulkas) menjelang jam mulai" },
    ],
  },
  active: {
    phase: "active",
    title: "Panduan Saat Listrik Sedang Padam",
    subtitle: "Jaga keamanan instalasi rumah sambil menunggu penormalan PLN",
    items: [
      { id: "keep-fridge-closed", text: "Kurangi membuka pintu kulkas/freezer agar suhu dingin bertahan hingga 4 jam" },
      { id: "unplug-heavy", text: "Matikan MCB/steker AC, mesin cuci, dan pompa air untuk cegah lonjakan tegangan saat menyala" },
      { id: "leave-one-lamp", text: "Sisakan satu sakelar lampu menyala sebagai penanda saat listrik kembali pulih" },
      { id: "confirm-status", text: "Kirim konfirmasi kondisi di Layer Warga jika aliran mulai menyala bertahap" },
    ],
  },
  normal: {
    phase: "normal",
    title: "Kesiapsiagaan Harian Kelistrikan",
    subtitle: "Tidak ada jadwal padam darurat aktif saat ini — pastikan perangkat tetap siap",
    items: [
      { id: "pin-favorite", text: "Simpan lokasi rumah/kantor di Wilayah Pantauan Saya agar cepat terdeteksi" },
      { id: "enable-alarm", text: "Aktifkan pengingat browser atau unduh pengingat kalender (.ics) pada jadwal mendatang" },
      { id: "ready-flashlight", text: "Pastikan senter/lampu cadangan mudah dijangkau saat malam hari" },
      { id: "save-pln-contact", text: "Simpan nomor pengaduan PLN Samarinda (0541-741531 / 123)" },
    ],
  },
};

export const KNOWN_AREA_COORDINATES = {
  "Komplek Perumahan Pelita 7 (Perumahan Idaman Permai)": {
    lat: -0.4839026,
    lng: 117.1639285,
    displayName:
      "Jalan Pelita, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Pelita 6": {
    lat: -0.5119163,
    lng: 117.2006536,
    displayName: "Jalan Pelita 6, Sambutan, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Pendekat Mahkota 2 (Enseval)": {
    lat: -0.5340258,
    lng: 117.1573939,
    displayName:
      "Jembatan Mahkota II, Simpang Pasir, Palaran, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Handil Kopi": {
    lat: -0.499967,
    lng: 117.1896268,
    displayName: "Jalan Handil Kopi, Sambutan, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Perjuangan": {
    lat: -0.4591119,
    lng: 117.1571799,
    displayName:
      "Jalan Perjuangan, Sempaja Selatan, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Sukses": {
    lat: -0.4926743,
    lng: 117.1864775,
    displayName:
      "Jalan Sukses, Mugirejo, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Perumahan Griyatama": {
    lat: -0.4946995,
    lng: 117.1815243,
    displayName:
      "Gang Griyatama, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Perumahan Graha Mandiri": {
    lat: -0.4481053,
    lng: 117.0973263,
    displayName:
      "Perumahan Suryanata Graha Mandiri, Bukit Pinang, Samarinda Ulu, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Perumahan Bukit Raya": {
    lat: -0.4218935,
    lng: 117.0575024,
    displayName: "Bukit Pinang, Samarinda Ulu, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Gerilya": {
    lat: -0.4842273,
    lng: 117.1763597,
    displayName:
      "Jalan Gerilya, Mugirejo, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Proklamasi A": {
    lat: -0.4817959,
    lng: 117.1687408,
    displayName:
      "Jalan Proklamasi A, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Proklamasi B": {
    lat: -0.4817822,
    lng: 117.1708244,
    displayName:
      "Jalan Proklamasi B, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Merdeka Timur": {
    lat: -0.4856027,
    lng: 117.1684957,
    displayName:
      "Jalan Merdeka Timur, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Pelita": {
    lat: -0.4839026,
    lng: 117.1639285,
    displayName:
      "Jalan Pelita, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Katamso": {
    lat: -0.4821232,
    lng: 117.1614065,
    displayName:
      "Jalan Katamso, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Kemakmuran": {
    lat: -0.4790658,
    lng: 117.1642027,
    displayName:
      "Jalan Kemakmuran, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Sentosa": {
    lat: -0.4744656,
    lng: 117.169536,
    displayName:
      "Jalan Sentosa, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Kenangan": {
    lat: -0.4744798,
    lng: 117.1711616,
    displayName:
      "Jalan Kenangan, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Sentosa Dalam": {
    lat: -0.4767021,
    lng: 117.1687161,
    displayName:
      "Jalan Sentosa Dalam, Sungai Pinang Dalam, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. DI Panjaitan sebagian": {
    lat: -0.4569351,
    lng: 117.1897463,
    displayName:
      "Jalan DI Panjaitan, Gunung Lingai, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Kesejahteraan": {
    lat: -0.4606493,
    lng: 117.1846513,
    displayName: "Gunung Lingai, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Muang Ilir": {
    lat: -0.3951897,
    lng: 117.1812834,
    displayName:
      "Jalan Muang Ilir, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Belimau": {
    lat: -0.4256989,
    lng: 117.1822003,
    displayName:
      "Jalan Belimau, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Girirejo": {
    lat: -0.4132431,
    lng: 117.1853084,
    displayName:
      "Jalan Girirejo, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Joyomulyo": {
    lat: -0.4181031,
    lng: 117.1989105,
    displayName:
      "Joyomulyo I, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Sukorejo": {
    lat: -0.53487,
    lng: 117.2216402,
    displayName:
      "Jalan Sukorejo, Makroman, Sambutan, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Muang Dalam": {
    lat: -0.3921118,
    lng: 117.198506,
    displayName:
      "Jalan Rejo Mulyo / Muang Dalam, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Gunung Kapur": {
    lat: -0.4405648,
    lng: 117.1963581,
    displayName:
      "Jalan Gunung Kapur I, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Lemapke Jaya": {
    lat: -0.4355552,
    lng: 117.1869709,
    displayName:
      "Jalan Lempake Jaya, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Bedeng": {
    lat: -0.4324371,
    lng: 117.1813158,
    displayName:
      "Jalan Bedeng, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Perumahan Korem": {
    lat: -0.4348337,
    lng: 117.2043516,
    displayName:
      "Perumahan Korem, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "JL. Kebon Agung": {
    lat: -0.4519439,
    lng: 117.1955997,
    displayName:
      "Jalan Kebon Agung, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "JL. Andika": {
    lat: -0.4415051,
    lng: 117.1953814,
    displayName:
      "Jalan Andika, Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Lempake Tepian": {
    lat: -0.4362797,
    lng: 117.1746484,
    displayName:
      "Jalan Lempake Tepian, Gunung Lingai, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Gunung Lingai": {
    lat: -0.4467638,
    lng: 117.1761894,
    displayName:
      "Jalan Gunung Lingai, Gunung Lingai, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Masyarakat": {
    lat: -0.4032965,
    lng: 117.1899503,
    displayName: "Lempake, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Perumahan Griya Mukti": {
    lat: -0.4522465,
    lng: 117.1689273,
    displayName:
      "Perum Griya Mukti Sejahtera, Sempaja Timur, Samarinda Utara, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Jl. Tridarma": {
    lat: -0.4599917,
    lng: 117.1760232,
    displayName:
      "Jalan Tridarma, Gunung Lingai, Sungai Pinang, Samarinda, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Gunung Batu": {
    lat: -0.5943689,
    lng: 117.0666341,
    displayName: "Jalan Gunung Batu, Loa Duri Ilir, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Batu-Batu": {
    lat: -0.32364,
    lng: 117.3706127,
    displayName: "Batu-Batu, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Badak Baru": {
    lat: -0.3227217,
    lng: 117.4198043,
    displayName: "Badak Baru, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Gas Alam Badak 1": {
    lat: -0.3269224,
    lng: 117.4341562,
    displayName:
      "Gas Alam Badak I, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Tanjung Limau": {
    lat: -0.3018672,
    lng: 117.4392629,
    displayName:
      "Tanjung Limau, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Muara Badak Ilir": {
    lat: -0.3495768,
    lng: 117.4344733,
    displayName:
      "Muara Badak Ilir, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Muara Badak Ulu": {
    lat: -0.3522915,
    lng: 117.4348957,
    displayName:
      "Muara Badak Ulu, Muara Badak, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  "Salo Palai": {
    lat: -0.3781738,
    lng: 117.4290202,
    displayName: "Salok Palai, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
  Saliki: {
    lat: -0.3488594,
    lng: 117.4188563,
    displayName: "Saliki, Muara Badak Ulu, Kutai Kartanegara, Kalimantan Timur",
    source: "OpenStreetMap Nominatim",
  },
};

export const INITIAL_OUTAGES = [
  {
    id: "scheduled-outage-2026-11-17-samarinda-ilir",
    title: "Pemadaman listrik terjadwal",
    status: "scheduled",
    unit: "PLN ULP Samarinda Ilir",
    date: "2026-11-17",
    start_time: "09:00",
    end_time: "13:00",
    timezone: "Asia/Makassar",
    areas: [
      "Komplek Perumahan Pelita 7 (Perumahan Idaman Permai)",
      "Jl. Pelita 6",
      "Jl. Pendekat Mahkota 2 (Enseval)",
      "Handil Kopi",
      "Jl. Perjuangan",
      "Jl. Sukses",
      "Perumahan Griyatama",
      "Perumahan Graha Mandiri",
      "Perumahan Bukit Raya",
      "Jl. Gerilya",
      "Jl. Proklamasi A",
      "Jl. Proklamasi B",
      "Jl. Merdeka Timur",
      "Jl. Pelita",
      "Jl. Katamso",
      "Jl. Kemakmuran",
      "Jl. Remaja",
      "Jl. Sentosa",
      "Jl. Kenangan",
      "Jl. Sentosa Dalam",
      "Jl. DI Panjaitan sebagian",
      "Jl. Kesejahteraan",
    ],
    schedule_may_change: true,
    source_label: "Pengumuman jadwal PLN ULP Samarinda Ilir",
    source_url: "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46",
    last_updated: null,
  },
  {
    id: "scheduled-outage-2026-11-17-samarinda-ilir-siang",
    title:
      "Penghentian sementara aliran listrik (gangguan dan pemeliharaan pembangkit)",
    status: "scheduled",
    unit: "PLN ULP Samarinda Ilir · Manager PLN UP3 Samarinda",
    date: "2026-11-17",
    start_time: "13:00",
    end_time: "17:00",
    timezone: "Asia/Makassar",
    areas: [
      "Jl. Muang Ilir",
      "Jl. Belimau",
      "Jl. Girirejo",
      "Jl. Joyomulyo",
      "Jl. Sukorejo",
      "Jl. Muang Dalam",
      "Jl. Gunung Kapur",
      "Jl. Lemapke Jaya",
      "Jl. Bedeng",
      "Perumahan Korem",
      "JL. Kebon Agung",
      "JL. Andika",
    ],
    reason:
      "Gangguan dan pemeliharaan pada sejumlah pembangkit yang berdampak pada sebagian wilayah kerja PLN ULP Samarinda Ilir.",
    advisory:
      "Imbauan hemat listrik pukul 18.00–21.00 WITA: matikan peralatan tidak digunakan dan atur AC di atas 24°C.",
    schedule_may_change: true,
    schedule_change_note:
      "Penghentian sementara ini dapat mengalami perubahan jadwal, durasi, maupun pembatalan sesuai dengan perkembangan kondisi kelistrikan.",
    source_label: "Saluran WhatsApp PLN ULP Samarinda Ilir",
    source_url: "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46",
    last_updated: null,
  },
  {
    id: "scheduled-outage-2026-11-17-samarinda-ilir-malam",
    title:
      "Penghentian sementara aliran listrik (gangguan dan pemeliharaan pembangkit)",
    status: "scheduled",
    unit: "PLN ULP Samarinda Ilir · Manager PLN UP3 Samarinda",
    date: "2026-11-17",
    start_time: "17:00",
    end_time: "21:00",
    timezone: "Asia/Makassar",
    areas: [
      "Jl. Lempake Tepian",
      "Jl. Gunung Lingai",
      "Jl. Masyarakat",
      "Perumahan Griya Mukti",
      "Jl. Tridarma",
    ],
    reason:
      "Gangguan dan pemeliharaan pada sejumlah pembangkit yang berdampak pada sebagian wilayah kerja PLN ULP Samarinda Ilir.",
    advisory:
      "Imbauan hemat listrik pukul 18.00–21.00 WITA: matikan peralatan tidak digunakan dan atur AC di atas 24°C.",
    schedule_may_change: true,
    schedule_change_note:
      "Penghentian sementara ini dapat mengalami perubahan jadwal, durasi, maupun pembatalan sesuai dengan perkembangan kondisi kelistrikan.",
    source_label: "Saluran WhatsApp PLN ULP Samarinda Ilir",
    source_url: "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46",
    last_updated: null,
  },
  {
    id: "scheduled-outage-2026-11-17-samarinda-ilir-larut",
    title:
      "Penghentian sementara aliran listrik (gangguan dan pemeliharaan pembangkit)",
    status: "scheduled",
    unit: "PLN ULP Samarinda Ilir · Manager PLN UP3 Samarinda",
    date: "2026-11-17",
    start_time: "21:00",
    end_time: "24:00",
    timezone: "Asia/Makassar",
    areas: [
      "Gunung Batu",
      "Batu-Batu",
      "Badak Baru",
      "Gas Alam Badak 1",
      "Tanjung Limau",
      "Muara Badak Ilir",
      "Muara Badak Ulu",
      "Salo Palai",
      "Saliki",
      "PT. Trifita",
      "PT. Charoen Pokphan",
      "PT. TSB",
      "PT. Kojo",
      "PT. SUAN",
    ],
    reason:
      "Gangguan dan pemeliharaan pada sejumlah pembangkit yang berdampak pada sebagian wilayah kerja PLN ULP Samarinda Ilir.",
    advisory:
      "Imbauan hemat listrik pukul 18.00–21.00 WITA: matikan peralatan tidak digunakan dan atur AC di atas 24°C.",
    schedule_may_change: true,
    schedule_change_note:
      "Penghentian sementara ini dapat mengalami perubahan jadwal, durasi, maupun pembatalan sesuai dengan perkembangan kondisi kelistrikan.",
    source_label: "Saluran WhatsApp PLN ULP Samarinda Ilir",
    source_url: "https://whatsapp.com/channel/0029VbD0FDnFi8xfWspaXi46",
    last_updated: null,
  },
];
