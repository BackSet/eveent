import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Lock, Share2, Vote, XCircle } from "lucide-react";
import api from "@/services/api";
import type { Votacion } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import { BarraEnviar } from "@/components/crear/campos";
import { formatDateTime } from "@/lib/formatDate";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { SeoHead } from "@/components/SeoHead";
import { VotacionOpciones, formatHorario } from "@/components/votacion/VotacionOpciones";
import { VotacionEstado } from "@/components/votacion/VotacionEstado";
import { VotacionShareDialog } from "@/components/votacion/VotacionShareDialog";

function sameSet(a: number[], b: number[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** Votación de horarios: votar (miembros) y cerrar / elegir horario (organizador). */
export default function VotacionDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [votacion, setVotacion] = useState<Votacion | null>(null);
  const [error, setError] = useState("");
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const apply = useCallback((data: Votacion) => {
    setVotacion(data);
    setSeleccion(data.misOpciones);
  }, []);

  const load = useCallback(() => {
    api
      .get<Votacion>(`/api/votaciones/${id}`)
      .then(({ data }) => apply(data))
      .catch((err) => setError(getApiErrorMessage(err) || "No pudimos cargar la votación."));
  }, [id, apply]);

  useEffect(load, [load]);

  // Mientras esté abierta, refrescar cada 30 s (votos nuevos y cierre automático).
  useEffect(() => {
    if (votacion?.estado !== "ABIERTA") return;
    const t = setInterval(() => {
      api.get<Votacion>(`/api/votaciones/${id}`).then(({ data }) => {
        setVotacion(data);
        if (data.estado !== "ABIERTA") setSeleccion(data.misOpciones);
      }).catch(() => {});
    }, 30_000);
    return () => clearInterval(t);
  }, [id, votacion?.estado]);

  async function run(action: () => Promise<{ data: Votacion }>, ok: string) {
    setBusy(true);
    try {
      const { data } = await action();
      apply(data);
      toast.success(ok);
    } catch (err) {
      toast.error("No se pudo completar", getApiErrorMessage(err));
      load();
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="page-shell page-shell--narrow">
        <EmptyState
          title="No pudimos abrir la votación"
          description={error}
          action={
            <Button asChild variant="outline">
              <Link to="/dashboard">Ir al inicio</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!votacion) {
    return (
      <div className="page-shell page-shell--narrow space-y-3" aria-busy="true" aria-label="Cargando votación">
        <Skeleton className="h-9 w-60" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    );
  }

  const v = votacion;
  const abierta = v.estado === "ABIERTA";
  const pendiente = v.estado === "PENDIENTE_DECISION";
  const cambios = !sameSet(seleccion, v.misOpciones);
  const elegida = v.opciones.find((o) => o.id === v.opcionGanadoraId);

  async function cerrarAhora() {
    const ok = await confirm({
      title: "Terminar la votación",
      description:
        v.modoCierre === "AUTOMATICO"
          ? "Si hay un horario más votado se creará el partido con él; si hay empate, eliges tú."
          : "Nadie podrá votar más y podrás elegir el horario.",
      confirmLabel: "Terminar",
      variant: "warning",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/cerrar`, {}), "Votación terminada");
  }

  async function elegir(opcionId: number) {
    const o = v.opciones.find((x) => x.id === opcionId);
    if (!o) return;
    const { day, time } = formatHorario(o.fechaHora);
    const ok = await confirm({
      title: `¿Jugar el ${day.toLowerCase()} a las ${time}?`,
      description: `Se creará el partido. Quienes votaron ese horario (${o.votos}) quedan apuntados. Al resto del grupo le llega la invitación.`,
      confirmLabel: "Crear partido",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/resolver`, { opcionId }), "Partido creado");
  }

  async function cancelar() {
    const ok = await confirm({
      title: "Cancelar la votación",
      description: "No se creará ningún partido.",
      confirmLabel: "Cancelar votación",
      variant: "danger",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/cancelar`, {}), "Votación cancelada");
  }

  const ganador = elegida && formatHorario(elegida.fechaHora);

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <SeoHead title={v.titulo} noindex canonicalPath={`/votaciones/${v.id}`} />
      <PageHeader
        title={v.titulo}
        description={[v.deporteNombre, v.lugar, v.grupoNombre].filter(Boolean).join(" · ")}
        actions={
          v.puedeGestionar && v.token && (abierta || pendiente) ? (
            <Button variant="outline" onClick={() => setShareOpen(true)}>
              <Share2 aria-hidden /> Compartir
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <VotacionEstado votacion={v} />
        <span>
          {v.totalVotantes === 1 ? "1 persona votó" : `${v.totalVotantes} personas votaron`}. Propuesta de {v.creadoPorNombre}.
        </span>
      </div>

      {v.estado === "RESUELTA" && ganador && (
        <div role="status" className="callout tone-success flex-wrap items-center">
          <p className="min-w-0 flex-1 basis-56">
            Se juega el <strong>{ganador.day.toLowerCase()}, {ganador.time}</strong>.
          </p>
          {v.convocatoriaId && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/convocatorias/${v.convocatoriaId}`}>
                Ver el partido <ArrowRight aria-hidden />
              </Link>
            </Button>
          )}
        </div>
      )}
      {pendiente && (
        <p className="callout tone-warning" role="status">
          {!v.puedeGestionar
            ? `La votación terminó. Falta que ${v.creadoPorNombre} elija el horario.`
            : v.ganadoraIds.length > 1
              ? "Hay empate. Toca el horario que prefieras para crear el partido."
              : v.ganadoraIds.length === 0
                ? "Nadie votó. Toca un horario para crear el partido, o cancela la votación."
                : "La votación terminó. Toca un horario para crear el partido."}
        </p>
      )}

      <section className="space-y-3" aria-label="Horarios">
        {abierta && v.puedeVotar && <p className="font-semibold">Marca todos los horarios que te sirven</p>}
        <VotacionOpciones
          opciones={v.opciones}
          seleccion={seleccion}
          editable={abierta && v.puedeVotar}
          onToggle={(oid) => setSeleccion((s) => (s.includes(oid) ? s.filter((x) => x !== oid) : [...s, oid]))}
          ganadoraIds={v.ganadoraIds}
          elegidaId={v.opcionGanadoraId}
          mostrarVotantes
          onElegir={pendiente && v.puedeGestionar && !busy ? elegir : undefined}
        />
      </section>

      {v.puedeGestionar && (abierta || pendiente) && (
        <section className="space-y-3 rounded-lg border border-border bg-card p-4" aria-label="Organizar la votación">
          <p className="text-sm text-muted-foreground">
            {abierta && v.cierraEn && `Termina: ${formatDateTime(v.cierraEn)}. `}
            {v.modoCierre === "AUTOMATICO"
              ? "Al terminar se crea el partido con el horario más votado. Si empatan, eliges tú."
              : "Al terminar, eliges tú el horario."}
          </p>
          <div className="flex flex-wrap gap-2">
            {abierta && (
              <Button variant="outline" size="sm" disabled={busy} onClick={cerrarAhora}>
                <Lock aria-hidden /> Terminar ahora
              </Button>
            )}
            <Button variant="ghost" size="sm" disabled={busy} onClick={cancelar} className="text-destructive">
              <XCircle aria-hidden /> Cancelar votación
            </Button>
          </div>
        </section>
      )}

      {abierta && v.puedeVotar && (
        <BarraEnviar>
          <Button
            size="lg"
            disabled={busy || !cambios}
            onClick={() =>
              run(
                () => api.put<Votacion>(`/api/votaciones/${v.id}/voto`, { opcionIds: seleccion }),
                seleccion.length ? "Voto guardado" : "Voto retirado"
              )
            }
          >
            {busy ? <Spinner /> : <Vote aria-hidden />}
            {!v.yaVote ? "Votar" : seleccion.length ? "Guardar mi voto" : "Retirar mi voto"}
          </Button>
        </BarraEnviar>
      )}

      {v.token && (
        <VotacionShareDialog open={shareOpen} onOpenChange={setShareOpen} token={v.token} titulo={v.titulo} grupoNombre={v.grupoNombre} />
      )}
    </div>
  );
}
