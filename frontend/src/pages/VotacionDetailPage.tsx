import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Lock, MapPin, Share2, Users, Vote, XCircle } from "lucide-react";
import api from "@/services/api";
import type { Votacion } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
      <div className="page-shell mx-auto max-w-2xl px-4 sm:px-0">
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!votacion) {
    return (
      <div className="page-shell mx-auto max-w-2xl space-y-3 px-4 pt-6 sm:px-0" aria-busy="true">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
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
      title: "¿Cerrar la votación ahora?",
      description:
        v.modoCierre === "AUTOMATICO"
          ? "Si hay un horario más votado se creará el partido con él; si hay empate, eliges tú."
          : "Nadie podrá votar más y podrás elegir el horario.",
      confirmLabel: "Cerrar votación",
      variant: "warning",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/cerrar`, {}), "Votación cerrada");
  }

  async function elegir(opcionId: number) {
    const o = v.opciones.find((x) => x.id === opcionId);
    if (!o) return;
    const { day, time } = formatHorario(o.fechaHora);
    const ok = await confirm({
      title: `¿Jugar el ${day.toLowerCase()} a las ${time}?`,
      description: `Se creará el partido. Quienes votaron ese horario (${o.votos}) quedan confirmados y el resto del grupo, invitado.`,
      confirmLabel: "Crear partido",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/resolver`, { opcionId }), "¡Partido creado!");
  }

  async function cancelar() {
    const ok = await confirm({
      title: "¿Cancelar la votación?",
      description: "No se creará ningún partido.",
      confirmLabel: "Cancelar votación",
      cancelLabel: "Mantener",
      variant: "danger",
    });
    if (ok) run(() => api.post<Votacion>(`/api/votaciones/${v.id}/cancelar`, {}), "Votación cancelada");
  }

  return (
    <div className="page-shell mx-auto max-w-2xl px-4 sm:px-0">
      <SeoHead title={v.titulo} noindex canonicalPath={`/votaciones/${v.id}`} />
      <PageHeader
        icon={Vote}
        title={v.titulo}
        description={`${v.deporteNombre} · propuesto por ${v.creadoPorNombre}`}
        actions={
          v.puedeGestionar && v.token && (abierta || pendiente) ? (
            <Button variant="outline" onClick={() => setShareOpen(true)}>
              <Share2 size={16} aria-hidden /> Compartir enlace
            </Button>
          ) : undefined
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <VotacionEstado votacion={v} />
        <span className="inline-flex items-center gap-1"><Users size={14} aria-hidden /> {v.grupoNombre}</span>
        {v.lugar && <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden /> {v.lugar}</span>}
        <span>{v.totalVotantes} {v.totalVotantes === 1 ? "persona ha votado" : "personas han votado"}</span>
      </div>

      {v.estado === "RESUELTA" && elegida && (
        <div role="status" className="mt-5 flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">
            Se juega el <strong>{formatHorario(elegida.fechaHora).day.toLowerCase()} a las {formatHorario(elegida.fechaHora).time}</strong>.
          </p>
          {v.convocatoriaId && (
            <Button asChild size="sm">
              <Link to={`/convocatorias/${v.convocatoriaId}`}>Ver el partido <ArrowRight size={14} aria-hidden /></Link>
            </Button>
          )}
        </div>
      )}

      {pendiente && v.puedeGestionar && (
        <Alert className="mt-5">
          <AlertDescription>
            {v.ganadoraIds.length > 1
              ? "Hay empate entre los horarios más votados. Toca el que prefieras para crear el partido."
              : v.ganadoraIds.length === 0
                ? "Nadie votó. Puedes elegir un horario igualmente o cancelar la votación."
                : "La votación terminó. Toca el horario con el que quieres crear el partido."}
          </AlertDescription>
        </Alert>
      )}
      {pendiente && !v.puedeGestionar && (
        <p className="mt-5 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
          La votación terminó: {v.creadoPorNombre} elegirá el horario en breve.
        </p>
      )}

      <section className="mt-5 space-y-3" aria-label="Horarios">
        {abierta && v.puedeVotar && (
          <p className="text-sm text-muted-foreground">Marca <strong className="text-foreground">todos</strong> los horarios que te sirven.</p>
        )}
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

        {abierta && v.puedeVotar && (
          <div className="sticky bottom-[calc(var(--tabbar-height,0px)+env(safe-area-inset-bottom)+0.5rem)] z-10 lg:static">
            <Button
              className="h-12 w-full text-base shadow-lg lg:shadow-none"
              disabled={busy || !cambios}
              onClick={() =>
                run(
                  () => api.put<Votacion>(`/api/votaciones/${v.id}/voto`, { opcionIds: seleccion }),
                  seleccion.length ? "Voto guardado" : "Voto retirado"
                )
              }
            >
              {busy ? <Spinner size="sm" /> : <Vote size={18} aria-hidden />}
              {v.yaVote ? (seleccion.length ? "Actualizar mi voto" : "Retirar mi voto") : "Guardar voto"}
            </Button>
          </div>
        )}
      </section>

      {v.puedeGestionar && (abierta || pendiente) && (
        <section className="mt-8 space-y-3 rounded-xl border border-border bg-muted/20 p-4" aria-label="Gestionar votación">
          <h2 className="text-sm font-semibold text-foreground">Organizador</h2>
          <p className="text-xs text-muted-foreground">
            {v.modoCierre === "AUTOMATICO"
              ? "Al cerrar se crea el partido con el horario más votado (si hay empate, eliges tú)."
              : "Al cerrar eliges tú el horario."}
            {v.cierraEn && abierta && ` Se cierra sola el ${new Date(v.cierraEn).toLocaleString("es-ES", { weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {abierta && (
              <Button variant="outline" disabled={busy} onClick={cerrarAhora}>
                <Lock size={16} aria-hidden /> Cerrar ahora
              </Button>
            )}
            <Button variant="ghost" disabled={busy} onClick={cancelar} className="text-destructive hover:text-destructive">
              <XCircle size={16} aria-hidden /> Cancelar votación
            </Button>
          </div>
        </section>
      )}

      {v.token && (
        <VotacionShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          token={v.token}
          titulo={v.titulo}
          grupoNombre={v.grupoNombre}
        />
      )}
    </div>
  );
}
