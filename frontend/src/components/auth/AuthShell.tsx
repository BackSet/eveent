import type { ReactNode } from "react";
import { CalendarCheck, Shuffle, Users } from "lucide-react";

const HIGHLIGHTS = [
  { icon: CalendarCheck, title: "Convocatorias claras", text: "Publica partidos y confirma asistencia en segundos." },
  { icon: Shuffle, title: "Equipos equilibrados", text: "Arma bandos según las posiciones de cada jugador." },
  { icon: Users, title: "Tu grupo, organizado", text: "Grupos, listas de espera y recordatorios en un solo lugar." },
];

/**
 * Marco de las pantallas de acceso: panel de marca a la izquierda (escritorio)
 * y el formulario centrado a la derecha. En móvil solo se muestra el formulario.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden border-r border-border bg-muted/40 p-10 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-primary/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-info/10 blur-3xl"
        />

        <div className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-base font-black text-primary-foreground shadow-sm">
            E
          </span>
          <span className="text-lg font-bold tracking-tight text-foreground">Event</span>
        </div>

        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-foreground text-balance">
              Organiza tus partidos sin perseguir a nadie por chat.
            </h2>
            <p className="text-base text-muted-foreground text-pretty">
              Convocatorias, asistencias y alineaciones para tu equipo o liga.
            </p>
          </div>
          <ul className="space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border bg-background text-primary">
                  <Icon size={18} aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">{title}</p>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-muted-foreground">© {new Date().getFullYear()} Event</p>
      </aside>

      <main className="flex items-start justify-center px-4 py-10 sm:items-center sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-base font-black text-primary-foreground shadow-sm">
              E
            </span>
            <span className="text-lg font-bold tracking-tight text-foreground">Event</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
