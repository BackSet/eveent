import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, HandCoins } from "lucide-react";
import api from "@/services/api";
import type { Cobro } from "@/types";
import { fechaLocal, formatDinero } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

/** Lo que me falta pagar en mis grupos. No muestra nada si estoy al día. */
export function PagosPendientes({ version }: { version?: string }) {
  const [cobros, setCobros] = useState<Cobro[]>([]);

  // `version` cambia al responder: apuntarse a un partido puede traer una cuota.
  useEffect(() => {
    let cancelado = false;
    api.get<Cobro[]>("/api/cuentas/pendientes").then(({ data }) => !cancelado && setCobros(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [version]);

  if (cobros.length === 0) return null;

  return (
    <section aria-labelledby="pagos-pendientes" className="space-y-3">
      <h2 id="pagos-pendientes" className="titulo-seccion">
        Te falta pagar
      </h2>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {cobros.map((c) => (
          <li key={c.id}>
            <Link
              to={c.convocatoriaId ? `/convocatorias/${c.convocatoriaId}` : `/mis-grupos/${c.grupoId}/cuentas/${c.id}`}
              className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]"
            >
              <HandCoins size={20} aria-hidden className="shrink-0 text-warning" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{c.nombre}</span>
                <span className="block text-sm text-muted-foreground">
                  {[c.fecha && formatDia(fechaLocal(c.fecha)), c.grupoNombre].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="marcador shrink-0">{formatDinero(c.yo!.debe)}</span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
