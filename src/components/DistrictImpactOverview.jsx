import { useMemo } from "react";
import { Clock, Landmark, Layers, MapPinned } from "lucide-react";
import { inferAffectedFacilities } from "../data/outages.js";
import { getTimeHours, getWitaHourSlot } from "../utils/dateFormatter.js";
import {
  DISTRICT_LIST,
  getOutageDistrictBreakdown,
} from "../utils/districtMatcher.js";

export default function DistrictImpactOverview({
  outages = [],
  selectedDistrict = "all",
  onSelectDistrict,
}) {
  const analytics = useMemo(() => {
    const active = outages.filter((item) => item && item.status !== "completed");
    if (active.length === 0) return null;

    const districtMap = new Map();
    const slotCount = new Map();
    const facilitiesSet = new Set();
    let totalHours = 0;

    for (const item of active) {
      const breakdown = getOutageDistrictBreakdown(item);
      for (const [districtId, areaCount] of Object.entries(
        breakdown.areaCountByDistrict
      )) {
        const meta = DISTRICT_LIST.find((d) => d.id === districtId);
        if (!meta) continue;
        if (!districtMap.has(districtId)) {
          districtMap.set(districtId, {
            id: districtId,
            label: meta.label,
            shortLabel: meta.shortLabel,
            color: meta.color,
            areasCount: 0,
            schedulesCount: 0,
          });
        }
        const entry = districtMap.get(districtId);
        entry.areasCount += areaCount;
        entry.schedulesCount += 1;
      }

      const start = getTimeHours(item.start_time);
      const end = getTimeHours(item.end_time);
      const dur = end >= start ? end - start : 24 - start + end;
      if (dur > 0) totalHours += dur;

      const slot = getWitaHourSlot(item.start_time);
      slotCount.set(slot.id, {
        ...slot,
        count: (slotCount.get(slot.id)?.count || 0) + 1,
      });

      const facInfo = inferAffectedFacilities(item);
      for (const fac of facInfo.items) {
        facilitiesSet.add(fac);
      }
    }

    const districts = Array.from(districtMap.values()).sort(
      (a, b) => b.areasCount - a.areasCount
    );
    const maxAreas = Math.max(1, ...districts.map((d) => d.areasCount));
    const peakSlot = Array.from(slotCount.values()).sort(
      (a, b) => b.count - a.count
    )[0];

    return {
      districts,
      maxAreas,
      totalHoursLabel: Number.isInteger(totalHours)
        ? `${totalHours} jam`
        : `${totalHours.toFixed(1).replace(".", ",")} jam`,
      peakSlot,
      facilities: Array.from(facilitiesSet).slice(0, 4),
    };
  }, [outages]);

  if (!analytics || analytics.districts.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Sebaran dampak kecamatan dan koridor fasilitas publik"
      className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] p-4 transition-colors sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pls-divider)] pb-3">
        <div className="flex items-center gap-2">
          <MapPinned className="h-4 w-4 text-[var(--pls-brand)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-[var(--pls-text)] sm:text-base">
            Sebaran Kecamatan &amp; Koridor Terdampak
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--pls-text-muted)]">
          {analytics.peakSlot && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                Jendela terbanyak:{" "}
                <strong className="font-mono font-semibold text-[var(--pls-text)] tabular-nums">
                  {analytics.peakSlot.label}
                </strong>
              </span>
            </span>
          )}
          <span className="text-[var(--pls-border)]" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
            <span>
              Total rentang aktif:{" "}
              <strong className="font-mono font-semibold text-[var(--pls-text)] tabular-nums">
                {analytics.totalHoursLabel}
              </strong>
            </span>
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {analytics.districts.slice(0, 5).map((dist) => {
          const isSelected = selectedDistrict === dist.id;
          const pct = Math.max(
            14,
            Math.round((dist.areasCount / analytics.maxAreas) * 100)
          );
          return (
            <button
              key={dist.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() =>
                onSelectDistrict?.(isSelected ? "all" : dist.id)
              }
              title={
                isSelected
                  ? `Tampilkan semua kecamatan (hapus filter ${dist.label})`
                  : `Saring jadwal & peta untuk ${dist.label}`
              }
              className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                isSelected
                  ? "border-[var(--pls-brand)] bg-[var(--pls-brand-soft)] ring-2 ring-[var(--pls-brand)]/20"
                  : "border-[var(--pls-border)] bg-[var(--pls-surface-muted)] hover:border-[var(--pls-brand)]/60 hover:bg-[var(--pls-surface)]"
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-bold text-[var(--pls-text)]">
                  {dist.label}
                </span>
                <span className="shrink-0 font-mono text-xs font-bold text-[var(--pls-brand)] tabular-nums">
                  {dist.areasCount}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/70">
                <div
                  style={{
                    width: `${pct}%`,
                    backgroundColor: dist.color,
                  }}
                  className="h-full rounded-full transition-all"
                />
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-[var(--pls-text-subtle)]">
                {dist.areasCount} titik · {dist.schedulesCount} jadwal
              </p>
            </button>
          );
        })}
      </div>

      {analytics.facilities.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--pls-divider)] pt-2.5 text-xs text-[var(--pls-text-muted)]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pls-text)]">
            <Landmark className="h-3.5 w-3.5 text-[var(--pls-brand)]" aria-hidden="true" />
            <span>Koridor fasilitas publik terdekat:</span>
          </span>
          <span>{analytics.facilities.join(" · ")}</span>
        </div>
      )}
    </section>
  );
}
