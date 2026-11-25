import { motion } from "motion/react";
import { MapPinned, RotateCcw, Search, X } from "lucide-react";
import { SAMARINDA_DISTRICTS } from "../utils/districtMatcher.js";

const QUICK_POPULAR_AREAS = [
  "Sempaja",
  "Jl. Pelita",
  "Jl. Gerilya",
  "Antasari",
  "Palaran",
];

export default function FilterBar({
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  selectedDistrict = "all",
  onDistrictChange,
  counts,
  filteredCount,
  onResetFilters,
}) {
  const filterTabs = [
    { id: "all", label: "Semua" },
    { id: "scheduled", label: "Terjadwal" },
    ...(counts?.citizen_report > 0
      ? [{ id: "citizen_report", label: "Laporan Warga" }]
      : []),
    { id: "completed", label: "Selesai" },
  ];

  const hasAnyActiveFilter =
    Boolean(searchQuery.trim()) ||
    selectedDistrict !== "all" ||
    activeFilter !== "all";

  const activeDistrictLabel =
    selectedDistrict !== "all"
      ? SAMARINDA_DISTRICTS.find((d) => d.id === selectedDistrict)?.label
      : null;

  return (
    <section
      aria-label="Pencarian dan filter pengumuman"
      className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label
            htmlFor="location-search"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Cari jalan, perumahan, atau wilayah terdampak
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#007A91]/75"
              aria-hidden="true"
            />
            <input
              id="location-search"
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Mis. Pelita, Gerilya, Muang Ilir, Griya Mukti, Muara Badak..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007A91] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Bersihkan pencarian lokasi"
                className="absolute right-1.5 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="district-filter"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Kecamatan / Wilayah
          </label>
          <div className="relative flex items-center">
            <MapPinned
              className="pointer-events-none absolute left-3 h-4 w-4 text-[#007A91]/75"
              aria-hidden="true"
            />
            <select
              id="district-filter"
              value={selectedDistrict}
              onChange={(event) => onDistrictChange?.(event.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#007A91] focus:bg-white focus:outline-none"
            >
              {SAMARINDA_DISTRICTS.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!searchQuery.trim() && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-0.5 font-medium text-slate-500">Cek cepat:</span>
          {QUICK_POPULAR_AREAS.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => onSearchChange(area)}
              className="inline-flex min-h-[30px] items-center rounded-lg border border-slate-200/90 bg-slate-50/70 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50/70 hover:text-cyan-950"
            >
              {area}
            </button>
          ))}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Filter status pengumuman"
        className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
      >
        {filterTabs.map((tab) => {
          const isActive = activeFilter === tab.id;
          const count = counts?.[tab.id] ?? 0;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onFilterChange(tab.id)}
              className={`relative inline-flex min-h-[38px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
                isActive
                  ? "font-semibold text-[#005B6E]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="activeFilterTabIndicator"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white shadow-xs ring-1 ring-slate-200/80"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              <span
                className={`relative z-10 font-mono text-xs tabular-nums ${
                  isActive ? "text-[#007A91]" : "text-slate-500"
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {hasAnyActiveFilter && typeof filteredCount === "number" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          <span>
            Menampilkan{" "}
            <strong className="font-mono font-semibold text-slate-900 tabular-nums">
              {filteredCount}
            </strong>{" "}
            dari{" "}
            <span className="font-mono tabular-nums">{counts?.all ?? 0}</span>{" "}
            pengumuman
            {activeDistrictLabel ? ` · ${activeDistrictLabel}` : ""}
            {searchQuery.trim() ? ` · kata kunci “${searchQuery.trim()}”` : ""}
          </span>

          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#007A91] hover:text-cyan-950"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset filter</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
