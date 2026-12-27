import { useState } from "react";
import { Check, CheckCheck, HandCoins, Pencil, Undo2, UserRoundCheck, UserRoundX } from "lucide-react";
import type { Cobro, PagoPersona, PersonaCobro } from "@/types";
import { MontoDialog } from "@/components/cuentas/MontoDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { formatDinero } from "@/lib/dinero";

interface PersonasCobroProps {
  cobro: Cobro;
  ocupado: boolean;
  /** Guarda los pagos; falla si no se pudo. */
  onPagos: (pagos: PagoPersona[]) => Promise<void>;
}

const quien = (p: PersonaCobro) => ({ aporteId: p.aporteId, usuarioId: p.usuarioId, asistenciaId: p.asistenciaId });
const clave = (p: PersonaCobro) => `${p.usuarioId ?? ""}-${p.asistenciaId ?? ""}-${p.aporteId ?? ""}`;

/** Quién ha pagado y quién falta. Un toque anota la cuota entera. */
export function PersonasCobro({ cobro, ocupado, onPagos }: PersonasCobroProps) {
  const [otraCantidad, setOtraCantidad] = useState<PersonaCobro | null>(null);
  const gente = cobro.personas ?? [];
  // Sin cuota fija, falta quien todavía no ha puesto nada.
  const falta = (p: PersonaCobro) => p.debe > 0 || (cobro.cuota === 0 && p.participa && !p.exento && p.pagado === 0);
  const faltan = gente.filter(falta);
  const secciones = [
    { titulo: cobro.cuota === 0 ? "Sin poner" : "Faltan por pagar", gente: faltan },
    { titulo: "Al día", gente: gente.filter((p) => !falta(p)) },
  ].filter((s) => s.gente.length > 0);
  // Los fallos ya salen como aviso en la página.
  const anotar = (pagos: PagoPersona[]) => void onPagos(pagos).catch(() => {});

  if (gente.length === 0) {
    return <p className="text-muted-foreground">Todavía no va nadie. Aquí saldrá cada persona cuando confirme.</p>;
  }

  return (
    <div className="space-y-6">
      {secciones.map((s) => (
        <section key={s.titulo} aria-label={s.titulo}>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="flex items-baseline gap-2 font-semibold">
              {s.titulo} <span className="marcador text-sm text-muted-foreground">{s.gente.length}</span>
            </h2>
            {s.gente === faltan && cobro.cuota > 0 && faltan.length > 1 && (
              <Button variant="outline" size="sm" disabled={ocupado} onClick={() => anotar(faltan.map((p) => ({ ...quien(p), pagado: cobro.cuota })))}>
                <CheckCheck aria-hidden /> Pagaron todos
              </Button>
            )}
          </div>
          <ul className="mt-1 divide-y divide-border rounded-lg border border-border bg-card">
            {s.gente.map((p) => (
              <li key={clave(p)} className="flex min-h-14 items-center gap-2 py-2 pl-4 pr-1">
                <PlayerIdentity
                  nombre={p.usuarioId ? p.nombre : undefined}
                  username={p.username}
                  nombreExterno={p.usuarioId ? undefined : p.nombre}
                  detalle={!p.participa ? "Pagó, pero ya no va" : p.debe > 0 && p.pagado > 0 ? `Puso ${formatDinero(p.pagado)}, faltan ${formatDinero(p.debe)}` : undefined}
                  variant="list"
                  className="min-w-0 flex-1"
                />
                {falta(p) ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={ocupado}
                    aria-label={cobro.cuota > 0 ? `${p.nombre} pagó ${formatDinero(cobro.cuota)}` : `Anotar lo que puso ${p.nombre}`}
                    onClick={() => (cobro.cuota > 0 ? anotar([{ ...quien(p), pagado: cobro.cuota }]) : setOtraCantidad(p))}
                  >
                    <Check aria-hidden /> {cobro.cuota > 0 ? "Pagó" : "Anotar"}
                  </Button>
                ) : p.pagado > 0 ? (
                  <span className="marcador text-success">{formatDinero(p.pagado)}</span>
                ) : (
                  p.exento && <Badge variant="secondary">No paga</Badge>
                )}
                <MenuAcciones
                  label={`Opciones de ${p.nombre}`}
                  acciones={[
                    { label: p.pagado > 0 ? "Cambiar la cantidad" : "Otra cantidad", icon: p.pagado > 0 ? Pencil : HandCoins, onSelect: () => setOtraCantidad(p) },
                    p.pagado > 0 && { label: "Anular el pago", icon: Undo2, onSelect: () => anotar([{ ...quien(p), pagado: 0 }]) },
                    p.participa &&
                      (p.exento
                        ? { label: "Sí tiene que pagar", icon: UserRoundCheck, onSelect: () => anotar([{ ...quien(p), exento: false }]) }
                        : p.pagado === 0 && { label: "No tiene que pagar", icon: UserRoundX, onSelect: () => anotar([{ ...quien(p), exento: true }]) }),
                  ]}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <MontoDialog
        open={!!otraCantidad}
        onOpenChange={(abierto) => !abierto && setOtraCantidad(null)}
        title={`Pago de ${otraCantidad?.nombre ?? ""}`}
        description={cobro.cuota > 0 ? `La cuota es ${formatDinero(cobro.cuota)}. Escribe lo que ha puesto en total.` : undefined}
        label="Ha puesto"
        submitLabel="Guardar"
        inicial={otraCantidad?.pagado || cobro.cuota}
        permiteCero
        onGuardar={(pagado) => onPagos([{ ...quien(otraCantidad!), pagado }])}
      />
    </div>
  );
}
