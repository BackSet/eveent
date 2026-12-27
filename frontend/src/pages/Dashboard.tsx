import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Plus, UserRoundX } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useResponder } from "@/hooks/useResponder";
import api from "@/services/api";
import type { Convocatoria, UsuarioPosicionDto } from "@/types";
import { Button } from "@/components/ui/button";
import { DashboardSkeleton } from "@/components/ui/page-skeletons";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { FechasEspeciales } from "@/components/celebraciones/FechasEspeciales";
import { PagosPendientes } from "@/components/cuentas/PagosPendientes";
import { AvisosPendientes } from "@/components/reglas/AvisosPendientes";
import { VotacionesAbiertas } from "@/components/votacion/VotacionesAbiertas";
import { RetosPendientes } from "@/components/partido/RetosPendientes";
import { ProximoPartido } from "@/components/partido/ProximoPartido";
import { ListaPartidos, PartidoCard, puedeResponder } from "@/components/partido/PartidoCard";
import { compareConvocatorias, matchesQuickFilter } from "@/lib/convocatoriaList";
import { canCreateConvocatorias, filterConvocatoriasForUser } from "@/lib/permissions";
import { formatDateTime } from "@/lib/formatDate";
import { logError } from "@/lib/utils";

const MAX_PARTIDOS = 6;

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
  // El primero es el tuyo más cercano; los públicos de otras personas van en la lista.
  const proximo = activos.find((c) => c.miEstado || c.creadoPorId === user?.id) ?? activos[0];
  const resto = activos.filter((c) => c !== proximo);
  const sinContestar = (c: Convocatoria) => puedeResponder(c) && (!c.miEstado || c.miEstado === "PENDIENTE");
  // Lo que falta contestar siempre entra en la lista; el resto completa hasta el máximo.
  const visibles = new Set([...resto.filter(sinContestar), ...resto.filter((c) => !sinContestar(c))].slice(0, MAX_PARTIDOS));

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
    <div className="page-shell space-y-8">
      <PageHeader title={`${saludo()}, ${user?.nombre?.split(" ")[0] ?? ""}`} />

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

      <RetosPendientes onCambio={cargar} />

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

      <FechasEspeciales />

      <VotacionesAbiertas />

      {visibles.size > 0 && (
        <section aria-labelledby="mas-partidos" className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <h2 id="mas-partidos" className="titulo-seccion">
              Más partidos
            </h2>
            <Link
              to="/convocatorias"
              className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold underline-offset-4 hover:underline"
            >
              Ver todos
            </Link>
          </div>
          <ListaPartidos>{resto.filter((c) => visibles.has(c)).map(tarjeta)}</ListaPartidos>
        </section>
      )}

      {user?.cumpleanos === null && (
        <p className="text-sm text-muted-foreground">
          ¿Cuándo cumples años?{" "}
          <Link to="/perfil" className="font-semibold text-foreground underline underline-offset-4">
            Ponerlo en tu perfil
          </Link>
        </p>
      )}

      {sinPosiciones && (
        <p className="text-sm text-muted-foreground">
          ¿En qué posición juegas?{" "}
          <Link to="/perfil" className="font-semibold text-foreground underline underline-offset-4">
            Elegir posiciones
          </Link>
        </p>
      )}
    </div>
  );
}
