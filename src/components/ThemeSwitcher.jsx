import { Clock, Moon, Palette, Sun, Zap } from "lucide-react";
import { THEME_OPTIONS } from "../hooks/useAppTheme.ts";

const THEME_ICONS = {
  "pln-day": Sun,
  "pln-night": Moon,
  "pln-volt": Zap,
  "pln-auto": Clock,
};

export default function ThemeSwitcher({
  themeMode,
  resolvedTheme,
  onChangeTheme,
  compact = false,
}) {
  const activeMeta =
    THEME_OPTIONS.find((item) => item.id === themeMode) || THEME_OPTIONS[0];
  const resolvedLabel =
    resolvedTheme === "pln-night"
      ? "Mode Malam"
      : resolvedTheme === "pln-volt"
        ? "Mode Energi"
        : "Mode Cerah";

  return (
    <section
      aria-label="Pengaturan tema tampilan PLN Mobile"
      className={`civic-card flex flex-col gap-2.5 rounded-2xl border border-[var(--pls-border)] bg-[var(--pls-surface)] px-3.5 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
        compact ? "text-xs" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--pls-brand-soft)] text-[var(--pls-brand)]">
          <Palette className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-bold text-[var(--pls-text)]">
              Tema Tampilan PLN Mobile
            </span>
            <span className="text-[var(--pls-text-subtle)]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-[11px] font-semibold text-[var(--pls-brand)]">
              {themeMode === "pln-auto"
                ? `Otomatis (${resolvedLabel})`
                : activeMeta.label}
            </span>
          </div>
          <p className="hidden truncate text-[11px] text-[var(--pls-text-muted)] sm:block">
            {activeMeta.description}
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Pilih kombinasi warna tema"
        className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-[var(--pls-border)] bg-[var(--pls-surface-muted)] p-1"
      >
        {THEME_OPTIONS.map((option) => {
          const IconComponent = THEME_ICONS[option.id] || Sun;
          const isSelected = themeMode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              title={option.description}
              onClick={() => onChangeTheme?.(option.id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                isSelected
                  ? "bg-[var(--pls-surface)] text-[var(--pls-brand)] shadow-xs ring-1 ring-[var(--pls-border)]"
                  : "text-[var(--pls-text-muted)] hover:text-[var(--pls-text)]"
              }`}
            >
              <span className="flex items-center -space-x-1" aria-hidden="true">
                {option.swatches.slice(1).map((colorHex, idx) => (
                  <span
                    key={`${option.id}-${idx}`}
                    style={{ backgroundColor: colorHex }}
                    className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white/80 dark:ring-slate-900"
                  />
                ))}
              </span>
              <IconComponent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{option.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
