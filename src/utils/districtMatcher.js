export const SAMARINDA_DISTRICTS = [
  { id: "all", label: "Semua Kecamatan", shortLabel: "Semua", color: "#007A91", keywords: [] },
  {
    id: "sungai-pinang",
    label: "Sungai Pinang",
    shortLabel: "S. Pinang",
    color: "#007A91",
    keywords: [
      "sungai pinang",
      "pelita",
      "mugirejo",
      "gunung lingai",
      "gerilya",
      "proklamasi",
      "merdeka",
      "katamso",
      "kemakmuran",
      "sentosa",
      "kenangan",
      "di panjaitan",
      "kesejahteraan",
      "griyatama",
      "tridarma",
      "remaja",
      "sukses",
    ],
  },
  {
    id: "samarinda-utara",
    label: "Samarinda Utara",
    shortLabel: "Smd. Utara",
    color: "#D97706",
    keywords: [
      "samarinda utara",
      "sempaja",
      "lempake",
      "lemapke",
      "muang",
      "belimau",
      "girirejo",
      "joyomulyo",
      "gunung kapur",
      "bedeng",
      "korem",
      "kebon agung",
      "andika",
      "masyarakat",
      "griya mukti",
      "perjuangan",
    ],
  },
  {
    id: "samarinda-ilir",
    label: "Samarinda Ilir",
    shortLabel: "Smd. Ilir",
    color: "#0284C7",
    keywords: [
      "samarinda ilir",
      "selili",
      "sidodamai",
      "sungai dama",
      "pelabuhan",
      "lambung mangkurat",
    ],
  },
  {
    id: "sambutan",
    label: "Sambutan",
    shortLabel: "Sambutan",
    color: "#0D9488",
    keywords: [
      "sambutan",
      "pelita 6",
      "handil kopi",
      "makroman",
      "sukorejo",
      "sungai kapih",
      "pulau atas",
      "sindang sari",
    ],
  },
  {
    id: "samarinda-ulu",
    label: "Samarinda Ulu",
    shortLabel: "Smd. Ulu",
    color: "#7C3AED",
    keywords: [
      "samarinda ulu",
      "bukit pinang",
      "suryanata",
      "graha mandiri",
      "bukit raya",
      "air hitam",
      "air putih",
      "dadi mulya",
      "sidodadi",
      "juanda",
      "antasari",
      "kadrie oening",
      "vorvo",
    ],
  },
  {
    id: "samarinda-kota",
    label: "Samarinda Kota",
    shortLabel: "Smd. Kota",
    color: "#2563EB",
    keywords: [
      "samarinda kota",
      "karang mumus",
      "pasar pagi",
      "bugis",
      "sungai pinang luar",
      "gajah mada",
      "agus salim",
      "pahlawan",
      "kesuma bangsa",
    ],
  },
  {
    id: "palaran-seberang",
    label: "Palaran & Seberang",
    shortLabel: "Palaran",
    color: "#DC2626",
    keywords: [
      "palaran",
      "simpang pasir",
      "mahkota 2",
      "handil bakti",
      "rawa makmur",
      "bantuas",
      "bukuan",
      "samarinda seberang",
      "loa janan",
      "loa duri",
      "gunung batu",
      "mangkupalas",
      "baqa",
      "tenun",
      "mesjid",
    ],
  },
  {
    id: "muara-badak",
    label: "Muara Badak",
    shortLabel: "M. Badak",
    color: "#059669",
    keywords: [
      "muara badak",
      "badak baru",
      "batu-batu",
      "gas alam",
      "tanjung limau",
      "salo palai",
      "salok palai",
      "saliki",
      "kutai kartanegara",
      "trifita",
      "charoen",
    ],
  },
];

export const DISTRICT_LIST = SAMARINDA_DISTRICTS.filter(
  (district) => district.id !== "all"
);

