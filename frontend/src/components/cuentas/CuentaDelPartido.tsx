import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import api from "@/services/api";
import type { Convocatoria, CuentaPartido } from "@/types";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { MiParte, Recaudacion } from "@/components/cuentas/Recaudacion";
import { Button } from "@/components/ui/button";
import { formatDinero } from "@/lib/dinero";

interface CuentaDelPartidoProps {
  conv: Convocatoria;
  confirmados: number;
  /** Cambia cuando cambia quién va. */
  version: string;
}

/** Cuánto paga cada quien por la cancha. Solo aparece si el grupo lleva cuentas. */
export function CuentaDelPartido({ conv, confirmados, version }: CuentaDelPartidoProps) {
  const [cuenta, setCuenta] = useState<CuentaPartido | null>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    let cancelado = false;
    api.get<CuentaPartido>(`/api/convocatorias/${conv.id}/cuenta`).then(({ data }) => !cancelado && setCuenta(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [conv.id, version]);

  const cobro = cuenta?.cobro;
  if (!cuenta || (!cobro && cuenta.grupos.length === 0)) return null;

  // En los partidos por grupos el cupo es de cada equipo: vale más contar quién va.
  const personas = conv.modoFormacion === "EQUIPOS_POR_GRUPO" ? confirmados : conv.cupoMaximo || confirmados;

  return (
    <section aria-labelledby="pagos" className="space-y-3">
      <h2 id="pagos" className="titulo-seccion">
        Pagos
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
        <Button variant="outline" onClick={() => setAbierto(true)}>
          Poner costo de la cancha
        </Button>
      )}
      <CobroDialog
        open={abierto}
        onOpenChange={setAbierto}
        tipo="PARTIDO"
        grupos={cuenta.grupos}
        partido={{ id: conv.id, personas }}
        onGuardado={(guardado) => setCuenta({ cobro: guardado, grupos: [] })}
      />
    </section>
  );
}
