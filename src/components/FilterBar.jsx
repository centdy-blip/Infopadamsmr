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
      className="civic-card space-y-3 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 transition-colors"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label
            htmlFor="location-search"
            className="mb-1.5 block text-xs font-semibold text-[var(--pls-text)]"
          >
            Cari jalan, perumahan, atau wilayah terdampak
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--pls-brand)]"
              aria-hidden="true"
            />
            <input
              id="location-search"
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Mis. Pelita, Gerilya, Muang Ilir, Griya Mukti..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] py-2 pr-10 pl-10 text-sm text-[var(--pls-text)] placeholder:text-[var(--pls-text-subtle)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Bersihkan pencarian lokasi"
                className="absolute right-1 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[var(--pls-text-muted)] transition-colors hover:bg-[var(--pls-surface-hover)] hover:text-[var(--pls-text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="district-filter"
            className="mb-1.5 block text-xs font-semibold text-[var(--pls-text)]"
          >
            Kecamatan / Wilayah
          </label>
          <div className="relative flex items-center">
            <MapPinned
              className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--pls-brand)]"
              aria-hidden="true"
            />
            <select
              id="district-filter"
              value={selectedDistrict}
              onChange={(event) => onDistrictChange?.(event.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] py-2 pr-3 pl-9 text-sm text-[var(--pls-text)] focus:border-[var(--pls-brand)] focus:bg-[var(--pls-surface)] focus:outline-none"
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
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
          <span className="shrink-0 font-medium text-[var(--pls-text-subtle)]">
            Cek cepat:
          </span>
          {QUICK_POPULAR_AREAS.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => onSearchChange(area)}
              className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[var(--pls-text)] transition-colors hover:border-[var(--pls-brand)]/60 hover:bg-[var(--pls-brand-soft)] hover:text-[var(--pls-brand)]"
            >
              {area}
            </button>
          ))}
        </div>
      )}

      {filterTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Filter status pengumuman"
          className="flex gap-1 overflow-x-auto rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-1"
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
                className={`relative inline-flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
                  isActive
                    ? "font-semibold text-[var(--pls-brand)]"
                    : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeFilterTabIndicator"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--pls-surface)] shadow-xs ring-1 ring-[var(--pls-border)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={`relative z-10 font-mono text-xs tabular-nums ${
                    isActive
                      ? "text-[var(--pls-brand)]"
                      : "text-[var(--pls-text-subtle)]"
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {hasAnyActiveFilter && typeof filteredCount === "number" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pls-divider)] pt-2.5 text-xs text-[var(--pls-text-muted)]">
          <span>
            Menampilkan{" "}
            <strong className="font-mono font-semibold text-[var(--pls-text)] tabular-nums">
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
              className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-[var(--pls-brand)] hover:underline"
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
