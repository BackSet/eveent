import type { Cobro } from "@/types";
import { formatDinero, restar } from "@/lib/dinero";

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
