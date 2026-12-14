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
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export default function PreparednessChecklist({
  outages = [],
  nowDate = new Date(),
  defaultOpen = false,
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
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

  const completedCount = guide.items.filter((item) =>
    Boolean(checkedMap[`${guide.phase}:${item.id}`])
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
      className="civic-card rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-4 py-3.5 transition-colors sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex min-h-[44px] flex-1 items-center gap-2.5 text-left"
        >
          <ShieldCheck
            className={`h-4.5 w-4.5 shrink-0 ${
              guide.phase === "active"
                ? "text-red-600 dark:text-red-400"
                : guide.phase === "upcoming"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-[var(--pls-brand)]"
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <span className="text-sm font-bold text-[var(--pls-text)]">
              {guide.title}
            </span>
            <span className="ml-2 font-mono text-xs font-semibold text-[var(--pls-text-subtle)] tabular-nums">
              · {completedCount}/{guide.items.length} siap
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {isOpen && completedCount > 0 && (
            <button
              type="button"
              onClick={resetCurrentGuide}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3 py-1.5 text-xs font-medium text-[var(--pls-text-muted)] transition-colors hover:bg-[var(--pls-surface-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ulangi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--pls-text)] transition-colors hover:bg-[var(--pls-surface-hover)]"
          >
            <span>{isOpen ? "Tutup" : "Checklist"}</span>
            {isOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="mt-3 border-t border-[var(--pls-divider)] pt-3">
          <p className="mb-3 text-xs leading-relaxed text-[var(--pls-text-muted)]">
            {guide.subtitle}
          </p>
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
                    className={`flex min-h-[46px] w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs leading-snug transition-colors ${
                      checked
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/45 dark:text-emerald-200"
                        : "border-[var(--pls-border)] bg-[var(--pls-surface-muted)] text-[var(--pls-text)] hover:bg-[var(--pls-surface-hover)]"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pls-text-subtle)]"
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
