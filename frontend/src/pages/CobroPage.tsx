import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CalendarDays, LockOpen, MessageCircle, Pencil, Trash2 } from "lucide-react";
import api from "@/services/api";
import type { Cobro, Cuentas, PagoPersona } from "@/types";
import { CelebracionDialog } from "@/components/celebraciones/CelebracionDialog";
import { CobroDialog } from "@/components/cuentas/CobroDialog";
import { detalleCobro } from "@/components/cuentas/CobroFila";
import { MontoDialog } from "@/components/cuentas/MontoDialog";
import { PersonasCobro } from "@/components/cuentas/PersonasCobro";
import { MiParte, OrigenCuota, Recaudacion } from "@/components/cuentas/Recaudacion";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import { PageHeader } from "@/components/ui/page-header";
import { SimplePageSkeleton } from "@/components/ui/page-skeletons";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDinero, personas, restar, textoRecordatorio } from "@/lib/dinero";
import { whatsappShareUrl } from "@/lib/invite";

/** Qué pasa con la caja según lo recaudado y el costo. */
function efectoEnCaja(recaudado: number, costo: number, cerrado: boolean): string {
  const queda = restar(recaudado, costo);
  if (queda === 0) return cerrado ? "Alcanzó justo." : "Alcanza justo: la caja se queda igual.";
  if (queda > 0) return `${formatDinero(queda)} ${cerrado ? "quedaron en" : "pasan a"} la caja.`;
  return `${formatDinero(-queda)} ${cerrado ? "salieron" : "salen"} de la caja.`;
}

/** Las celebraciones y los grupos sin caja: lo que sobre o falte no va a ningún sitio. */
function efectoAparte(recaudado: number, costo: number): string {
  const queda = restar(recaudado, costo);
  if (queda === 0) return "Alcanza justo.";
  return queda > 0 ? `Sobran ${formatDinero(queda)}.` : `Faltan ${formatDinero(-queda)}.`;
}

