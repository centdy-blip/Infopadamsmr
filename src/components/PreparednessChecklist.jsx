import { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldCheck,
  Square,
} from "lucide-react";
import { PREPAREDNESS_GUIDES } from "../data/outages.js";
import { getWitaLiveStatus } from "../utils/dateFormatter.js";

const PREP_STORAGE_KEY = "pls_preparedness_checked_v1";

function loadCheckedMap() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PREP_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function PreparednessChecklist({
  outages = [],
  nowDate = new Date(),
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [checkedMap, setCheckedMap] = useState(loadCheckedMap);

  const guide = useMemo(() => {
    let hasActive = false;
    let hasUpcoming = false;

    for (const item of outages) {
      if (!item || item.status === "completed") continue;
      const live = getWitaLiveStatus(
        item.date,
        item.start_time,
        item.end_time,
        item.status,
        nowDate
      );
      if (live.phase === "active" || live.phase === "elapsed") {
        hasActive = true;
        break;
      }
      if (live.phase === "upcoming") {
        hasUpcoming = true;
      }
    }

    if (hasActive) return PREPAREDNESS_GUIDES.active;
    if (hasUpcoming) return PREPAREDNESS_GUIDES.upcoming;
    return PREPAREDNESS_GUIDES.normal;
  }, [outages, nowDate]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREP_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, [checkedMap]);

  const completedCount = guide.items.filter(
    (item) => Boolean(checkedMap[`${guide.phase}:${item.id}`])
  ).length;

  function toggleItem(itemId) {
    const key = `${guide.phase}:${itemId}`;
    setCheckedMap((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function resetCurrentGuide() {
    setCheckedMap((prev) => {
      const next = { ...prev };
      for (const item of guide.items) {
        delete next[`${guide.phase}:${item.id}`];
      }
      return next;
    });
  }

  return (
    <section
      aria-label="Panduan kesiapsiagaan listrik warga"
      className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex min-h-[38px] flex-1 items-center gap-2.5 text-left"
        >
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${
              guide.phase === "active"
                ? "text-red-600"
                : guide.phase === "upcoming"
                  ? "text-amber-600"
                  : "text-[#007A91]"
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-900 sm:text-sm">
              {guide.title}
            </span>
            <span className="ml-2 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              · {completedCount}/{guide.items.length} siap
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {isOpen && completedCount > 0 && (
            <button
              type="button"
              onClick={resetCurrentGuide}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Ulangi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <span>{isOpen ? "Tutup Panduan" : "Buka Checklist"}</span>
            {isOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="mb-2.5 text-xs text-slate-500">{guide.subtitle}</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {guide.items.map((item) => {
              const checked = Boolean(checkedMap[`${guide.phase}:${item.id}`]);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleItem(item.id)}
                    className={`flex min-h-[42px] w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs leading-snug transition-colors ${
                      checked
                        ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
                        : "border-slate-200/85 bg-slate-50/60 text-slate-800 hover:bg-white"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    )}
                    <span className={checked ? "line-through opacity-80" : ""}>
                      {item.text}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
