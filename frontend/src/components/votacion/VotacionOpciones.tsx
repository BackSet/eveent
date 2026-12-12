import { Check, Crown } from "lucide-react";
import type { VotacionOpcion } from "@/types";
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
        const ganadora = !elegidaId && ganadoraIds.includes(o.id) && o.votos > 0;
        const elegida = elegidaId === o.id;
        const deshabilitada = o.vencida;
        const content = (
          <>
            <div className="flex items-center gap-3">
              {editable && (
                <span
                  aria-hidden
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                    marcada ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"
                  )}
                >
                  {marcada && <Check size={14} strokeWidth={3} />}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="text-lg font-bold tabular-nums text-foreground">{time}</span>
                  <span className="text-muted-foreground">{day}</span>
                  {elegida && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                      <Check size={12} aria-hidden /> Elegido
                    </span>
                  )}
                  {!elegida && ganadora && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      <Crown size={12} aria-hidden /> Más votado
                    </span>
                  )}
                  {deshabilitada && <span className="text-xs text-muted-foreground">(ya no disponible)</span>}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                {o.votos} <span className="font-normal text-muted-foreground">{o.votos === 1 ? "voto" : "votos"}</span>
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className={cn("h-full rounded-full transition-all", ganadora || elegida ? "bg-primary" : "bg-primary/40")}
                style={{ width: `${(o.votos / max) * 100}%` }}
              />
            </div>
            {mostrarVotantes && o.votantes.length > 0 && (
              <p className="mt-1.5 text-xs text-muted-foreground">{o.votantes.join(", ")}</p>
            )}
          </>
        );
        const base = cn(
          "block w-full rounded-xl border p-3 text-left transition-colors",
          elegida ? "border-success/60 bg-success/5" : marcada ? "border-primary/60 bg-primary/5" : "border-border bg-card",
          deshabilitada && "opacity-60"
        );
        if (onElegir) {
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={deshabilitada}
                onClick={() => onElegir(o.id)}
                className={cn(base, "hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed")}
              >
                {content}
              </button>
            </li>
          );
        }
        if (editable) {
          return (
            <li key={o.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={marcada}
                disabled={deshabilitada}
                onClick={() => onToggle?.(o.id)}
                className={cn(base, "hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed")}
              >
                {content}
              </button>
            </li>
          );
        }
        return <li key={o.id} className={base}>{content}</li>;
      })}
    </ul>
  );
}

export default VotacionOpciones;
