import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getDeporteIcon } from "@/lib/iconography";

/** Icono inline según deporte (filas de listas, tabs). */
export function DeporteIcon({
  nombre,
  size = 16,
  className,
}: {
  nombre?: string | null;
  size?: number;
  className?: string;
}) {
  const Icon = getDeporteIcon(nombre);
  return (
    <Icon
      size={size}
      className={cn("shrink-0 text-muted-foreground", className)}
      strokeWidth={1.75}
      aria-hidden
    />
  );
}

/** Icono de módulo de permisos (Roles, Permisos). */
export function ModuleIcon({
  icon: Icon,
  size = 16,
  className,
}: {
  icon: LucideIcon;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center size-9 rounded-md bg-muted shrink-0",
        className
      )}
      aria-hidden
    >
      <Icon size={size} className="text-foreground" strokeWidth={1.75} />
    </span>
  );
}
