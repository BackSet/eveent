import { cn } from "@/lib/utils";

export interface PresetOption {
  id: string;
  label: string;
  onClick: () => void;
}

interface PresetChipsProps {
  options: PresetOption[];
  activeId?: string;
  className?: string;
  /** Para lectores de pantalla: qué se está eligiendo. */
  label?: string;
}

/** Botón de opción o filtro: contorno en reposo, naranja suave cuando está elegido. */
export const chipClass = (active: boolean, className?: string) =>
  cn(
    "inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11",
    active
      ? "border-primary-text bg-primary-soft text-primary-text"
      : "border-input bg-card text-foreground hover:bg-accent",
    className
  );

/** Fila de opciones: se desliza en el móvil y salta de línea desde `sm`. */
export function PresetChips({ options, activeId, className, label }: PresetChipsProps) {
  if (options.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={label}
      className={cn("scroll-x -mx-1 flex gap-2 p-1 sm:flex-wrap sm:overflow-visible", className)}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={activeId === opt.id}
          className={chipClass(activeId === opt.id)}
          onClick={opt.onClick}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
