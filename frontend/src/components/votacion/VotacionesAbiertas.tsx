import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Vote } from "lucide-react";
import api from "@/services/api";
import type { Votacion } from "@/types";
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
    <section aria-label="Votaciones de horario" className={className}>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {activas.map((v) => {
          const falta = v.estado === "ABIERTA" && v.puedeVotar && !v.yaVote;
          const decidir = v.estado === "PENDIENTE_DECISION";
          return (
            <li key={v.id}>
              <Link
                to={`/votaciones/${v.id}`}
                className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-muted/50 focus-visible:outline-offset-[-2px] sm:px-5"
              >
                <Vote size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{v.titulo}</p>
                  <p className={cn("text-sm", falta || decidir ? "text-primary-text" : "text-muted-foreground")}>
                    {falta
                      ? "Falta tu voto"
                      : decidir
                        ? "Elige el horario"
                        : v.totalVotantes === 1
                          ? "1 persona votó"
                          : `${v.totalVotantes} personas votaron`}
                  </p>
                </div>
                <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default VotacionesAbiertas;
