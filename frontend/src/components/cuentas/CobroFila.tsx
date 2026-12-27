import { Link } from "react-router-dom";
import { CalendarDays, ChevronRight, HandCoins, PartyPopper, type LucideIcon } from "lucide-react";
import type { Cobro, TipoCobro } from "@/types";
import { MiParte, Recaudacion } from "@/components/cuentas/Recaudacion";
import { Badge } from "@/components/ui/badge";
import { fechaLocal, formatDinero } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

export const ICONO_COBRO: Record<TipoCobro, LucideIcon> = { PARTIDO: CalendarDays, EVENTO: PartyPopper, FONDO: HandCoins };

export function detalleCobro(c: Cobro): string {
  return [
    c.fecha && formatDia(fechaLocal(c.fecha)),
    c.tipo !== "FONDO" && `Cuesta ${formatDinero(c.costo)}`,
    c.cuota > 0 && `${formatDinero(c.cuota)} por persona`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function CobroFila({ cobro }: { cobro: Cobro }) {
  const Icono = ICONO_COBRO[cobro.tipo];
  return (
    <li>
      <Link
        to={`/mis-grupos/${cobro.grupoId}/cuentas/${cobro.id}`}
        className="flex min-h-16 items-start gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
      >
        <Icono size={20} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 break-words font-semibold">
              {cobro.nombre}
              {cobro.cancelado ? <Badge variant="destructive">Cancelado</Badge> : cobro.cerradoEn && <Badge variant="secondary">Cerrada, faltan pagos</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">{detalleCobro(cobro)}</p>
          </div>
          <Recaudacion cobro={cobro} />
          <div className="text-sm">
            <MiParte cobro={cobro} />
          </div>
        </div>
        <ChevronRight size={18} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
