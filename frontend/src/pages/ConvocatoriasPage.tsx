import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Send } from "lucide-react";
import api from "@/services/api";
import type { ConfiguracionRecurrente, Convocatoria } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { usePartidoAcciones } from "@/hooks/usePartidoAcciones";
import { useResponder } from "@/hooks/useResponder";
import { Button } from "@/components/ui/button";
import { Buscador } from "@/components/ui/buscador";
import { PageHeader } from "@/components/ui/page-header";
import { PartidosSkeleton } from "@/components/ui/page-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ListaPartidos, PartidoCard } from "@/components/partido/PartidoCard";
import { PartidoFijoCard } from "@/components/partido/PartidoFijoCard";
import { PartidoMenu } from "@/components/partido/PartidoMenu";
import { isBorradorConFechaPasada, puedePublicarBorrador } from "@/lib/convocatoriaDraft";
import {
  buildConvocatoriaSections,
  isPastConvocatoria,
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
import { logError } from "@/lib/utils";

type Vista = "proximos" | "historial" | "borradores" | "fijos";

/** Con menos partidos que estos se encuentra antes mirando que buscando. */
const MIN_PARA_BUSCAR = 8;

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
  const [busqueda, setBusqueda] = useState("");

  const canCreate = canCreateConvocatorias(hasPermission);
  const organiza = canCreate || canManageConvocatoriasGlobally(hasPermission);
  const vistas: Vista[] = ["proximos", "historial", ...(organiza ? (["borradores"] as const) : []), ...(canCreate ? (["fijos"] as const) : [])];
  const vista = vistas.find((v) => v === params.get("vista")) ?? "proximos";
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
      // Se manda entera porque el servidor valida la regla completa; sin equipos ni reglas, que no cambian.
      const { gruposEquipo: _grupos, grupoEquipoIds: _ids, invitados, reglas: _reglas, ...resto } = regla;
      await api.put(`/api/configuraciones-recurrentes/${regla.id}`, { ...resto, invitadoIds: invitados?.map((p) => p.id), activo: !regla.activo });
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

  const secciones = useMemo(() => {
    const visibles = convocatorias.filter((c) => !q || contiene(q, c.titulo, c.lugar, c.deporteNombre, c.grupoNombre));
    if (vista === "historial") return buildConvocatoriaSections(visibles.filter((c) => c.estado !== "BORRADOR"), "PASADAS");
    if (vista === "borradores")
      return [...buildConvocatoriaSections(visibles, "BORRADORES"), ...buildConvocatoriaSections(visibles, "VENCIDOS")];
    return buildConvocatoriaSections(visibles.filter((c) => !isPastConvocatoria(c)), "PROXIMAS");
  }, [convocatorias, q, vista]);
  const total = secciones.reduce((n, s) => n + s.items.length, 0);

  const borradores = convocatorias.filter((c) => c.estado === "BORRADOR").length;
  const enLaVista =
    vista === "fijos"
      ? recurrentes.length
      : vista === "borradores"
        ? borradores
        : convocatorias.filter((c) => c.estado !== "BORRADOR" && isPastConvocatoria(c) === (vista === "historial")).length;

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
            <Button size="sm" variant="outline" className="w-full" onClick={() => acciones.publicar(conv)}>
              <Send aria-hidden /> Publicar
            </Button>
          ) : publicable && isBorradorConFechaPasada(conv) ? (
            <Button asChild size="sm" variant="outline" className="w-full">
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
    ) : vista === "proximos" ? (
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
        title={vista === "historial" ? "Aún no hay historial" : "No tienes borradores"}
        description={
          vista === "historial" ? "Los partidos jugados quedan guardados aquí." : "Los partidos que guardes sin publicar salen aquí."
        }
      />
    )
  ) : (
    <div className="space-y-8">
      {secciones.map((seccion) => (
        <section key={seccion.id} aria-label={seccion.label} className="space-y-3">
          {/* Con un solo grupo, la pestaña ya dice lo que es. */}
          {(secciones.length > 1 || vista === "proximos") && <h2 className="font-sans font-semibold tracking-normal">{seccion.label}</h2>}
          <ListaPartidos>{seccion.items.map(tarjeta)}</ListaPartidos>
        </section>
      ))}
    </div>
  );

  const buscador = enLaVista >= MIN_PARA_BUSCAR && (
    <Buscador label="Buscar partidos" placeholder="Nombre, lugar o deporte" value={busqueda} onChange={setBusqueda} className="sm:max-w-xs" />
  );

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title="Partidos"
        actionsDesdeTableta
        actions={
          canCreate ? (
            <Button asChild variant="outline">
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
          setParams(v === "proximos" ? {} : { vista: v }, { replace: true });
        }}
      >
        <TabsList aria-label="Qué partidos ver">
          <TabsTrigger value="proximos">Próximos</TabsTrigger>
          <TabsTrigger value="historial">Historial</TabsTrigger>
          {organiza && (
            <TabsTrigger value="borradores">
              Borradores <span className="font-normal tabular-nums">{borradores || ""}</span>
            </TabsTrigger>
          )}
          {canCreate && <TabsTrigger value="fijos">Se repiten</TabsTrigger>}
        </TabsList>

        {vista !== "fijos" && (
          <TabsContent value={vista} className="mt-6 space-y-6">
            {buscador}
            {listaPartidos}
          </TabsContent>
        )}

        {canCreate && (
          <TabsContent value="fijos" className="mt-6 space-y-6">
            {buscador}
            {loadingRecurrentes ? (
              <PartidosSkeleton count={3} />
            ) : fijos.length > 0 ? (
              <ListaPartidos>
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
              </ListaPartidos>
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
