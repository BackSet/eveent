import { Check } from "lucide-react";
import type { VotacionOpcion } from "@/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const LOCALE = "es-ES";

export function formatHorario(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hour12: false });
  return { day: day.charAt(0).toUpperCase() + day.slice(1), time };
}

interface VotacionOpcionesProps {
  opciones: VotacionOpcion[];
  /** Opciones marcadas por quien vota. */
  seleccion: number[];
  onToggle?: (id: number) => void;
  /** Se pueden marcar/desmarcar. */
  editable: boolean;
  /** Opciones con más votos (resaltadas). */
  ganadoraIds?: number[];
  /** Horario elegido definitivamente. */
  elegidaId?: number | null;
  mostrarVotantes?: boolean;
  /** Modo elegir (organizador): un clic elige la opción en vez de marcarla. */
  onElegir?: (id: number) => void;
}

/** Lista de horarios con barra de votos; marcables si la votación está abierta. */
export function VotacionOpciones({
  opciones,
  seleccion,
  onToggle,
  editable,
  ganadoraIds = [],
  elegidaId,
  mostrarVotantes,
  onElegir,
}: VotacionOpcionesProps) {
  const max = Math.max(1, ...opciones.map((o) => o.votos));
  return (
    <ul className="space-y-2" aria-label="Horarios propuestos">
      {opciones.map((o) => {
        const { day, time } = formatHorario(o.fechaHora);
        const marcada = seleccion.includes(o.id);
        const elegida = elegidaId === o.id;
        const ganadora = !elegidaId && ganadoraIds.includes(o.id) && o.votos > 0;
        const contenido = (
          <>
            <span className="flex items-center gap-3">
              {editable && (
                <span
                  aria-hidden
                  className={cn(
                    "grid size-[22px] shrink-0 place-items-center rounded-sm border",
                    marcada ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                  )}
                >
                  {marcada && <Check size={16} />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="marcador block text-xl leading-[1.625rem]">{time}</span>
                <span className="block text-sm text-muted-foreground">{day}</span>
              </span>
              <span className="shrink-0 text-right text-sm">
                <span className="marcador">{o.votos}</span> <span className="text-muted-foreground">{o.votos === 1 ? "voto" : "votos"}</span>
              </span>
            </span>
            <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
              <span
                className={cn("block h-full rounded-full", elegida ? "bg-success" : ganadora ? "bg-primary" : "bg-muted-foreground")}
                style={{ width: `${(o.votos / max) * 100}%` }}
              />
            </span>
            {(elegida || ganadora || o.vencida || (mostrarVotantes && o.votantes.length > 0)) && (
              <span className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {elegida && (
                  <Badge variant="success">
                    <Check aria-hidden /> Elegido
                  </Badge>
                )}
                {ganadora && <Badge variant="secondary">Va ganando</Badge>}
                {o.vencida && <Badge variant="secondary">Ya pasó</Badge>}
                {mostrarVotantes && <span className="min-w-0 break-words">{o.votantes.join(", ")}</span>}
              </span>
            )}
          </>
        );
        const base = cn(
          "block w-full rounded-lg border p-4 text-left transition-colors",
          marcada ? "border-primary-text bg-primary-soft" : "border-border bg-card",
          o.vencida && "opacity-60"
        );
        const accion = onElegir ?? (editable ? onToggle : undefined);
        return (
          <li key={o.id} className={accion ? undefined : base}>
            {accion ? (
              <button
                type="button"
                {...(onElegir ? {} : { role: "checkbox", "aria-checked": marcada })}
                disabled={o.vencida}
                onClick={() => accion(o.id)}
                className={cn(base, !marcada && "hover:bg-accent", "disabled:cursor-not-allowed")}
              >
                {contenido}
              </button>
            ) : (
              contenido
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default VotacionOpciones;
