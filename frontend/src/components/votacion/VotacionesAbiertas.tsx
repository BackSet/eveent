import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Vote } from "lucide-react";
import api from "@/services/api";
import type { Votacion } from "@/types";
import { VotacionEstado } from "@/components/votacion/VotacionEstado";
import { cn } from "@/lib/utils";

interface VotacionesAbiertasProps {
  /** Solo las de este grupo. */
  grupoId?: number;
  className?: string;
}

/**
 * Votaciones de horario en curso: abiertas (resaltando las que me faltan) y, si las organizo,
 * las cerradas que esperan que elija horario. No muestra nada si no hay ninguna.
 */
export function VotacionesAbiertas({ grupoId, className }: VotacionesAbiertasProps) {
  const [votaciones, setVotaciones] = useState<Votacion[]>([]);

  useEffect(() => {
    let cancelled = false;
    api.get<Votacion[]>("/api/votaciones").then(({ data }) => {
      if (!cancelled) setVotaciones(data);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const activas = votaciones
    .filter((v) => (grupoId ? v.grupoId === grupoId : true))
    .filter((v) => (v.estado === "ABIERTA" && (v.puedeVotar || v.puedeGestionar))
      || (v.estado === "PENDIENTE_DECISION" && v.puedeGestionar));
  if (activas.length === 0) return null;

  return (
    <section aria-labelledby="votaciones-abiertas" className={cn("rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5", className)}>
      <h2 id="votaciones-abiertas" className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Vote size={16} aria-hidden className="text-primary" /> Votaciones de horario
      </h2>
      <ul className="mt-3 divide-y divide-border">
        {activas.map((v) => {
          const falta = v.estado === "ABIERTA" && v.puedeVotar && !v.yaVote;
          const decidir = v.estado === "PENDIENTE_DECISION";
          return (
            <li key={v.id}>
              <Link
                to={`/votaciones/${v.id}`}
                className="flex items-center gap-3 py-2.5 text-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{v.titulo}</p>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{v.grupoNombre}</span>
                    <span>· {v.opciones.length} horarios · {v.totalVotantes} votos</span>
                    <VotacionEstado votacion={v} />
                  </p>
                </div>
                {falta && <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">Vota</span>}
                {decidir && <span className="shrink-0 rounded-full bg-warning/20 px-2.5 py-0.5 text-xs font-semibold text-warning">Elige horario</span>}
                <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default VotacionesAbiertas;
