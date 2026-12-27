import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cake, ChevronRight } from "lucide-react";
import api from "@/services/api";
import type { Cobro, Convocatoria, CuentaPartido, Cumpleanos } from "@/types";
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

/** Cuánto paga cada quien por la cancha, si el grupo lleva cuentas, y por el pastel de quien cumple años esos días. */
export function CuentaDelPartido({ conv, version }: CuentaDelPartidoProps) {
  const [cuenta, setCuenta] = useState<CuentaPartido | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [cumples, setCumples] = useState<Cumpleanos[]>([]);
  const [festejar, setFestejar] = useState<Cumpleanos | null>(null);

  useEffect(() => {
    let cancelado = false;
    api.get<CuentaPartido>(`/api/convocatorias/${conv.id}/cuenta`).then(({ data }) => !cancelado && setCuenta(data)).catch(() => {});
    api.get<Cumpleanos[]>(`/api/convocatorias/${conv.id}/cumpleanos`).then(({ data }) => !cancelado && setCumples(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [conv.id, version]);

  const cobro = cuenta?.cobro;
  if (!cuenta) return null;
  const festejos = cuenta.festejos ?? [];
  const sinFestejo = cumples.filter((c) => c.festejos.length === 0);
  const conCancha = !!cobro || cuenta.grupos.length > 0;
  if (!conCancha && festejos.length === 0 && sinFestejo.length === 0) return null;

  // Solo suma lo que le toca a quien mira: así sabe cuánto llevar.
  const partes = [cobro, ...festejos].flatMap((c) => (c?.yo && c.yo.debe > 0 ? c.yo.debe : []));
  const total = partes.reduce(sumar, 0);

  const guardarFestejo = (nuevo: Cobro) => {
    setCuenta({ ...cuenta, festejos: [...festejos, nuevo] });
    setCumples(cumples.filter((c) => c !== festejar));
  };

  return (
    <section aria-labelledby="pagos" className="space-y-3">
      <h2 id="pagos" className="titulo-seccion">
        {conCancha || festejos.length > 0 ? "Pagos" : "Cumpleaños"}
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
      ) : (
        cuenta.grupos.length > 0 && (
          <Button variant="outline" onClick={() => setAbierto(true)}>
            Poner costo de la cancha
          </Button>
        )
      )}

      {(festejos.length > 0 || sinFestejo.length > 0) && (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {festejos.map((f) => (
            <li key={f.id}>
              <Link to={`/mis-grupos/${f.grupoId}/cuentas/${f.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-accent focus-visible:outline-offset-[-2px]">
                <Cake size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">Pastel para {f.homenajeadoNombre}</span>
                  <span className="block text-sm text-muted-foreground">
                    {f.cuota > 0 ? `${formatDinero(f.cuota)} más por persona` : `Cuesta ${formatDinero(f.costo)}`} · Es sorpresa
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
          {sinFestejo.map((c) => (
            <li key={c.usuarioId} className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
              <Cake size={20} aria-hidden className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{c.nombre}</span>
                <span className="block text-sm text-muted-foreground">Cumple años: {formatDia(fechaLocal(c.fecha))}</span>
              </span>
              {c.grupos.length > 0 && (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setFestejar(c)}>
                  Añadir pastel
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

      {festejar && (
        <CobroDialog
          open
          onOpenChange={(abre) => !abre && setFestejar(null)}
          tipo="CUMPLEANOS"
          grupos={festejar.grupos}
          cumple={festejar}
          onGuardado={guardarFestejo}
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
