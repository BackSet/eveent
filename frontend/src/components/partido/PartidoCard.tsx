import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import type { Convocatoria } from "@/types";
import { ConvocatoriaEstadoCell } from "@/components/ui/entity-badges";
import { RsvpButtons, type Respuesta } from "@/components/partido/RsvpButtons";
import { resumenPartido } from "@/lib/convocatoriaList";
import { formatDia, formatTime } from "@/lib/formatDate";
import { plazasTotales } from "@/lib/quienJuega";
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

/** En la lista, la fecha de cierre solo importa el último día. */
function cierraPronto(conv: Convocatoria): boolean {
  return !!conv.fechaLimiteInscripcion && new Date(conv.fechaLimiteInscripcion).getTime() - Date.now() < 86_400_000;
}

/** Lo que contestaste, en una palabra. */
export function MiRespuesta({ estado }: { estado?: string | null }) {
  if (estado === "ASISTIRE")
    return (
      <span className="flex items-center gap-1 text-success">
        <Check size={16} aria-hidden /> Vas
      </span>
    );
  if (estado === "LISTA_ESPERA") return <span className="text-warning">En espera</span>;
  if (estado === "PENDIENTE") return <span className="text-primary-text">Responder</span>;
  if (estado === "NO_ASISTIRE") return <span className="font-normal text-muted-foreground">No vas</span>;
  return null;
}

/**
 * Un partido en una fila: a qué hora, dónde, cuántos faltan y tu respuesta. Los botones solo salen
 * mientras falta contestar. Va dentro de `ListaPartidos`.
 */
export function PartidoCard({ conv, onResponder, guardando, bloqueado, menu, accion, className }: PartidoCardProps) {
  const cupo = plazasTotales(conv);
  const confirmados = conv.confirmados ?? 0;
  const completo = cupo > 0 && confirmados >= cupo;
  const abierto = conv.estado === "ABIERTA" || conv.estado === "EN_PROGRESO";
  const contestado = !!conv.miEstado && conv.miEstado !== "PENDIENTE";
  const responde = onResponder && puedeResponder(conv) && !contestado;
  const llegada = conv.estado === "ABIERTA" ? horaLlegada(conv.fechaHora, conv.minutosAntes) : null;
  // La hora de llegada va primero para que no se corte en el celular.
  const resumen = [llegada && `Llega a las ${llegada}`, resumenPartido(conv)].filter(Boolean).join(" · ");
  const faltan = cupo - confirmados;
  const plazas =
    !abierto || conv.confirmados == null
      ? null
      : cupo === 0
        ? confirmados === 1 ? "Va 1" : `Van ${confirmados}`
        : completo ? "Completo" : faltan === 1 ? "Falta uno" : `Faltan ${faltan}`;

  return (
    <article className={cn("relative flex min-w-0 gap-4 px-4 py-4 hover:bg-muted/50 sm:px-5", className)}>
      <div className="w-16 shrink-0">
        <p className="marcador text-lg leading-[1.375rem]">{conv.fechaHora ? formatTime(conv.fechaHora) : "--:--"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{formatDia(conv.fechaHora)}</p>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-6">
        <div className={cn("min-w-0 flex-1", menu && "max-md:pr-7")}>
          <h3 className="line-clamp-2 break-words font-semibold leading-[1.375rem]">
            {/* El enlace cubre la fila; los botones quedan por encima. */}
            <Link to={`/convocatorias/${conv.id}`} className="after:absolute after:inset-0 focus-visible:outline-offset-[-2px]">
              {conv.titulo}
            </Link>
          </h3>
          {resumen && <p className="truncate text-sm text-muted-foreground">{resumen}</p>}
          <ConvocatoriaEstadoCell
            conv={cierraPronto(conv) ? conv : { ...conv, fechaLimiteInscripcion: null }}
            ocultarAbierto
            className="mt-2"
          />
        </div>

        {(plazas || contestado) && (
          <p className="flex items-center gap-3 text-sm font-semibold md:justify-end">
            {contestado && <MiRespuesta estado={conv.miEstado} />}
            {plazas && (
              <span className={faltan === 1 ? "text-primary-text" : "font-normal text-muted-foreground"}>{plazas}</span>
            )}
          </p>
        )}

        {(accion || responde) && (
          <div className="relative z-10 mt-2 md:mt-0 md:w-56 md:shrink-0">
            {accion ?? (
              <RsvpButtons
                size="sm"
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
      </div>

      {menu && <div className="absolute right-1 top-1.5 z-10 empty:hidden md:static md:-mr-3 md:self-center">{menu}</div>}
    </article>
  );
}

/** Lista de partidos: una sola caja con filas separadas por una línea. */
export function ListaPartidos({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">{children}</div>;
}