/** Un cobro: cuánto cuesta, quién ha pagado y cuándo se cierra. */
export default function CobroPage() {
  const { grupoId, cobroId } = useParams<{ grupoId: string; cobroId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [cobro, setCobro] = useState<Cobro | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  /** Dinero libre en la caja; null = el diálogo de editar está cerrado. */
  const [editar, setEditar] = useState<number | null>(null);

  const url = `/api/cuentas/cobros/${cobroId}`;
  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get<Cobro>(url);
      setCobro(data);
      setError("");
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, [url]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (!cobro) {
    return (
      <div className="page-shell">
        {error ? (
          <EmptyState
            title="No podemos mostrar esta cuenta"
            description={error}
            action={
              <Button asChild variant="outline">
                <Link to={`/mis-grupos/${grupoId}/cuentas`}>Ver las cuentas del grupo</Link>
              </Button>
            }
          />
        ) : (
          <SimplePageSkeleton />
        )}
      </div>
    );
  }

  const esFondo = cobro.tipo === "FONDO";
  const esCelebracion = cobro.tipo === "CELEBRACION";
  const aparte = esCelebracion || !cobro.cajaChica;
  /** Una celebración puede ser solo un aviso. */
  const conDinero = !esCelebracion || cobro.costo > 0 || cobro.recaudado > 0;
  const efecto = (recaudado: number, costo: number, yaCerrado: boolean) =>
    aparte ? efectoAparte(recaudado, costo) : efectoEnCaja(recaudado, costo, yaCerrado);
  const cerrado = !!cobro.cerradoEn;
  const deben = (cobro.personas ?? []).filter((p) => p.debe > 0).length;

  async function anotarPagos(pagos: PagoPersona[]) {
    setOcupado(true);
    try {
      const { data } = await api.put<Cobro>(`${url}/pagos`, { pagos });
      setCobro(data);
    } catch (err) {
      toast.error("No se guardó el pago", getApiErrorMessage(err));
      throw err;
    } finally {
      setOcupado(false);
    }
  }

  async function abrirEdicion() {
    let libre = 0;
    if (cobro!.tipo === "EVENTO") {
      try {
        const { data } = await api.get<Cuentas>(`/api/grupos/${cobro!.grupoId}/cuentas`);
        libre = restar(data.saldo ?? 0, data.reservado ?? 0);
      } catch (err) {
        toast.error("No pudimos consultar la caja", getApiErrorMessage(err));
        return;
      }
    }
    setEditar(libre);
  }

  async function cerrar(costo?: number) {
    const { data } = await api.post<Cobro>(`${url}/cerrar`, { costo });
    setCobro(data);
    toast.success(esFondo ? "Recaudación terminada" : "Cuentas cerradas", esFondo ? undefined : efecto(data.recaudado, data.costo, true));
  }

  async function terminarFondo() {
    const ok = await confirm({
      title: "Terminar la recaudación",
      description: `Dejas de pedir dinero. Los ${formatDinero(cobro!.recaudado)} que juntaron siguen en la caja.`,
      confirmLabel: "Terminar",
      variant: "info",
    });
    if (!ok) return;
    cerrar().catch((err) => toast.error("No se pudo terminar", getApiErrorMessage(err)));
  }

  /** El costo ya está puesto; solo se vuelve a preguntar si el partido se canceló. */
  async function cerrarCuentas() {
    const { cancelado, recaudado, costo } = cobro!;
    if (cancelado) {
      setCerrando(true);
      return;
    }
    const ok = await confirm({
      title: "Cerrar cuentas",
      description:
        `Costó ${formatDinero(costo)} y juntaron ${formatDinero(recaudado)}. ${efecto(recaudado, costo, false)}` +
        (deben > 0 ? ` Faltan por pagar ${personas(deben)}: podrás anotar sus pagos después.` : ""),
      confirmLabel: "Cerrar cuentas",
      variant: "info",
    });
    if (!ok) return;
    cerrar().catch((err) => toast.error("No se pudo cerrar", getApiErrorMessage(err)));
  }

  async function reabrir() {
    try {
      const { data } = await api.post<Cobro>(`${url}/reabrir`);
      setCobro(data);
    } catch (err) {
      toast.error("No se pudo abrir", getApiErrorMessage(err));
    }
  }

  async function eliminar() {
    const ok = await confirm({
      title: `Eliminar la cuenta de ${cobro!.nombre}`,
      description: cobro!.tipo === "PARTIDO" ? "El partido sigue igual, pero sin costo." : undefined,
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(url);
      toast.success("Cuenta eliminada");
      navigate(esCelebracion ? "/dashboard" : `/mis-grupos/${cobro!.grupoId}/cuentas`, { replace: true });
    } catch (err) {
      toast.error("No se pudo eliminar", getApiErrorMessage(err));
    }
  }

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <PageHeader title={cobro.nombre} description={detalleCobro(cobro)} />

      {cobro.sorpresa && (
        <p className="callout tone-info">
          Es sorpresa: {cobro.homenajeadoNombre} no ve nada de esto. No lo compartas en un chat donde esté.
        </p>
      )}

      <div className="space-y-4">
        <div className="flex items-start gap-2">
          <div className={cobro.puedeGestionar ? "min-w-0 flex-1 pt-3" : "min-w-0 flex-1"}>
            {conDinero ? <Recaudacion cobro={cobro} /> : cobro.puedeGestionar && <p className="text-sm text-muted-foreground">Sin gastos por ahora.</p>}
          </div>
          {cobro.puedeGestionar && (
            <MenuAcciones
              label="Más opciones"
              acciones={[
                !!cobro.convocatoriaId && { label: "Ver partido", icon: CalendarDays, onSelect: () => navigate(`/convocatorias/${cobro.convocatoriaId}`) },
                // Sin caja y con el costo que puso el otro grupo no queda nada que cambiar.
                !cerrado && (cobro.puedeCambiarCosto !== false || cobro.cajaChica) && { label: "Editar", icon: Pencil, onSelect: () => void abrirEdicion() },
                cerrado && { label: "Volver a abrir", icon: LockOpen, onSelect: () => void reabrir() },
                !cerrado && cobro.recaudado === 0 && { label: "Eliminar", icon: Trash2, onSelect: () => void eliminar(), peligro: true },
              ]}
            />
          )}
        </div>
        {cobro.aporteCaja > 0 && !cerrado && (
          <p className="text-sm text-muted-foreground">
            Otros {formatDinero(cobro.aporteCaja)} salen de la caja.
          </p>
        )}
        {cerrado && !esFondo && (
          <p className="text-sm">
            <span className="font-semibold">Cuentas cerradas.</span> {efecto(cobro.recaudado, cobro.costo, true)}
            {deben > 0 && cobro.puedeGestionar && !aparte && " Lo que paguen ahora va directo a la caja."}
          </p>
        )}
        {cerrado && esFondo && <p className="text-sm font-semibold">Esta recaudación ya terminó.</p>}
        {!cerrado && <OrigenCuota cobro={cobro} sinParte />}
        <MiParte cobro={cobro} />
        <div className="flex flex-wrap items-center gap-2">
          {cobro.puedeGestionar && !cerrado && conDinero && (
            <Button onClick={() => (esFondo ? void terminarFondo() : void cerrarCuentas())}>
              {esFondo ? "Terminar" : "Cerrar cuentas"}
            </Button>
          )}
          {cobro.puedeGestionar && deben > 0 && (
            <Button asChild variant="outline">
              <a href={whatsappShareUrl(textoRecordatorio(cobro, window.location.href))} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden /> Recordar
              </a>
            </Button>
          )}
          {cobro.convocatoriaId && !cobro.puedeGestionar && (
            <Button asChild variant="outline">
              <Link to={`/convocatorias/${cobro.convocatoriaId}`}>
                Ver partido
              </Link>
            </Button>
          )}
        </div>
      </div>

      {cobro.cancelado && cobro.puedeGestionar && cobro.recaudado > 0 && !cerrado && (
        <p className="callout tone-warning">
          El partido se canceló. Si devuelves el dinero, anula los pagos.
          {aparte ? " Si ya gastaron algo, cierra las cuentas." : " Si lo dejan en la caja, cierra las cuentas con costo 0."}
        </p>
      )}

      {cobro.puedeGestionar && conDinero && <PersonasCobro cobro={cobro} ocupado={ocupado} onPagos={anotarPagos} />}

      {cobro.tipo === "CELEBRACION" ? (
        <CelebracionDialog
          open={editar !== null}
          onOpenChange={(abierto) => !abierto && setEditar(null)}
          grupos={[{ id: cobro.grupoId, nombre: cobro.grupoNombre }]}
          cobro={cobro}
          onGuardado={setCobro}
        />
      ) : (
        <CobroDialog
          open={editar !== null}
          onOpenChange={(abierto) => !abierto && setEditar(null)}
          tipo={cobro.tipo}
          grupos={[{ id: cobro.grupoId, nombre: cobro.grupoNombre }]}
          cobro={cobro}
          partido={cobro.convocatoriaId ? { id: cobro.convocatoriaId, personas: cobro.previstas ?? cobro.pagan } : undefined}
          disponible={editar ?? 0}
          onGuardado={setCobro}
        />
      )}
      <MontoDialog
        open={cerrando}
        onOpenChange={setCerrando}
        title="Cerrar cuentas"
        label={esCelebracion ? "¿Cuánto costó al final?" : cobro.costoTotal ? `¿Cuánto pagó ${cobro.grupoNombre} por la cancha?` : "¿Cuánto cobró la cancha?"}
        submitLabel="Cerrar cuentas"
        inicial={0}
        permiteCero
        resumen={(costo) => (
          <p className={`callout ${costo > cobro.recaudado ? "tone-warning" : "tone-success"}`}>
            Juntaron {formatDinero(cobro.recaudado)}. {efecto(cobro.recaudado, costo, false)}
          </p>
        )}
        onGuardar={cerrar}
      />
    </div>
  );
}
