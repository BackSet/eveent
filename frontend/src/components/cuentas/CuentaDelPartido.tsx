import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cake, ChevronRight, PartyPopper } from "lucide-react";
import api from "@/services/api";
import type { Cobro, Convocatoria, CuentaPartido, FechaEspecial } from "@/types";
import { CelebracionDialog } from "@/components/celebraciones/CelebracionDialog";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { MiParte, Recaudacion } from "@/components/cuentas/Recaudacion";
import { Button } from "@/components/ui/button";
import { fechaLocal, formatDinero, sumar } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";

interface CuentaDelPartidoProps {
  conv: Convocatoria;
  /** Cambia cuando cambia quién va. */
  version: string;
}

/** Cuánto paga cada quien por la cancha, si el grupo lleva cuentas, y por lo que se celebra ese día. */
export function CuentaDelPartido({ conv, version }: CuentaDelPartidoProps) {
  const [cuenta, setCuenta] = useState<CuentaPartido | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [cumples, setCumples] = useState<FechaEspecial[]>([]);
  const [celebrar, setCelebrar] = useState<FechaEspecial | null>(null);

  useEffect(() => {
    let cancelado = false;
    api.get<CuentaPartido>(`/api/convocatorias/${conv.id}/cuenta`).then(({ data }) => !cancelado && setCuenta(data)).catch(() => {});
    api.get<FechaEspecial[]>(`/api/convocatorias/${conv.id}/fechas-especiales`).then(({ data }) => !cancelado && setCumples(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [conv.id, version]);

  const cobro = cuenta?.cobro;
  if (!cuenta) return null;
  const celebraciones = cuenta.celebraciones ?? [];
  const conCancha = !!cobro || !!cuenta.cuota || cuenta.grupos.length > 0;
  if (!conCancha && celebraciones.length === 0 && cumples.length === 0) return null;

  // Solo suma lo que le toca a quien mira: así sabe cuánto llevar.
  const partes = [cobro, ...celebraciones].flatMap((c) => (c?.yo && c.yo.debe > 0 ? c.yo.debe : []));
  const total = partes.reduce(sumar, 0);

  const guardarCelebracion = (nuevo: Cobro) => {
    if (nuevo.convocatoriaId === conv.id) setCuenta({ ...cuenta, celebraciones: [...celebraciones, nuevo] });
    setCumples(cumples.filter((c) => c !== celebrar));
  };

  return (
    <section aria-labelledby="pagos" className="space-y-3">
      <h2 id="pagos" className="titulo-seccion">
        {conCancha || celebraciones.length > 0 ? "Pagos" : "Fechas especiales"}
      </h2>
      {cobro ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p>
              <span className="marcador text-xl">{formatDinero(cobro.cuota)}</span> por persona
            </p>
            <MiParte cobro={cobro} />
          </div>
          {cobro.puedeGestionar && (
            <>
              <Recaudacion cobro={cobro} />
              <Button asChild variant="outline">
                <Link to={`/mis-grupos/${cobro.grupoId}/cuentas/${cobro.id}`}>
                  Anotar pagos <ChevronRight aria-hidden />
                </Link>
              </Button>
            </>
          )}
        </div>
      ) : cuenta.cuota ? (
        <p>
          <span className="marcador text-xl">{formatDinero(cuenta.cuota)}</span> por persona
        </p>
      ) : (
        cuenta.grupos.length > 0 && (
          <Button variant="outline" onClick={() => setAbierto(true)}>
            Poner costo de la cancha
          </Button>
        )
      )}

      {(celebraciones.length > 0 || cumples.length > 0) && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {celebraciones.map((f) => (
            <li key={f.id}>
              <Link to={`/mis-grupos/${f.grupoId}/cuentas/${f.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]">
                <PartyPopper size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{f.nombre}</span>
                  <span className="block text-sm text-muted-foreground">
                    {[
                      f.concepto,
                      f.cuota > 0 ? `${formatDinero(f.cuota)} más por persona` : f.costo > 0 && `Cuesta ${formatDinero(f.costo)}`,
                      f.sorpresa && "Sorpresa",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Se celebra en este partido"}
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
          {cumples.map((c) => (
            <li key={c.homenajeadoId} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
              <Cake size={20} aria-hidden className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{c.nombre}</span>
                <span className="block text-sm text-muted-foreground">{formatDia(fechaLocal(c.fecha))}</span>
              </span>
              {c.grupos.length > 0 && (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setCelebrar(c)}>
                  Celebrar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {partes.length > 1 && (
        <p className="font-semibold">
          En total te toca pagar {formatDinero(total)}
        </p>
      )}

      {celebrar && (
        <CelebracionDialog
          open
          onOpenChange={(abre) => !abre && setCelebrar(null)}
          grupos={celebrar.grupos}
          fecha={celebrar}
          convocatoriaId={conv.id}
          onGuardado={guardarCelebracion}
        />
      )}
      <CobroDialog
        open={abierto}
        onOpenChange={setAbierto}
        tipo="PARTIDO"
        grupos={cuenta.grupos}
        partido={{ id: conv.id, personas: cuenta.previstas ?? 0 }}
        onGuardado={(guardado) => setCuenta({ ...cuenta, cobro: guardado, grupos: [] })}
      />
    </section>
  );
}
