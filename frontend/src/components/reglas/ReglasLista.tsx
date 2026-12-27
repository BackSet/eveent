import { Ban, Check, Clock, Info, type LucideIcon } from "lucide-react";
import type { Regla, TipoRegla } from "@/types";
import { Badge } from "@/components/ui/badge";
import { horaLlegada, textoRegla } from "@/lib/reglas";
import { cn } from "@/lib/utils";

const ICONOS: Record<TipoRegla, { icon: LucideIcon; color: string }> = {
  LLEGADA: { icon: Clock, color: "text-primary-text" },
  TRAER: { icon: Check, color: "text-success" },
  NO_TRAER: { icon: Ban, color: "text-destructive" },
  OTRA: { icon: Info, color: "text-muted-foreground" },
};

interface ReglasListaProps {
  reglas: Regla[];
  /** Para decir a qué hora hay que llegar. */
  fechaHora?: string | null;
  /** Indica de qué grupo o partido fijo viene cada regla heredada. */
  conOrigen?: boolean;
  className?: string;
}

/** Las reglas de un partido o de un grupo, para leer. */
export function ReglasLista({ reglas, fechaHora, conOrigen, className }: ReglasListaProps) {
  return (
    <ul className={cn("divide-y divide-border", className)}>
      {reglas.map((r) => {
        const { icon: Icon, color } = ICONOS[r.tipo];
        const hora = r.tipo === "LLEGADA" ? horaLlegada(fechaHora, r.minutosAntes) : null;
        const origen = !conOrigen || r.origen === "PARTIDO" ? null : r.origen === "FIJO" ? "De todos los partidos fijos" : `Del grupo ${r.grupoNombre}`;
        return (
          <li key={r.id} className="flex items-start gap-3 py-3">
            <Icon size={20} className={cn("mt-px shrink-0", color)} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{hora ? `Llega a las ${hora}` : textoRegla(r)}</p>
              {(hora || r.motivo || origen) && (
                <p className="break-words text-sm text-muted-foreground">
                  {[hora && `${r.minutosAntes} min antes`, r.motivo, origen].filter(Boolean).join(". ")}
                </p>
              )}
            </div>
            {r.obligatoria && <Badge variant="warning">Obligatorio</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
