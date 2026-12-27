import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ProfileSectionCardProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Un bloque de ajustes del perfil: título, para qué sirve y sus campos. */
export function ProfileSectionCard({ title, description, children, className }: ProfileSectionCardProps) {
  return (
    <section aria-label={title} className={cn("min-w-0 space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6", className)}>
      <div className="space-y-1">
        <h2 className="titulo-seccion">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
