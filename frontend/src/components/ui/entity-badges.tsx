import { CalendarX, CheckCircle2, CirclePlay, Hourglass, Pencil, Repeat, XCircle, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CONVOCATORIA_ESTADO_COLORS, ESTADO_COLORS, ESTADO_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { isBorradorConFechaPasada, type BorradorSchedule } from "@/lib/convocatoriaDraft";
import { deadlineCountdown } from "@/lib/invite";

const ESTADO_ICONS: Record<string, LucideIcon> = {
  BORRADOR: Pencil,
  ABIERTA: CheckCircle2,
  EN_PROGRESO: CirclePlay,
  FINALIZADA: CheckCircle2,
  CANCELADA: XCircle,
  ASISTIRE: CheckCircle2,
  NO_ASISTIRE: XCircle,
  PENDIENTE: Hourglass,
  LISTA_ESPERA: Hourglass,
};

/** Estado con icono y palabra: el color nunca va solo. */
export function ConvocatoriaEstadoBadge({ estado, className }: { estado: string; className?: string }) {
  const Icon = ESTADO_ICONS[estado];
  return (
    <Badge variant={CONVOCATORIA_ESTADO_COLORS[estado] || "secondary"} className={className}>
      {Icon && <Icon aria-hidden />}
      {ESTADO_LABELS[estado] || estado}
    </Badge>
  );
}

export function AsistenciaEstadoBadge({ estado, className }: { estado: string; className?: string }) {
  const Icon = ESTADO_ICONS[estado];
  return (
    <Badge variant={ESTADO_COLORS[estado] || "secondary"} className={className}>
      {Icon && <Icon aria-hidden />}
      {ESTADO_LABELS[estado] || estado}
    </Badge>
  );
}

/** Lo que conviene saber del partido: estado, si es fijo y cuándo cierran las confirmaciones. */
export function ConvocatoriaEstadoCell({
  conv,
  recurrente,
  ocultarAbierto,
  className,
}: {
  conv: BorradorSchedule & {
    estado: string;
    inscripcionCerrada?: boolean;
    fechaLimiteInscripcion?: string | null;
  };
  recurrente?: boolean;
  /** «Abierto» es lo normal en una lista de próximos: no hace falta repetirlo. */
  ocultarAbierto?: boolean;
  className?: string;
}) {
  const vencido = conv.estado === "BORRADOR" && isBorradorConFechaPasada(conv);
  const abierta = conv.estado === "ABIERTA";
  const cierre = abierta && !conv.inscripcionCerrada ? deadlineCountdown(conv.fechaLimiteInscripcion) : null;
  const cerrada = abierta && conv.inscripcionCerrada;
  if (abierta && ocultarAbierto && !cierre && !cerrada && !recurrente) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {!(abierta && ocultarAbierto) && <ConvocatoriaEstadoBadge estado={conv.estado} />}
      {vencido && (
        <Badge variant="warning">
          <CalendarX aria-hidden /> La fecha ya pasó
        </Badge>
      )}
      {cerrada && (
        <Badge variant="secondary">
          <Hourglass aria-hidden /> Confirmaciones cerradas
        </Badge>
      )}
      {cierre && (
        <Badge variant="warning">
          <Hourglass aria-hidden /> {cierre}
        </Badge>
      )}
      {recurrente && (
        <Badge variant="secondary">
          <Repeat aria-hidden /> Partido fijo
        </Badge>
      )}
    </div>
  );
}

export function RecurrenteEstadoBadge({ activo, className }: { activo: boolean; className?: string }) {
  return (
    <Badge variant={activo ? "success" : "secondary"} className={className}>
      {activo ? <CheckCircle2 aria-hidden /> : <Hourglass aria-hidden />}
      {activo ? "Activo" : "En pausa"}
    </Badge>
  );
}
