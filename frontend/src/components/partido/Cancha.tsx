import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

/** Panel verde con las líneas del campo. Se usa una vez por pantalla, para el partido principal. */
export function Cancha({ className, children, ...props }: ComponentPropsWithoutRef<"section">) {
  return (
    <section className={cn("cancha rounded-lg", className)} {...props}>
      <svg className="cancha-lineas" viewBox="0 0 1200 600" preserveAspectRatio="xMaxYMid slice" strokeWidth="5" aria-hidden>
        <path d="M600 -10V610M-10 60H1210M-10 540H1210" />
        <circle cx="600" cy="300" r="130" />
        <path d="M1210 150H990V450H1210M990 232A92 92 0 0 0 990 368" />
        <path d="M-10 150H210V450H-10M210 232A92 92 0 0 1 210 368" />
      </svg>
      {children}
    </section>
  );
}
