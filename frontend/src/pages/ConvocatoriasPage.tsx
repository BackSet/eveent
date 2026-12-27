import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, Plus, Send } from "lucide-react";
import api from "@/services/api";
import type { ConfiguracionRecurrente, Convocatoria } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { usePartidoAcciones } from "@/hooks/usePartidoAcciones";
import { useResponder } from "@/hooks/useResponder";
import { Button } from "@/components/ui/button";
import { Buscador } from "@/components/ui/buscador";
import { PageHeader } from "@/components/ui/page-header";
import { PartidosSkeleton } from "@/components/ui/page-skeletons";
import { PresetChips } from "@/components/ui/preset-chips";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { PartidoCard } from "@/components/partido/PartidoCard";
import { PartidoFijoCard } from "@/components/partido/PartidoFijoCard";
import { PartidoMenu } from "@/components/partido/PartidoMenu";
import { isBorradorConFechaPasada, puedePublicarBorrador } from "@/lib/convocatoriaDraft";
import {
  buildConvocatoriaSections,
  matchesQuickFilter,
  QUICK_FILTER_LABELS,
  type ConvocatoriaQuickFilter,
} from "@/lib/convocatoriaList";
import { getApiErrorMessage } from "@/lib/constants";
import {
  canCreateConvocatorias,
  canDeleteRecurrente,
  canManageConvocatoriasGlobally,
  canManageRecurrente,
  canPublishConvocatoria,
  filterConvocatoriasForUser,
} from "@/lib/permissions";
import { cn, logError } from "@/lib/utils";

const GRID = "grid gap-3 md:grid-cols-2 xl:grid-cols-3";

type Vista = "partidos" | "fijos";

const contiene = (q: string, ...textos: (string | null | undefined)[]) =>
  textos.some((t) => t?.toLowerCase().includes(q));

