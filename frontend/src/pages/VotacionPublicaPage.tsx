import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Vote } from "lucide-react";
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
import { CampoTexto } from "@/components/crear/campos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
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
      toast.success(seleccion.length ? "Voto guardado" : "Voto retirado");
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
        <EmptyState
          title="No encontramos esta votación"
          description={loadError}
          action={
            <Button asChild variant="outline">
              <Link to={isAuthenticated ? "/dashboard" : "/login"}>{isAuthenticated ? "Ir al inicio" : "Iniciar sesión"}</Link>
            </Button>
          }
        />
      </AuthShell>
    );
  }

  if (!v) {
    return (
      <AuthShell>
        <div className="space-y-4" aria-busy="true" aria-label="Cargando votación">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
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
          <p className="text-sm text-muted-foreground">{v.creadoPorNombre} pregunta</p>
          <h1 className="titulo-pagina">{v.titulo}</h1>
          <p className="text-muted-foreground">{[v.deporteNombre, v.lugar, v.grupoNombre].filter(Boolean).join(" · ")}</p>
          <VotacionEstado votacion={v} />
        </header>

        {v.estado === "RESUELTA" && elegida && (
          <div role="status" className="callout tone-success flex-wrap items-center">
            <p className="min-w-0 flex-1 basis-56">
              Se juega el{" "}
              <strong>
                {formatHorario(elegida.fechaHora).day.toLowerCase()}, {formatHorario(elegida.fechaHora).time}
              </strong>
              .{guardadas.includes(elegida.id) && " Votaste ese horario, así que ya tienes plaza."}
            </p>
            {isAuthenticated && v.convocatoriaId && (
              <Button asChild size="sm" variant="outline">
                <Link to={`/convocatorias/${v.convocatoriaId}`}>Ver el partido</Link>
              </Button>
            )}
          </div>
        )}
        {v.estado === "PENDIENTE_DECISION" && (
          <p className="callout">La votación terminó. Falta que {v.creadoPorNombre} elija el horario.</p>
        )}
        {v.estado === "CANCELADA" && <p className="callout">Esta votación se canceló.</p>}

        {abierta && <p className="font-semibold">Marca todos los horarios que te sirven</p>}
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
              <p className="text-sm text-muted-foreground">Votas como <strong className="text-foreground">{user?.nombre}</strong>.</p>
            ) : (
              <CampoTexto id="voto-nombre" label="Tu nombre">
                <Input
                  id="voto-nombre"
                  autoComplete="name"
                  maxLength={100}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  aria-invalid={!!nombreError}
                  placeholder="Para que el grupo sepa quién eres"
                />
                <FieldError message={nombreError} />
              </CampoTexto>
            )}
            {error && (
              <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy || !cambios}>
              {busy ? <Spinner size="sm" /> : <Vote size={18} aria-hidden />}
              {guardadas.length ? (seleccion.length ? "Guardar mi voto" : "Retirar mi voto") : "Votar"}
            </Button>
            {!isAuthenticated && (
              <p className="text-center text-sm text-muted-foreground">
                Puedes cambiar tu voto desde este dispositivo.{" "}
                <button
                  type="button"
                  onClick={() => {
                    setPendingInvite(path);
                    navigate("/login", { state: { from: path, mode: "login" } });
                  }}
                  className="font-semibold text-primary-text underline underline-offset-4"
                >
                  Votar con mi cuenta
                </button>
              </p>
            )}
          </div>
        )}
      </form>
    </AuthShell>
  );
}
