import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SelectorLateralProps {
  label: string;
  items: { id: number; titulo: string; detalle?: string; icono?: ReactNode }[];
  activoId?: number;
  onSelect: (id: number) => void;
}

/** Lista para elegir qué se ve al lado. En pantallas pequeñas pasa a ser una fila que se desliza. */
export function SelectorLateral({ label, items, activoId, onSelect }: SelectorLateralProps) {
  return (
    <ul aria-label={label} className="scroll-x -mx-1 flex gap-2 p-1 lg:mx-0 lg:flex-col lg:p-0">
      {items.map((item) => (
        <li key={item.id} className="shrink-0">
          <button
            type="button"
            aria-pressed={item.id === activoId}
            onClick={() => onSelect(item.id)}
            className={cn(
              "flex min-h-11 w-full max-w-64 items-center gap-3 rounded-lg border px-4 py-2.5 text-left lg:max-w-none",
              item.id === activoId ? "border-primary-text bg-primary-soft" : "border-border bg-card hover:bg-accent"
            )}
          >
            {item.icono}
            <span className="min-w-0">
              <span className="block truncate font-semibold">{item.titulo}</span>
              {item.detalle && <span className="block truncate text-sm text-muted-foreground">{item.detalle}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