export default function ConvocatoriasPage() {
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [convocatorias, setConvocatorias] = useState<Convocatoria[]>([]);
  const [recurrentes, setRecurrentes] = useState<ConfiguracionRecurrente[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecurrentes, setLoadingRecurrentes] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [filtro, setFiltro] = useState<ConvocatoriaQuickFilter>("PROXIMAS");
  const [verPasados, setVerPasados] = useState(false);
  const [busqueda, setBusqueda] = useState("");

  const canCreate = canCreateConvocatorias(hasPermission);
  const organiza = canCreate || canManageConvocatoriasGlobally(hasPermission);
  const vista: Vista = canCreate && params.get("vista") === "fijos" ? "fijos" : "partidos";
  const suspendido = !!user?.fechaFinSuspension && new Date(user.fechaFinSuspension) > new Date();
  const q = busqueda.trim().toLowerCase();

  const cargarPartidos = useCallback(async () => {
    setErrorCarga(false);
    try {
      const { data } = await api.get<Convocatoria[]>("/api/convocatorias");
      setConvocatorias(filterConvocatoriasForUser(data, hasPermission, user?.id));
    } catch (err) {
      setErrorCarga(true);
      logError("Error al cargar los partidos", err);
    } finally {
      setLoading(false);
    }
  }, [hasPermission, user?.id]);

  const cargarFijos = useCallback(async () => {
    try {
      const { data } = await api.get<ConfiguracionRecurrente[]>("/api/configuraciones-recurrentes");
      setRecurrentes(data);
    } catch (err) {
      logError("Error al cargar los partidos fijos", err);
    } finally {
      setLoadingRecurrentes(false);
    }
  }, []);

  useEffect(() => {
    cargarPartidos();
    if (canCreate) cargarFijos();
  }, [cargarPartidos, cargarFijos, canCreate]);

  const actualizar = useCallback((conv: Convocatoria) => {
    setConvocatorias((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
  }, []);
  const { responder, guardando } = useResponder(actualizar);
  const acciones = usePartidoAcciones({ onCambio: cargarPartidos, onEliminado: cargarPartidos });

  const alternarFijo = async (regla: ConfiguracionRecurrente) => {
    try {
      await api.put(`/api/configuraciones-recurrentes/${regla.id}`, { activo: !regla.activo });
      toast.success(regla.activo ? "Partido fijo en pausa" : "Partido fijo activado", regla.activo ? "No se crearán más partidos hasta que lo actives." : "Los próximos partidos se crearán solos.");
      cargarFijos();
    } catch (err) {
      logError("Error al cambiar el partido fijo", err);
      toast.error("No se pudo cambiar", getApiErrorMessage(err));
    }
  };

  const eliminarFijo = async (regla: ConfiguracionRecurrente) => {
    const ok = await confirm({
      title: "Eliminar partido fijo",
      description: (
        <>
          <strong>{regla.titulo}</strong> dejará de repetirse. Los partidos ya creados se quedan como están.
        </>
      ),
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/configuraciones-recurrentes/${regla.id}`);
      toast.success("Partido fijo eliminado", regla.titulo);
      cargarFijos();
    } catch (err) {
      logError("Error al eliminar el partido fijo", err);
      toast.error("No se pudo eliminar", getApiErrorMessage(err));
    }
  };

  const secciones = useMemo(
    () =>
      buildConvocatoriaSections(
        convocatorias.filter((c) => !q || contiene(q, c.titulo, c.lugar, c.deporteNombre, c.grupoNombre)),
        filtro,
        { includeBorradores: organiza }
      ),
    [convocatorias, q, filtro, organiza]
  );
  const total = secciones.reduce((n, s) => n + s.items.length, 0);

  const filtros = useMemo(() => {
    const cuenta = (f: ConvocatoriaQuickFilter) => convocatorias.filter((c) => matchesQuickFilter(c, f)).length;
    const ids: ConvocatoriaQuickFilter[] = ["PROXIMAS", "SEMANA"];
    if (organiza && cuenta("BORRADORES")) ids.push("BORRADORES");
    if (organiza && cuenta("VENCIDOS")) ids.push("VENCIDOS");
    ids.push("PASADAS", "TODAS");
    return ids.map((id) => ({
      id,
      label:
        id === "BORRADORES" || id === "VENCIDOS" ? `${QUICK_FILTER_LABELS[id]} (${cuenta(id)})` : QUICK_FILTER_LABELS[id],
      onClick: () => setFiltro(id),
    }));
  }, [convocatorias, organiza]);

  const fijos = recurrentes.filter((r) => !q || contiene(q, r.titulo, r.lugar, r.deporteNombre));

  const tarjeta = (conv: Convocatoria) => {
    const publicable = canPublishConvocatoria(conv, hasPermission, user?.id);
    return (
      <PartidoCard
        key={conv.id}
        conv={conv}
        onResponder={responder}
        guardando={guardando[conv.id]}
        bloqueado={suspendido}
        menu={<PartidoMenu conv={conv} acciones={acciones} />}
        accion={
          publicable && puedePublicarBorrador(conv) ? (
            <Button className="w-full" onClick={() => acciones.publicar(conv)}>
              <Send aria-hidden /> Publicar
            </Button>
          ) : publicable && isBorradorConFechaPasada(conv) ? (
            <Button asChild variant="outline" className="w-full">
              <Link to={`/convocatorias/${conv.id}/edit`}>Cambiar la fecha</Link>
            </Button>
          ) : undefined
        }
      />
    );
  };

  const limpiarBusqueda = (
    <Button variant="outline" onClick={() => setBusqueda("")}>
      Limpiar búsqueda
    </Button>
  );

  const listaPartidos = loading ? (
    <PartidosSkeleton />
  ) : errorCarga ? (
    <EmptyState
      title="No pudimos cargar los partidos"
      description="Revisa tu conexión y vuelve a intentarlo."
      action={
        <Button variant="outline" onClick={cargarPartidos}>
          Reintentar
        </Button>
      }
    />
  ) : total === 0 ? (
    q ? (
      <EmptyState title="Nada coincide con tu búsqueda" description="Prueba con otra palabra." action={limpiarBusqueda} />
    ) : filtro === "PROXIMAS" ? (
      <EmptyState
        title="No hay partidos por delante"
        description={canCreate ? "Crea uno en un minuto y comparte el enlace." : "Cuando alguien te convoque, lo verás aquí."}
        action={
          canCreate ? (
            <Button asChild>
              <Link to="/convocatorias/rapido">
                <Plus aria-hidden /> Crear partido
              </Link>
            </Button>
          ) : undefined
        }
      />
    ) : (
      <EmptyState
        title="Aquí no hay nada"
        description="No hay partidos con este filtro."
        action={
          <Button variant="outline" onClick={() => setFiltro("PROXIMAS")}>
            Ver los próximos
          </Button>
        }
      />
    )
  ) : (
    <div className="space-y-6">
      {secciones.map((seccion) => {
        const plegable = seccion.id === "PASADAS" && filtro === "TODAS";
        const abierta = !plegable || verPasados;
        return (
          <section key={seccion.id} aria-label={seccion.label} className="space-y-3">
            {plegable ? (
              <button
                type="button"
                aria-expanded={abierta}
                onClick={() => setVerPasados((v) => !v)}
                className="flex min-h-11 items-center gap-2 rounded-md"
              >
                <span className="titulo-seccion">{seccion.label}</span>
                <span className="text-muted-foreground">{seccion.items.length}</span>
                <ChevronDown size={20} className={cn("transition-transform", abierta && "rotate-180")} aria-hidden />
              </button>
            ) : (
              <h2 className="titulo-seccion">{seccion.label}</h2>
            )}
            {abierta && <div className={GRID}>{seccion.items.map(tarjeta)}</div>}
          </section>
        );
      })}
    </div>
  );

  const buscador = (
    <Buscador label="Buscar partidos" placeholder="Nombre, lugar o deporte" value={busqueda} onChange={setBusqueda} className="sm:max-w-xs" />
  );

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Partidos"
        actionsDesdeTableta
        actions={
          canCreate ? (
            <Button asChild variant="outline" >
              <Link to={vista === "fijos" ? "/convocatorias/recurrentes/new" : "/convocatorias/rapido"}>
                <Plus aria-hidden /> {vista === "fijos" ? "Crear partido fijo" : "Crear partido"}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <Tabs
        value={vista}
        onValueChange={(v) => {
          setBusqueda("");
          setParams(v === "fijos" ? { vista: "fijos" } : {}, { replace: true });
        }}
      >
        {canCreate && (
          <TabsList aria-label="Qué partidos ver">
            <TabsTrigger value="partidos">Partidos</TabsTrigger>
            <TabsTrigger value="fijos">
              Se repiten <span className="font-normal tabular-nums">{recurrentes.length || ""}</span>
            </TabsTrigger>
          </TabsList>
        )}

        <TabsContent value="partidos" className="space-y-6">
          <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-center lg:justify-between">
            <PresetChips label="Filtrar partidos" activeId={filtro} options={filtros} />
            {buscador}
          </div>
          {listaPartidos}
        </TabsContent>

        {canCreate && (
          <TabsContent value="fijos" className="space-y-6">
            {recurrentes.length > 0 && buscador}
            {loadingRecurrentes ? (
              <PartidosSkeleton count={3} />
            ) : fijos.length > 0 ? (
              <div className={GRID}>
                {fijos.map((regla) => (
                  <PartidoFijoCard
                    key={regla.id}
                    regla={regla}
                    puedeGestionar={canManageRecurrente(regla, hasPermission, user?.id)}
                    puedeEliminar={canDeleteRecurrente(regla, hasPermission, user?.id)}
                    onAlternar={() => alternarFijo(regla)}
                    onEliminar={() => eliminarFijo(regla)}
                  />
                ))}
              </div>
            ) : q ? (
              <EmptyState title="Nada coincide con tu búsqueda" description="Prueba con otra palabra." action={limpiarBusqueda} />
            ) : (
              <EmptyState
                title="¿Juegan todas las semanas?"
                description="Configura el partido una vez y se crea solo: el mismo día, a la misma hora."
                action={
                  <Button asChild>
                    <Link to="/convocatorias/recurrentes/new">
                      <Plus aria-hidden /> Crear partido fijo
                    </Link>
                  </Button>
                }
              />
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
