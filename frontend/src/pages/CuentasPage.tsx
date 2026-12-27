import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CircleOff, HandCoins, Minus, PartyPopper, Plus, Trash2 } from "lucide-react";
import api from "@/services/api";
import type { Cuentas, MovimientoCaja, TipoCobro, TipoMovimientoCaja } from "@/types";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { CobroFila } from "@/components/cuentas/CobroFila";
import { MontoDialog } from "@/components/cuentas/MontoDialog";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { SimplePageSkeleton } from "@/components/ui/page-skeletons";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { fechaLocal, formatDinero, restar } from "@/lib/dinero";
import { formatDia } from "@/lib/formatDate";
import { cn } from "@/lib/utils";

const POR_PAGINA = 15;

function detalleMovimiento(m: MovimientoCaja): string {
  const dia = formatDia(fechaLocal(m.fecha));
  if (!m.cobroId) return m.autorNombre ? `${dia} · Lo anotó ${m.autorNombre}` : dia;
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
  const [nuevo, setNuevo] = useState<Exclude<TipoCobro, "PARTIDO"> | null>(null);
  const [movimiento, setMovimiento] = useState<TipoMovimientoCaja | null>(null);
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

  async function activar(activas: boolean) {
    if (
      !activas &&
      !(await confirm({
        title: "Dejar de llevar cuentas",
        description: "Nadie verá la caja ni los pagos. Si vuelves a activarlas, estará todo como ahora.",
        confirmLabel: "Dejar de llevarlas",
        variant: "warning",
      }))
    ) {
      return;
    }
    try {
      const { data } = await api.put<Cuentas>(`/api/grupos/${grupoId}/cuentas`, { activas });
      if (activas) setCuentas(data);
      else navigate(`/mis-grupos?grupo=${grupoId}`);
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
  if (!cuentas.activas) {
    return (
      <div className="page-shell">
        <EmptyState
          title={`${cuentas.grupoNombre} no lleva cuentas`}
          description={cuentas.puedeGestionar ? "Actívalas para repartir costos y tener una caja del grupo." : "Quien organiza el grupo puede activarlas."}
          action={cuentas.puedeGestionar && <Button onClick={() => activar(true)}>Llevar cuentas</Button>}
        />
      </div>
    );
  }

  const { saldo = 0, reservado = 0, porCobrar = 0, cobros = [], movimientos = [], puedeGestionar } = cuentas;
  const enCurso = cobros.filter((c) => !c.cerradoEn || c.porCobrar > 0);
  const disponible = Math.max(0, restar(saldo, reservado));

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Cuentas"
        description={cuentas.grupoNombre}
        actions={
          puedeGestionar && (
            <>
              <Button onClick={() => setNuevo("EVENTO")}>
                <PartyPopper aria-hidden /> Crear evento
              </Button>
              <Button variant="outline" onClick={() => setNuevo("FONDO")}>
                <HandCoins aria-hidden /> Recaudar
              </Button>
            </>
          )
        }
      />

      <section aria-labelledby="caja" className="rounded-lg border border-border bg-card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="caja" className="font-semibold">
              En la caja
            </h2>
            <p className={cn("marcador mt-1 text-[2.5rem] leading-none", saldo < 0 && "text-destructive")}>{formatDinero(saldo)}</p>
          </div>
          {puedeGestionar && (
            <MenuAcciones
              label="Opciones de las cuentas"
              acciones={[{ label: "Dejar de llevar cuentas", icon: CircleOff, onSelect: () => activar(false), peligro: true }]}
            />
          )}
        </div>
        <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
          {saldo < 0 && <li className="text-destructive">Alguien puso dinero de más: el grupo se lo debe.</li>}
          {reservado > 0 && (
            <li>
              {formatDinero(reservado)} apartados para eventos. Quedan libres {formatDinero(disponible)}.
            </li>
          )}
          {puedeGestionar && porCobrar > 0 && <li>Faltan por pagar {formatDinero(porCobrar)}.</li>}
        </ul>
        {puedeGestionar && (
          <div className="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:px-3">
            <Button variant="outline" onClick={() => setMovimiento("INGRESO")}>
              <Plus aria-hidden /> Entró dinero
            </Button>
            <Button variant="outline" onClick={() => setMovimiento("GASTO")}>
              <Minus aria-hidden /> Hubo un gasto
            </Button>
          </div>
        )}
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

      <section aria-labelledby="movimientos" className="space-y-3">
        <h2 id="movimientos" className="titulo-seccion">
          Movimientos de la caja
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
          <p className="text-muted-foreground">Aquí saldrá lo que sobre de cada partido, lo que recauden y los gastos.</p>
        )}
        {movimientos.length > visibles && (
          <Button variant="outline" onClick={() => setVisibles(visibles + POR_PAGINA)}>
            Ver más
          </Button>
        )}
      </section>

      {nuevo && (
        <CobroDialog
          open
          onOpenChange={(abierto) => !abierto && setNuevo(null)}
          tipo={nuevo}
          grupos={[{ id: cuentas.grupoId, nombre: cuentas.grupoNombre }]}
          disponible={disponible}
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
