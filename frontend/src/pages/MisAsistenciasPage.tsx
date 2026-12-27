import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "@/hooks/useApi";
import type { Asistencia } from "@/types";
import { formatDia, formatTime } from "@/lib/formatDate";
import {
  ASISTENCIA_FILTER_LABELS,
  buildAsistenciaSections,
  matchesAsistenciaFilter,
  type AsistenciaQuickFilter,
} from "@/lib/asistenciaList";
import { AutoAceptadaBadge } from "@/components/ui/auto-aceptada-badge";
import { Buscador } from "@/components/ui/buscador";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ConvocatoriaEstadoBadge } from "@/components/ui/entity-badges";
import { PageHeader } from "@/components/ui/page-header";
import { InlineListSkeleton } from "@/components/ui/page-skeletons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MiRespuesta } from "@/components/partido/PartidoCard";

const FILTROS = Object.keys(ASISTENCIA_FILTER_LABELS) as AsistenciaQuickFilter[];
const MIN_PARA_BUSCAR = 8;

const VACIO: Record<AsistenciaQuickFilter, { title: string; description: string }> = {
  PROXIMAS: { title: "No tienes partidos por delante", description: "Mira los partidos abiertos y di si vas." },
  ASISTIRE: { title: "Todavía no vas a ninguno", description: "Los partidos a los que digas que vas salen aquí." },
  PENDIENTES: { title: "Estás al día", description: "No tienes invitaciones por responder." },
  PASADAS: { title: "Aún no hay historial", description: "Tus partidos jugados quedan guardados aquí." },
};

/** A qué partidos dijiste que ibas, qué falta responder y lo que ya jugaste. */
export default function MisAsistenciasPage() {
  const { data, loading } = useApi<Asistencia[]>("/api/asistencias/mis-asistencias");
  const [filtro, setFiltro] = useState<AsistenciaQuickFilter>("PROXIMAS");
  const [busqueda, setBusqueda] = useState("");

  const lista = useMemo(() => data ?? [], [data]);
  const secciones = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const visibles = q
      ? lista.filter((a) =>
          [a.convocatoriaTitulo, a.convocatoriaLugar, a.convocatoriaDeporteNombre].some((t) => t?.toLowerCase().includes(q))
        )
      : lista;
    return buildAsistenciaSections(visibles, filtro);
  }, [lista, busqueda, filtro]);

  const pendientes = lista.filter((a) => matchesAsistenciaFilter(a, "PENDIENTES")).length;

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <PageHeader title="Mis asistencias" />

      <Tabs value={filtro} onValueChange={(v) => setFiltro(v as AsistenciaQuickFilter)}>
        <TabsList aria-label="Qué asistencias ver" className="gap-5">
          {FILTROS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {ASISTENCIA_FILTER_LABELS[id]}
              {id === "PENDIENTES" && pendientes > 0 && <span className="font-normal tabular-nums">{pendientes}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={filtro} className="mt-6 space-y-6">
          {lista.length >= MIN_PARA_BUSCAR && (
            <Buscador label="Buscar en mis asistencias" placeholder="Nombre, lugar o deporte" value={busqueda} onChange={setBusqueda} />
          )}

          {loading ? (
            <InlineListSkeleton rows={5} />
          ) : secciones.length === 0 ? (
            <EmptyState
              title={busqueda ? "Nada con ese nombre" : VACIO[filtro].title}
              description={busqueda ? undefined : VACIO[filtro].description}
              action={
                busqueda ? (
                  <Button variant="outline" onClick={() => setBusqueda("")}>
                    Borrar búsqueda
                  </Button>
                ) : filtro === "PROXIMAS" ? (
                  <Button asChild>
                    <Link to="/convocatorias">Ver partidos</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            secciones.map((s) => (
              <section key={s.id} aria-label={s.label} className="space-y-2">
                {filtro !== "PASADAS" && <h2 className="font-semibold">{s.label}</h2>}
                <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {s.items.map((a) => (
                    <li key={a.id}>
                      <Link to={`/convocatorias/${a.convocatoriaId}`} className="flex items-center gap-4 px-4 py-4 hover:bg-muted/50 sm:px-5">
                        <span className="w-16 shrink-0">
                          <span className="marcador block text-lg leading-6">
                            {a.convocatoriaFechaHora ? formatTime(a.convocatoriaFechaHora) : "--:--"}
                          </span>
                          <span className="block text-xs text-muted-foreground">{formatDia(a.convocatoriaFechaHora)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 break-words font-semibold">{a.convocatoriaTitulo ?? "Partido"}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {[a.convocatoriaLugar, a.bandoNombre].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1 text-sm font-semibold">
                          <MiRespuesta estado={a.estado} />
                          {a.autoAceptada && <AutoAceptadaBadge />}
                          {a.convocatoriaEstado === "CANCELADA" && <ConvocatoriaEstadoBadge estado={a.convocatoriaEstado} />}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
