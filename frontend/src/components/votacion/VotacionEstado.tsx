import { CheckCircle2, Clock, Hourglass, XCircle } from "lucide-react";
import type { Votacion } from "@/types";
import { deadlineCountdown } from "@/lib/invite";

/** Píldora con el estado de la votación (y cuenta atrás si sigue abierta). */
export function VotacionEstado({ votacion }: { votacion: Votacion }) {
  if (votacion.estado === "ABIERTA") {
    const countdown = deadlineCountdown(votacion.cierraEn);
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
        <Clock size={12} aria-hidden />
        {votacion.cierraEn ? countdown ?? "Cerrando…" : "Abierta"}
      </span>
    );
  }
  if (votacion.estado === "PENDIENTE_DECISION") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning">
        <Hourglass size={12} aria-hidden /> Cerrada · falta elegir horario
      </span>
    );
  }
  if (votacion.estado === "RESUELTA") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">
        <CheckCircle2 size={12} aria-hidden /> Partido creado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      <XCircle size={12} aria-hidden /> Cancelada
    </span>
  );
}

export default VotacionEstado;
