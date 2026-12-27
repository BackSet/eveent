import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CircleOff, HandCoins, Minus, Plus, Trash2 } from "lucide-react";
import api from "@/services/api";
import type { Cuentas, MovimientoCaja, TipoCobro, TipoMovimientoCaja } from "@/types";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { CobroFila } from "@/components/cuentas/CobroFila";
import { MontoDialog } from "@/components/cuentas/MontoDialog";
import { RecaudoDialog } from "@/components/cuentas/RecaudoDialog";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { SimplePageSkeleton } from "@/components/ui/page-skeletons";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { fechaLocal, formatDinero, restar, tieneCaja } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";
import { cn } from "@/lib/utils";

const POR_PAGINA = 15;

function detalleMovimiento(m: MovimientoCaja): string {
  const dia = formatDia(fechaLocal(m.fecha));
  if (!m.cobroId) return m.autorNombre ? `${dia} · ${m.autorNombre}` : dia;
  if (m.cobroTipo === "FONDO") return `${dia} · Recaudación`;
  return `${dia} · Juntaron ${formatDinero(m.recaudado ?? 0)} y costó ${formatDinero(m.costo ?? 0)}`;
}

/** La caja del grupo: cuánto hay, qué se está cobrando y de dónde salió cada dólar. */
export default function CuentasPage() {
  const { grupoId } = useParams<{ grupoId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [cuentas, setCuentas] = useState<Cuentas | null>(null);
  const [error, setError] = useState("");
  const [nuevo, setNuevo] = useState<Exclude<TipoCobro, "PARTIDO" | "CELEBRACION"> | null>(null);
  const [movimiento, setMovimiento] = useState<TipoMovimientoCaja | null>(null);
  const [configurando, setConfigurando] = useState(false);
  const [visibles, setVisibles] = useState(POR_PAGINA);

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get<Cuentas>(`/api/grupos/${grupoId}/cuentas`);
      setCuentas(data);
      setError("");
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, [grupoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function desactivar() {
    const ok = await confirm({
      title: "Dejar de llevar cuentas",
      description: "Nadie verá la caja ni los pagos. Si vuelves a activarlas, estará todo como ahora.",
      confirmLabel: "Dejar de llevarlas",
      variant: "warning",
    });
    if (!ok) return;
    try {
      await api.put<Cuentas>(`/api/grupos/${grupoId}/cuentas`, { activas: false });
      navigate(`/mis-grupos?grupo=${grupoId}`);
    } catch (err) {
      toast.error("No se pudo guardar", getApiErrorMessage(err));
    }
  }

  async function eliminar(m: MovimientoCaja) {
    const ok = await confirm({
      title: `Eliminar «${m.concepto}»`,
      description: `La caja cambia en ${formatDinero(-m.monto)}.`,
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const { data } = await api.delete<Cuentas>(`/api/cuentas/movimientos/${m.id}`);
      setCuentas(data);
      toast.success("Movimiento eliminado");
    } catch (err) {
      toast.error("No se pudo eliminar", getApiErrorMessage(err));
    }
  }

  if (error && !cuentas) {
    return (
      <div className="page-shell">
        <EmptyState
          title="No podemos mostrar estas cuentas"
          description={error}
          action={
            <Button asChild variant="outline">
              <Link to="/mis-grupos">Ver grupos</Link>
            </Button>
          }
        />
      </div>
    );
  }
  if (!cuentas) {
    return (
      <div className="page-shell">
        <SimplePageSkeleton />
      </div>
    );
  }
  const recaudo = (
    <RecaudoDialog
      open={configurando}
      onOpenChange={setConfigurando}
      grupo={{ id: cuentas.grupoId, nombre: cuentas.grupoNombre }}
      actual={cuentas.activas ? cuentas : undefined}
      onGuardado={(data) => {
        setCuentas(data);
        toast.success("Cambios guardados", "Vale para los partidos por jugar.");
      }}
    />
  );
  if (!cuentas.activas) {
    return (
      <div className="page-shell">
        {recaudo}
        <EmptyState
          title={`${cuentas.grupoNombre} no lleva cuentas`}
          description={cuentas.puedeGestionar ? "Actívalas para repartir el costo de los partidos, con caja chica o sin ella." : "Quien organiza el grupo puede activarlas."}
          action={cuentas.puedeGestionar && <Button onClick={() => setConfigurando(true)}>Llevar cuentas</Button>}
        />
      </div>
    );
  }

  const { saldo = 0, reservado = 0, porCobrar = 0, cobros = [], movimientos = [], puedeGestionar } = cuentas;
  const enCurso = cobros.filter((c) => (c.tipo !== "CELEBRACION" || c.costo > 0) && (!c.cerradoEn || c.porCobrar > 0));
  const conCaja = tieneCaja(cuentas);
  // Con caja, lo cerrado ya sale en los movimientos.
  const cerrados = cobros.filter((c) => !c.cajaChica && c.cerradoEn && c.porCobrar === 0);
  const disponible = Math.max(0, restar(saldo, reservado));

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Cuentas"
        description={cuentas.grupoNombre}
        actions={
          puedeGestionar && (
            <>
              <Button onClick={() => setNuevo("EVENTO")}>Crear evento</Button>
              {cuentas.cajaChica && (
                <Button variant="outline" onClick={() => setNuevo("FONDO")}>
                  Recaudar
                </Button>
              )}
            </>
          )
        }
      />

      <section aria-labelledby="caja">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="caja" className="font-semibold">
              {conCaja ? "En la caja" : "Sin caja chica"}
            </h2>
            {conCaja ? (
              <p className={cn("marcador mt-1 text-[2.5rem] leading-none", saldo < 0 && "text-destructive")}>{formatDinero(saldo)}</p>
            ) : (
              <p className="text-muted-foreground">Lo que cuesta cada partido se divide entre quienes juegan.</p>
            )}
          </div>
          {puedeGestionar && (
            <MenuAcciones
              label="Opciones de las cuentas"
              acciones={[
                conCaja && { label: "Entró dinero", icon: Plus, onSelect: () => setMovimiento("INGRESO") },
                conCaja && { label: "Hubo un gasto", icon: Minus, onSelect: () => setMovimiento("GASTO") },
                { label: "Cómo recaudan", icon: HandCoins, onSelect: () => setConfigurando(true) },
                { label: "Dejar de llevar cuentas", icon: CircleOff, onSelect: () => void desactivar(), peligro: true },
              ]}
            />
          )}
        </div>
        <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
          {!cuentas.cajaChica && conCaja && <li>Los partidos nuevos ya no suman a la caja.</li>}
          {cuentas.cajaChica && !!cuentas.cuotaPartido && <li>{formatDinero(cuentas.cuotaPartido)} por persona en cada partido</li>}
          {saldo < 0 && <li className="text-destructive">Alguien puso dinero de más: el grupo se lo debe.</li>}
          {reservado > 0 && (
            <li>
              {formatDinero(reservado)} apartados para eventos
            </li>
          )}
          {puedeGestionar && porCobrar > 0 && <li>{formatDinero(porCobrar)} por cobrar</li>}
        </ul>
      </section>

      <section aria-labelledby="en-curso" className="space-y-3">
        <h2 id="en-curso" className="titulo-seccion">
          Se está cobrando
        </h2>
        {enCurso.length > 0 ? (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {enCurso.map((c) => (
              <CobroFila key={c.id} cobro={c} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            {puedeGestionar ? "Nada por ahora. Para cobrar una cancha, abre el partido y pon su costo." : "Nada por ahora."}
          </p>
        )}
      </section>

      {cerrados.length > 0 && (
        <section aria-labelledby="cerradas" className="space-y-3">
          <h2 id="cerradas" className="titulo-seccion">
            Cuentas cerradas
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {cerrados.slice(0, visibles).map((c) => (
              <CobroFila key={c.id} cobro={c} />
            ))}
          </ul>
          {cerrados.length > visibles && (
            <Button variant="outline" onClick={() => setVisibles(visibles + POR_PAGINA)}>
              Ver más
            </Button>
          )}
        </section>
      )}

      {(conCaja || movimientos.length > 0) && (
        <section aria-labelledby="movimientos" className="space-y-3">
          <h2 id="movimientos" className="titulo-seccion">
            Movimientos
          </h2>
          {movimientos.length > 0 ? (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {movimientos.slice(0, visibles).map((m) => (
                <li key={m.id ? `m${m.id}` : `c${m.cobroId}`} className="flex min-h-16 items-center gap-2 py-2 pl-4 pr-1">
                  <div className="min-w-0 flex-1">
                    {m.cobroId ? (
                      <Link to={`/mis-grupos/${grupoId}/cuentas/${m.cobroId}`} className="break-words font-semibold hover:underline">
                        {m.concepto}
                      </Link>
                    ) : (
                      <p className="break-words font-semibold">{m.concepto}</p>
                    )}
                    <p className="text-sm text-muted-foreground">{detalleMovimiento(m)}</p>
                  </div>
                  <span className={cn("marcador shrink-0 pr-3", m.monto > 0 && "text-success")}>
                    {m.monto > 0 && "+"}
                    {formatDinero(m.monto)}
                  </span>
                  {puedeGestionar &&
                    (m.id ? (
                      <MenuAcciones
                        label={`Opciones de ${m.concepto}`}
                        acciones={[{ label: "Eliminar", icon: Trash2, onSelect: () => eliminar(m), peligro: true }]}
                      />
                    ) : (
                      <span aria-hidden className="size-11 shrink-0" />
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nada por ahora.</p>
          )}
          {movimientos.length > visibles && (
            <Button variant="outline" onClick={() => setVisibles(visibles + POR_PAGINA)}>
              Ver más
            </Button>
          )}
        </section>
      )}

      {recaudo}
      {nuevo && (
        <CobroDialog
          open
          onOpenChange={(abierto) => !abierto && setNuevo(null)}
          tipo={nuevo}
          grupos={[{ id: cuentas.grupoId, nombre: cuentas.grupoNombre, cajaChica: cuentas.cajaChica }]}
          disponible={cuentas.cajaChica ? disponible : 0}
          onGuardado={(c) => navigate(`/mis-grupos/${grupoId}/cuentas/${c.id}`)}
        />
      )}
      <MontoDialog
        open={!!movimiento}
        onOpenChange={(abierto) => !abierto && setMovimiento(null)}
        title={movimiento === "GASTO" ? "Anotar un gasto" : "Anotar una entrada"}
        description={movimiento === "GASTO" ? "Se resta de la caja." : "Una rifa, un aporte suelto o lo que ya tenían guardado."}
        concepto={movimiento === "GASTO" ? { label: "¿En qué se gastó?", placeholder: "Balón nuevo" } : { label: "¿De dónde salió?", placeholder: "Rifa de diciembre" }}
        label="Cuánto"
        submitLabel="Anotar"
        resumen={(monto) =>
          movimiento === "GASTO" &&
          monto > disponible && (
            <p className="callout tone-warning">
              {monto > saldo ? "Es más de lo que hay en la caja: quedará en negativo." : "Parte de ese dinero está apartado para un evento."}
            </p>
          )
        }
        onGuardar={async (monto, concepto) => {
          const { data } = await api.post<Cuentas>(`/api/grupos/${grupoId}/cuentas/movimientos`, { tipo: movimiento, monto, concepto });
          setCuentas(data);
          toast.success(movimiento === "GASTO" ? "Gasto anotado" : "Entrada anotada", `${concepto}: ${formatDinero(monto)}`);
        }}
      />
    </div>
  );
}