const EXPLICIT_DISTRICT_LABELS = [
  { id: "sungai-pinang", needle: "sungai pinang" },
  { id: "samarinda-utara", needle: "samarinda utara" },
  { id: "samarinda-ilir", needle: "samarinda ilir" },
  { id: "sambutan", needle: "sambutan" },
  { id: "samarinda-ulu", needle: "samarinda ulu" },
  { id: "samarinda-kota", needle: "samarinda kota" },
  { id: "palaran-seberang", needle: "palaran" },
  { id: "palaran-seberang", needle: "samarinda seberang" },
  { id: "palaran-seberang", needle: "loa janan" },
  { id: "palaran-seberang", needle: "loa duri" },
  { id: "muara-badak", needle: "muara badak" },
  { id: "muara-badak", needle: "kutai kartanegara" },
];

/**
 * Mengidentifikasi ID kecamatan untuk satu nama jalan/lokasi berdasarkan pin OSM atau kata kunci.
 */
export function getAreaDistrictId(areaName, pinDisplayName = "") {
  const displayLower = String(pinDisplayName || "").toLowerCase();
  const areaLower = String(areaName || "").toLowerCase();

  // 1. Cek nama kecamatan resmi pada displayName OpenStreetMap terlebih dahulu
  if (displayLower) {
    for (const item of EXPLICIT_DISTRICT_LABELS) {
      if (displayLower.includes(item.needle)) {
        return item.id;
      }
    }
  }

  // 2. Cocokkan kata kunci jalan/kelurahan pada nama lokasi dan displayName
  const combined = `${areaLower} | ${displayLower}`;
  for (const district of DISTRICT_LIST) {
    if (district.keywords.some((kw) => combined.includes(kw))) {
      return district.id;
    }
  }

  return null;
}

/**
 * Mengelompokkan seluruh lokasi dalam satu pengumuman ke masing-masing kecamatan terdampak.
 */
export function getOutageDistrictBreakdown(outage) {
  const areas = Array.isArray(outage?.areas) ? outage.areas : [];
  const pinDisplayByArea = new Map(
    (Array.isArray(outage?.areaPins) ? outage.areaPins : [])
      .filter((pin) => pin && pin.name)
      .map((pin) => [pin.name, pin.displayName || ""])
  );

  const countsByDistrict = new Map();
  for (const area of areas) {
    const districtId = getAreaDistrictId(area, pinDisplayByArea.get(area) || "");
    if (districtId) {
      countsByDistrict.set(districtId, (countsByDistrict.get(districtId) || 0) + 1);
    }
  }

  // Fallback ke unit/judul jika daftar jalan tidak mencantumkan kata kunci kecamatan
  if (countsByDistrict.size === 0) {
    const unitAndTitle = `${outage?.unit || ""} ${outage?.title || ""}`.toLowerCase();
    for (const district of DISTRICT_LIST) {
      if (district.keywords.some((kw) => unitAndTitle.includes(kw))) {
        countsByDistrict.set(district.id, Math.max(1, areas.length));
        break;
      }
    }
  }

  return {
    districtIds: Array.from(countsByDistrict.keys()),
    areaCountByDistrict: Object.fromEntries(countsByDistrict.entries()),
  };
}

export function outageMatchesDistrict(outage, districtId) {
  if (!districtId || districtId === "all") return true;
  const district = SAMARINDA_DISTRICTS.find((item) => item.id === districtId);
  if (!district || district.keywords.length === 0) return true;

  const breakdown = getOutageDistrictBreakdown(outage);
  if (breakdown.districtIds.includes(districtId)) {
    return true;
  }

  const haystackParts = [
    outage.unit || "",
    outage.title || "",
    ...(Array.isArray(outage.areas) ? outage.areas : []),
    ...(Array.isArray(outage.areaPins)
      ? outage.areaPins.map((pin) => pin?.displayName || "")
      : []),
  ];
  const haystack = haystackParts.join(" | ").toLowerCase();

  return district.keywords.some((keyword) => haystack.includes(keyword));
}
