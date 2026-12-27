import { Link } from "react-router-dom";
import { MapPin, MoreVertical, Pause, Pencil, Play, Repeat, Trash2, UsersRound } from "lucide-react";
import type { ConfiguracionRecurrente } from "@/types";
import { Button } from "@/components/ui/button";
import { DeporteIcon } from "@/components/ui/page-icon";
import { RecurrenteEstadoBadge } from "@/components/ui/entity-badges";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { humanizeRRule } from "@/lib/rruleHumanizer";
import { formatTimeOnly } from "@/lib/formatDate";

interface PartidoFijoCardProps {
  regla: ConfiguracionRecurrente;
  puedeGestionar: boolean;
  puedeEliminar: boolean;
  onAlternar: () => void;
  onEliminar: () => void;
}

/** Un partido que se repite solo: cuándo, dónde y si está activo. */
export function PartidoFijoCard({ regla, puedeGestionar, puedeEliminar, onAlternar, onEliminar }: PartidoFijoCardProps) {
  const horario = Object.values(regla.horariosPorDia || {})[0];
  const grupo =
    regla.modoFormacion === "EQUIPOS_POR_GRUPO"
      ? `${regla.grupoEquipoIds?.length ?? 0} grupos, un equipo por grupo`
      : regla.grupoDestinoNombre;

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start gap-4">
        <div className="w-[4.75rem] shrink-0 border-r border-border pr-3">
          <p className="marcador text-xl leading-[1.625rem]">{formatTimeOnly(horario?.horaEvento)}</p>
          {horario?.duracionMinutos != null && (
            <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{horario.duracionMinutos} min</p>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-semibold leading-[1.375rem]">{regla.titulo}</h3>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <Repeat size={16} className="shrink-0" aria-hidden /> {humanizeRRule(regla.rruleExpression)}
            </li>
            <li className="flex items-center gap-1.5">
              <DeporteIcon nombre={regla.deporteNombre} /> {regla.deporteNombre}
              {regla.cupoMaximo > 0 && `, ${regla.cupoMaximo} plazas`}
            </li>
            {regla.lugar && (
              <li className="flex items-center gap-1.5">
                <MapPin size={16} className="shrink-0" aria-hidden /> {regla.lugar}
              </li>
            )}
            {grupo && (
              <li className="flex items-center gap-1.5">
                <UsersRound size={16} className="shrink-0" aria-hidden /> {grupo}
              </li>
            )}
          </ul>
        </div>
        {(puedeGestionar || puedeEliminar) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="-mr-2 -mt-2" aria-label={`Organizar ${regla.titulo}`}>
                <MoreVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {puedeGestionar && (
                <DropdownMenuItem asChild>
                  <Link to={`/convocatorias/recurrentes/${regla.id}/edit`}>
                    <Pencil aria-hidden /> Editar
                  </Link>
                </DropdownMenuItem>
              )}
              {puedeEliminar && (
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onEliminar}>
                  <Trash2 aria-hidden /> Eliminar
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between gap-3">
        <RecurrenteEstadoBadge activo={regla.activo} />
        {puedeGestionar && (
          <Button variant="outline" size="sm" onClick={onAlternar}>
            {regla.activo ? <Pause aria-hidden /> : <Play aria-hidden />}
            {regla.activo ? "Pausar" : "Activar"}
          </Button>
        )}
      </div>
    </article>
  );
}
