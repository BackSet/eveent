import { Link } from "react-router-dom";
import { MoreVertical, Pause, Pencil, Play, Trash2 } from "lucide-react";
import type { ConfiguracionRecurrente } from "@/types";
import { Button } from "@/components/ui/button";
import { RecurrenteEstadoBadge } from "@/components/ui/entity-badges";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { humanizeRRule } from "@/lib/rruleHumanizer";
import { formatTimeOnly } from "@/lib/formatDate";
import { enfrentamiento } from "@/lib/quienJuega";
import { textoApertura } from "@/lib/horarioFijo";

const DIAS_CORTOS: Record<string, string> = { MO: "Lun", TU: "Mar", WE: "Mié", TH: "Jue", FR: "Vie", SA: "Sáb", SU: "Dom" };
const ORDEN = Object.keys(DIAS_CORTOS);

interface PartidoFijoCardProps {
  regla: ConfiguracionRecurrente;
  puedeGestionar: boolean;
  puedeEliminar: boolean;
  onAlternar: () => void;
  onEliminar: () => void;
}

/** Un partido que se repite solo: cuándo, dónde y si está activo. */
export function PartidoFijoCard({ regla, puedeGestionar, puedeEliminar, onAlternar, onEliminar }: PartidoFijoCardProps) {
  const horarios = Object.entries(regla.horariosPorDia || {}).sort(([a], [b]) => ORDEN.indexOf(a) - ORDEN.indexOf(b));
  const horario = horarios[0]?.[1];
  const variosHorarios = new Set(horarios.map(([, h]) => h.horaEvento)).size > 1;
  const aperturas = new Set(horarios.map(([, h]) => textoApertura(h)));
  const quienes = [enfrentamiento(regla) ?? regla.grupoDestinoNombre, regla.tipoInvitacion === "ABIERTA" ? "Público" : "Privado"];

  return (
    <article className="flex items-start gap-4 px-4 py-4 sm:px-5">
      <p className="marcador w-16 shrink-0 text-lg leading-[1.375rem]">{formatTimeOnly(horario?.horaEvento)}</p>
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-semibold leading-[1.375rem]">{regla.titulo}</h3>
        <p className="text-sm text-muted-foreground">{humanizeRRule(regla.rruleExpression)}</p>
        {variosHorarios && (
          <p className="text-sm text-muted-foreground">
            {horarios.map(([dia, h]) => `${DIAS_CORTOS[dia] ?? dia} ${formatTimeOnly(h.horaEvento)}`).join(", ")}
          </p>
        )}
        {aperturas.size === 1 && (
          <p className="text-sm text-muted-foreground">
            {regla.publicarAutomaticamente === false ? "Se confirma cuando lo publicas" : `Se confirma desde ${[...aperturas][0]}`}
          </p>
        )}
        <p className="break-words text-sm text-muted-foreground">{[regla.lugar, ...quienes].filter(Boolean).join(" · ")}</p>
        {!regla.activo && <RecurrenteEstadoBadge activo={false} className="mt-2" />}
      </div>
      {(puedeGestionar || puedeEliminar) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-3 -mt-2.5" aria-label={`Organizar ${regla.titulo}`}>
              <MoreVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {puedeGestionar && (
              <>
                <DropdownMenuItem asChild>
                  <Link to={`/convocatorias/recurrentes/${regla.id}/edit`}>
                    <Pencil aria-hidden /> Editar
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onAlternar}>
                  {regla.activo ? <Pause aria-hidden /> : <Play aria-hidden />}
                  {regla.activo ? "Pausar" : "Activar"}
                </DropdownMenuItem>
              </>
            )}
            {puedeEliminar && (
              <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onEliminar}>
                <Trash2 aria-hidden /> Eliminar
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </article>
  );
}
