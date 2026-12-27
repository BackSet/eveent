import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  /** Título corto: qué pasa. */
  title: string;
  /** Qué puede hacer la persona. */
  description?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

/** Cuatro cupos libres y el punto naranja de la marca. */
function CuposVacios() {
  return (
    <div className="mb-2 flex gap-1.5" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="size-3.5 rounded-full border-2 border-input" />
      ))}
      <span className="size-3.5 rounded-full bg-primary" />
    </div>
  );
}

/** Estado vacío: explica qué pasa y ofrece el siguiente paso. */
export function EmptyState({ title, description, action, secondaryAction, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-12 text-center", className)}>
      <CuposVacios />
      <h2 className="titulo-seccion">{title}</h2>
      {description && <p className="max-w-[44ch] text-muted-foreground">{description}</p>}
      {(action || secondaryAction) && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
