import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, LogIn, MapPin, User, Users, Vote } from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { Votacion } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import {
  getVotanteNombre,
  getVotanteToken,
  getVotoPublico,
  saveVotanteNombre,
  saveVotoPublico,
  setPendingInvite,
} from "@/lib/invite";
import { AuthShell } from "@/components/auth/AuthShell";
import { SeoHead } from "@/components/SeoHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/components/ui/toast";
import { VotacionOpciones, formatHorario } from "@/components/votacion/VotacionOpciones";
import { VotacionEstado } from "@/components/votacion/VotacionEstado";

/** Enlace público para votar el horario, con cuenta o solo con el nombre. */
export default function VotacionPublicaPage() {
  const { token = "" } = useParams();
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const path = `/v/${token}`;

  const [v, setV] = useState<Votacion | null>(null);
  const [loadError, setLoadError] = useState("");
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [guardadas, setGuardadas] = useState<number[]>([]);
  const [nombre, setNombre] = useState(getVotanteNombre);
  const [nombreError, setNombreError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api
      .get<Votacion>(`/api/votaciones/publica/${encodeURIComponent(token)}`)
      .then(({ data }) => {
        setV(data);
        const mias = isAuthenticated ? data.misOpciones : getVotoPublico(token);
        setSeleccion(mias);
        setGuardadas(mias);
      })
      .catch((err) => setLoadError(getApiErrorMessage(err) || "No pudimos abrir esta votación."));
  }, [token, isAuthenticated]);

  useEffect(load, [load]);

  useEffect(() => {
    if (isAuthenticated && user?.perfilCompleto === false) {
      setPendingInvite(path);
      navigate("/completar-perfil", { replace: true });
    }
  }, [isAuthenticated, user?.perfilCompleto, navigate, path]);

  async function votar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!isAuthenticated) {
      const n = nombre.trim();
      if (n.length < 2) return setNombreError("Escribe tu nombre (al menos 2 letras).");
      setNombreError(null);
    }
    setBusy(true);
    try {
      const { data } = await api.post<Votacion>(`/api/votaciones/publica/${encodeURIComponent(token)}/voto`, {
        nombre: isAuthenticated ? user?.nombre || "Usuario" : nombre.trim(),
        votanteToken: getVotanteToken(),
        opcionIds: seleccion,
      });
      setV(data);
      setGuardadas(seleccion);
      if (!isAuthenticated) {
        saveVotanteNombre(nombre.trim());
        saveVotoPublico(token, seleccion);
      }
      toast.success(seleccion.length ? "¡Voto guardado!" : "Voto retirado");
    } catch (err) {
      setError(getApiErrorMessage(err) || "No pudimos guardar tu voto.");
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <AuthShell>
        <SeoHead title="Votación" noindex canonicalPath={path} />
        <div className="space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto text-warning" size={32} aria-hidden />
          <h1 className="text-xl font-bold text-foreground">No encontramos esta votación</h1>
          <p className="text-sm text-muted-foreground">{loadError}</p>
          <Button asChild variant="outline">
            <Link to={isAuthenticated ? "/dashboard" : "/login"}>{isAuthenticated ? "Ir al inicio" : "Iniciar sesión"}</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!v) {
    return (
      <AuthShell>
        <div className="space-y-4" aria-busy="true" aria-label="Cargando votación">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      </AuthShell>
    );
  }

  const abierta = v.puedeVotar;
  const elegida = v.opciones.find((o) => o.id === v.opcionGanadoraId);
  const cambios = seleccion.length !== guardadas.length || seleccion.some((x) => !guardadas.includes(x));

  return (
    <AuthShell>
      <SeoHead title={v.titulo} noindex canonicalPath={path} />
      <form onSubmit={votar} noValidate className="space-y-5">
        <header className="space-y-2">
          <p className="text-xs font-medium text-primary">
            {v.creadoPorNombre} pregunta · {v.deporteNombre}
          </p>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">{v.titulo}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <VotacionEstado votacion={v} />
            <span className="inline-flex items-center gap-1"><Users size={14} aria-hidden /> {v.grupoNombre}</span>
            {v.lugar && <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden /> {v.lugar}</span>}
          </div>
        </header>

        {v.estado === "RESUELTA" && elegida && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
            <CheckCircle2 className="mt-0.5 shrink-0 text-success" size={22} aria-hidden />
            <div className="space-y-2 text-sm">
              <p className="text-foreground">
                Se juega el <strong>{formatHorario(elegida.fechaHora).day.toLowerCase()} a las {formatHorario(elegida.fechaHora).time}</strong>.
                {guardadas.includes(elegida.id) && " Votaste ese horario, así que ya tienes plaza."}
              </p>
              {isAuthenticated && v.convocatoriaId && (
                <Button asChild size="sm"><Link to={`/convocatorias/${v.convocatoriaId}`}>Ver el partido</Link></Button>
              )}
            </div>
          </div>
        )}
        {v.estado === "PENDIENTE_DECISION" && (
          <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
            La votación terminó: {v.creadoPorNombre} elegirá el horario.
          </p>
        )}
        {v.estado === "CANCELADA" && (
          <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">Esta votación se canceló.</p>
        )}

        {abierta && <p className="text-sm text-muted-foreground">Marca <strong className="text-foreground">todos</strong> los horarios que te sirven.</p>}
        <VotacionOpciones
          opciones={v.opciones}
          seleccion={seleccion}
          editable={abierta}
          onToggle={(oid) => setSeleccion((s) => (s.includes(oid) ? s.filter((x) => x !== oid) : [...s, oid]))}
          ganadoraIds={v.ganadoraIds}
          elegidaId={v.opcionGanadoraId}
        />

        {abierta && (
          <div className="space-y-3">
            {isAuthenticated ? (
              <p className="text-xs text-muted-foreground">Votas como <strong className="text-foreground">{user?.nombre}</strong>.</p>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="voto-nombre" className="text-sm font-medium text-foreground">Tu nombre</label>
                <div className="relative">
                  <User size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="voto-nombre"
                    autoComplete="name"
                    maxLength={100}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-invalid={!!nombreError}
                    className="h-11 pl-9"
                    placeholder="Para que el grupo sepa quién eres"
                  />
                </div>
                <FieldError message={nombreError} />
              </div>
            )}
            {error && (
              <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
            )}
            <Button type="submit" className="h-12 w-full text-base" disabled={busy || !cambios}>
              {busy ? <Spinner size="sm" /> : <Vote size={18} aria-hidden />}
              {guardadas.length ? (seleccion.length ? "Actualizar mi voto" : "Retirar mi voto") : "Votar"}
            </Button>
            {!isAuthenticated && (
              <p className="text-center text-xs text-muted-foreground">
                Puedes cambiar tu voto desde este dispositivo mientras siga abierta.{" "}
                <button
                  type="button"
                  onClick={() => {
                    setPendingInvite(path);
                    navigate("/login", { state: { from: path, mode: "login" } });
                  }}
                  className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline"
                >
                  <LogIn size={12} aria-hidden /> Votar con mi cuenta
                </button>
              </p>
            )}
          </div>
        )}
      </form>
    </AuthShell>
  );
}
