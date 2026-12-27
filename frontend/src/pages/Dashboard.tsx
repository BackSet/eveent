import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, Plus, UserRoundX } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useResponder } from "@/hooks/useResponder";
import api from "@/services/api";
import type { Convocatoria, UsuarioPosicionDto } from "@/types";
import { Button } from "@/components/ui/button";
import { DashboardSkeleton } from "@/components/ui/page-skeletons";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PagosPendientes } from "@/components/cuentas/PagosPendientes";
import { AvisosPendientes } from "@/components/reglas/AvisosPendientes";
import { VotacionesAbiertas } from "@/components/votacion/VotacionesAbiertas";
import { ProximoPartido } from "@/components/partido/ProximoPartido";
import { PartidoCard, puedeResponder } from "@/components/partido/PartidoCard";
import { compareConvocatorias, matchesQuickFilter } from "@/lib/convocatoriaList";
import { canCreateConvocatorias, filterConvocatoriasForUser } from "@/lib/permissions";
import { formatDateTime } from "@/lib/formatDate";
import { logError } from "@/lib/utils";

const MAX_TARJETAS = 6;

function saludo(hora = new Date().getHours()) {
  if (hora < 12) return "Buenos días";
  if (hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

/** Inicio: lo que te toca responder, por orden de fecha. */
export default function Dashboard() {
  const { user, hasPermission } = useAuth();
  const [convocatorias, setConvocatorias] = useState<Convocatoria[]>([]);
  const [sinPosiciones, setSinPosiciones] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const canCreate = canCreateConvocatorias(hasPermission);
  const suspendido = !!user?.fechaFinSuspension && new Date(user.fechaFinSuspension) > new Date();

  const cargar = useCallback(async () => {
    setError(false);
    try {
      const [convRes, posRes] = await Promise.all([
        api.get<Convocatoria[]>("/api/convocatorias"),
        api.get<UsuarioPosicionDto[]>("/api/usuarios/me/posiciones").catch(() => ({ data: null })),
      ]);
      setConvocatorias(filterConvocatoriasForUser(convRes.data, hasPermission, user?.id));
      setSinPosiciones(posRes.data?.length === 0);
    } catch (err) {
      setError(true);
      logError("Error al cargar el inicio", err);
    } finally {
      setLoading(false);
    }
  }, [hasPermission, user?.id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const actualizar = useCallback((conv: Convocatoria) => {
    setConvocatorias((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
  }, []);
  const { responder, guardando } = useResponder(actualizar);

  if (loading) return <DashboardSkeleton />;

  const ahora = Date.now();
  const activos = convocatorias
    .filter(
      (c) =>
        matchesQuickFilter(c, "PROXIMAS") &&
        (c.estado === "EN_PROGRESO" || !c.fechaHora || new Date(c.fechaHora).getTime() >= ahora)
    )
    .sort(compareConvocatorias);
  const [proximo, ...resto] = activos;
  const porResponder = resto.filter((c) => puedeResponder(c) && (!c.miEstado || c.miEstado === "PENDIENTE"));
  const respondidos = resto.filter((c) => !porResponder.includes(c));
  const pendientes = porResponder.length + (proximo && puedeResponder(proximo) && (!proximo.miEstado || proximo.miEstado === "PENDIENTE") ? 1 : 0);

  const descripcion =
    activos.length === 0
      ? "No tienes partidos por delante."
      : pendientes === 0
        ? "Estás al día: ya respondiste a todo."
        : pendientes === 1
          ? "Tienes un partido por responder."
          : `Tienes ${pendientes} partidos por responder.`;

  const tarjeta = (conv: Convocatoria) => (
    <PartidoCard
      key={conv.id}
      conv={conv}
      onResponder={responder}
      guardando={guardando[conv.id]}
      bloqueado={suspendido}
    />
  );

  return (
    <div className="page-shell space-y-6">
      <PageHeader
        title={`${saludo()}, ${user?.nombre?.split(" ")[0] ?? ""}`}
        description={error ? undefined : descripcion}
      />

      {suspendido && (
        <div role="alert" className="callout tone-danger">
          <UserRoundX size={20} className="callout-icon" aria-hidden />
          <div>
            <p className="font-semibold">Tu cuenta está suspendida hasta {formatDateTime(user!.fechaFinSuspension!)}</p>
            <p>
              Mientras tanto no puedes confirmar asistencia.
              {user?.motivoSuspension && ` Motivo: ${user.motivoSuspension}.`}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="callout tone-danger items-center">
          <AlertCircle size={20} className="callout-icon" aria-hidden />
          <p className="flex-1">No pudimos cargar tus partidos.</p>
          <Button variant="outline" size="sm" onClick={cargar}>
            Reintentar
          </Button>
        </div>
      )}

      <AvisosPendientes version={activos.map((c) => `${c.id}:${c.miEstado}`).join()} />

      {proximo && (
        <ProximoPartido
          conv={proximo}
          onResponder={responder}
          guardando={guardando[proximo.id]}
          bloqueado={suspendido}
        />
      )}

      {!proximo && !error && (
        <div className="rounded-lg border border-border bg-card">
          <EmptyState
            title="Todavía no hay partidos"
            description={
              canCreate
                ? "Crea uno en un minuto y comparte el enlace con tu grupo."
                : "Cuando alguien te convoque, lo verás aquí."
            }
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
        </div>
      )}

      <PagosPendientes version={activos.map((c) => `${c.id}:${c.miEstado}`).join()} />

      <VotacionesAbiertas />

      {porResponder.length > 0 && (
        <section aria-labelledby="por-responder" className="space-y-3">
          <h2 id="por-responder" className="titulo-seccion">
            Por responder
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{porResponder.slice(0, MAX_TARJETAS).map(tarjeta)}</div>
        </section>
      )}

      {respondidos.length > 0 && (
        <section aria-labelledby="mas-adelante" className="space-y-3">
          <h2 id="mas-adelante" className="titulo-seccion">
            Tus próximos partidos
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{respondidos.slice(0, MAX_TARJETAS).map(tarjeta)}</div>
        </section>
      )}

      {activos.length > 1 && (
        <Link
          to="/convocatorias"
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
        >
          Ver todos los partidos <ChevronRight size={18} aria-hidden />
        </Link>
      )}

      {sinPosiciones && (
        <div className="callout items-center">
          <p className="flex-1">
            <span className="font-semibold">Dinos en qué posición juegas.</span> Así los equipos salen parejos.
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link to="/perfil">Elegir posiciones</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
