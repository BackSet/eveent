import type { Cobro } from "@/types";
import { formatDinero, personas, restar } from "@/lib/dinero";

/** Cuánto se ha juntado de lo que hace falta. */
export function Recaudacion({ cobro }: { cobro: Cobro }) {
  const meta = cobro.tipo === "FONDO" ? cobro.recaudado + cobro.porCobrar : restar(cobro.costo, cobro.aporteCaja);
  const avance = meta > 0 ? Math.min(100, (cobro.recaudado / meta) * 100) : 100;
  return (
    <div className="space-y-1.5">
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-success" style={{ width: `${avance}%` }} />
      </div>
      <p className="text-sm">
        <span className="font-semibold">Juntaron {formatDinero(cobro.recaudado)}</span>
        {meta > 0 && <span className="text-muted-foreground"> de {formatDinero(meta)}</span>}
        {cobro.pagan > 0 && (
          <span className="text-muted-foreground">
            . {cobro.alDia === cobro.pagan ? "Pagó todo el mundo" : `${cobro.alDia} de ${cobro.pagan} ya pagaron`}
          </span>
        )}
      </p>
    </div>
  );
}

/** De dónde sale la cuota: qué parte de la cancha paga el grupo y si todavía puede cambiar. */
export function OrigenCuota({ cobro, sinParte }: { cobro: Cobro; /** La parte del grupo ya se ve al lado. */ sinParte?: boolean }) {
  const texto = [
    !sinParte && cobro.costoTotal && `A ${cobro.grupoNombre} le tocan ${formatDinero(cobro.costo)} de los ${formatDinero(cobro.costoTotal)} de la cancha.`,
    cobro.seReparte && !cobro.cancelado && (cobro.previstas ?? 0) > 0 && `Calculado para ${personas(cobro.previstas!)}; se ajusta a quienes jueguen.`,
  ]
    .filter(Boolean)
    .join(" ");
  return texto ? <p className="text-sm text-muted-foreground">{texto}</p> : null;
}

/** Lo que le toca a quien mira. */
export function MiParte({ cobro }: { cobro: Cobro }) {
  const yo = cobro.yo;
  if (!yo) return null;
  if (yo.debe > 0) {
    return (
      <p className="font-semibold text-warning">
        Te {yo.pagado > 0 ? "faltan" : "toca pagar"} {formatDinero(yo.debe)}
      </p>
    );
  }
  if (yo.pagado > 0) return <p className="font-semibold text-success">Ya pagaste {formatDinero(yo.pagado)}</p>;
  if (yo.exento) return <p className="text-muted-foreground">No tienes que pagar</p>;
  return null;
}
