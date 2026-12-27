import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Clock, MapPin, UsersRound } from "lucide-react";
import type { Convocatoria } from "@/types";
import { DeporteIcon } from "@/components/ui/page-icon";
import { ConvocatoriaEstadoCell } from "@/components/ui/entity-badges";
import { CupoMeter } from "@/components/partido/CupoMeter";
import { RsvpButtons, type Respuesta } from "@/components/partido/RsvpButtons";
import { formatDia, formatTime } from "@/lib/formatDate";
import { horaLlegada } from "@/lib/reglas";
import { cn } from "@/lib/utils";

interface PartidoCardProps {
  conv: Convocatoria;
  onResponder?: (conv: Convocatoria, respuesta: Respuesta) => void;
  guardando?: Respuesta | null;
  /** No puede responder (cuenta suspendida). */
  bloqueado?: boolean;
  /** Menú de organización. */
  menu?: ReactNode;
  /** Acción que sustituye a Voy / No voy, por ejemplo publicar un borrador. */
  accion?: ReactNode;
  className?: string;
}

/** ¿Se puede contestar todavía desde la tarjeta? */
export function puedeResponder(conv: Convocatoria): boolean {
  return conv.estado === "ABIERTA" && !conv.inscripcionCerrada && conv.puedeInscribirse !== false;
}

/** Un partido de un vistazo: a qué hora, dónde, cuántos faltan y tu respuesta. */
export function PartidoCard({ conv, onResponder, guardando, bloqueado, menu, accion, className }: PartidoCardProps) {
  const completo = !!conv.cupoMaximo && (conv.confirmados ?? 0) >= conv.cupoMaximo;
  const llegada = conv.estado === "ABIERTA" ? horaLlegada(conv.fechaHora, conv.minutosAntes) : null;
  const responde = onResponder && puedeResponder(conv);
  const mostrarCupo = conv.confirmados != null && (conv.estado === "ABIERTA" || conv.estado === "EN_PROGRESO");

  return (
    <article className={cn("relative flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-4", className)}>
      <div className="flex items-start gap-4">
        <div className="w-[4.75rem] shrink-0 border-r border-border pr-3">
          <p className="marcador text-xl leading-[1.625rem]">{conv.fechaHora ? formatTime(conv.fechaHora) : "--:--"}</p>
          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{formatDia(conv.fechaHora)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-words font-semibold leading-[1.375rem]">
            {/* El enlace cubre la tarjeta; los botones quedan por encima. */}
            <Link to={`/convocatorias/${conv.id}`} className="after:absolute after:inset-0 after:rounded-lg hover:underline">
              {conv.titulo}
            </Link>
          </h3>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <DeporteIcon nombre={conv.deporteNombre} />
              <span className="truncate">{conv.deporteNombre}</span>
            </li>
            {conv.lugar && (
              <li className="flex items-center gap-1.5">
                <MapPin size={16} className="shrink-0" aria-hidden />
                <span className="truncate">{conv.lugar}</span>
              </li>
            )}
            {llegada && (
              <li className="flex items-center gap-1.5">
                <Clock size={16} className="shrink-0" aria-hidden />
                <span>Llega a las {llegada}</span>
              </li>
            )}
            {conv.grupoNombre && (
              <li className="flex items-center gap-1.5">
                <UsersRound size={16} className="shrink-0" aria-hidden />
                <span className="truncate">{conv.grupoNombre}</span>
              </li>
            )}
          </ul>
        </div>
        {menu && <div className="relative z-10 -mr-2 -mt-2">{menu}</div>}
      </div>

      <ConvocatoriaEstadoCell conv={conv} recurrente={!!conv.configuracionRecurrenteId} ocultarAbierto />

      {mostrarCupo && <CupoMeter confirmados={conv.confirmados ?? 0} cupoMaximo={conv.cupoMaximo} />}

      {(accion || responde) && (
        <div className="relative z-10 mt-auto">
          {accion ?? (
            <RsvpButtons
              estado={conv.miEstado}
              completo={completo}
              guardando={guardando}
              disabled={bloqueado}
              titulo={conv.titulo}
              onResponder={(r) => onResponder!(conv, r)}
            />
          )}
        </div>
      )}
    </article>
  );
}
