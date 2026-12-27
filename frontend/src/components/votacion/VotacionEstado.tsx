import { CheckCircle2, Clock, Hourglass, XCircle } from "lucide-react";
import type { Votacion } from "@/types";
import { Badge } from "@/components/ui/badge";
import { deadlineCountdown } from "@/lib/invite";

/** Estado de la votación, con la cuenta atrás si sigue abierta. */
export function VotacionEstado({ votacion }: { votacion: Votacion }) {
  if (votacion.estado === "ABIERTA") {
    return (
      <Badge variant="info">
        <Clock aria-hidden />
        {votacion.cierraEn ? (deadlineCountdown(votacion.cierraEn, "votar") ?? "Cerrando") : "Abierta"}
      </Badge>
    );
  }
  if (votacion.estado === "PENDIENTE_DECISION") {
    return (
      <Badge variant="warning">
        <Hourglass aria-hidden /> Falta elegir horario
      </Badge>
    );
  }
  if (votacion.estado === "RESUELTA") {
    return (
      <Badge variant="success">
        <CheckCircle2 aria-hidden /> Partido creado
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <XCircle aria-hidden /> Cancelada
    </Badge>
  );
}

export default VotacionEstado;
