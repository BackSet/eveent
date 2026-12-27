import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { Cancha } from "@/components/partido/Cancha";

/**
 * Marco de las pantallas sin menú (acceso, invitaciones y votaciones): la cancha de la marca a la
 * izquierda en computadora, y el contenido centrado. En pantallas pequeñas queda solo el logotipo.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Cancha aria-label="Presentación" className="hidden rounded-none p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <Logo className="h-9 text-cal" />
        <div className="max-w-md">
          <div className="flex gap-2.5" aria-hidden>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="size-5 rounded-full bg-cal" />
            ))}
            <span className="size-5 rounded-full bg-primary" />
          </div>
          <p className="mt-6 font-display text-4xl font-extrabold leading-[1.1] text-balance">Siempre falta uno.</p>
          <p className="mt-4 text-lg text-pretty">
            Arma el partido, comparte el enlace y mira quién va. Los equipos salen parejos.
          </p>
        </div>
        <span aria-hidden />
      </Cancha>

      <main className="flex items-start justify-center px-4 py-8 sm:items-center sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo className="h-8" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
