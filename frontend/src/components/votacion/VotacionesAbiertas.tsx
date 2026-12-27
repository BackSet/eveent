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
    <section aria-labelledby="votaciones-abiertas" className={cn("space-y-3", className)}>
      <h2 id="votaciones-abiertas" className="titulo-seccion">
        Votaciones de horario
      </h2>
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {activas.map((v) => {
          const falta = v.estado === "ABIERTA" && v.puedeVotar && !v.yaVote;
          const decidir = v.estado === "PENDIENTE_DECISION";
          return (
            <li key={v.id}>
              <Link
                to={`/votaciones/${v.id}`}
                className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
              >
                <Vote size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold">{v.titulo}</p>
                  <p className="text-sm text-muted-foreground">
                    {v.grupoNombre}. {v.opciones.length} horarios, {v.totalVotantes}{" "}
                    {v.totalVotantes === 1 ? "persona votó" : "personas votaron"}.
                  </p>
                </div>
                <VotacionEstado votacion={v} />
                <span className="flex items-center gap-1 text-sm font-semibold text-primary-text">
                  {falta ? "Votar" : decidir ? "Elegir horario" : "Ver"}
                  <ChevronRight size={18} aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default VotacionesAbiertas;
