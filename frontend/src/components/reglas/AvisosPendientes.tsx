import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Megaphone } from "lucide-react";
import api from "@/services/api";
import type { PartidoPendiente } from "@/types";
import { formatDateTime } from "@/lib/formatDate";

/** Partidos a los que voy con avisos o reglas sin leer. No muestra nada si estoy al día. */
export function AvisosPendientes({ version }: { version?: string }) {
  const [partidos, setPartidos] = useState<PartidoPendiente[]>([]);

  // `version` cambia al responder: apuntarse a un partido puede traer reglas por leer.
  useEffect(() => {
    let cancelado = false;
    api.get<PartidoPendiente[]>("/api/avisos/pendientes").then(({ data }) => !cancelado && setPartidos(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [version]);

  if (partidos.length === 0) return null;

  return (
    <section aria-labelledby="avisos-pendientes" className="space-y-3">
      <h2 id="avisos-pendientes" className="titulo-seccion">
        Avisos sin leer
      </h2>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {partidos.map((p) => (
          <li key={p.convocatoriaId}>
            <Link
              to={`/convocatorias/${p.convocatoriaId}`}
              className="flex min-h-16 items-start gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
            >
              <Megaphone size={20} aria-hidden className="mt-0.5 shrink-0 text-warning" />
              <span className="min-w-0 flex-1 space-y-1.5">
                {p.avisos.map((a) => (
                  <span key={a.id} className="block whitespace-pre-line break-words font-semibold">
                    {a.texto}
                  </span>
                ))}
                {p.reglasNuevas && <span className="block">Tiene reglas que aún no has leído.</span>}
                <span className="block text-sm text-muted-foreground">
                  {p.titulo}. {formatDateTime(p.fechaHora ?? null)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-text">
                Leer <ChevronRight size={18} aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
