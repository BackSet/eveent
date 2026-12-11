import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarPlus,
  CalendarX2,
  CheckCircle2,
  Clock,
  Hourglass,
  LogIn,
  MapPin,
  Phone,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { AceptarInvitacionResult, InvitacionPublica, InvitadoExternoResult } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import {
  deadlineCountdown,
  downloadIcs,
  getGuestPlaza,
  inviteUrl,
  removeGuestPlaza,
  saveGuestPlaza,
  setPendingInvite,
  type GuestPlaza,
} from "@/lib/invite";
import { AuthShell } from "@/components/auth/AuthShell";
import { SeoHead } from "@/components/SeoHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

const LOCALE = "es-ES";

function formatEventDate(iso?: string | null) {
  if (!iso) return "Fecha por confirmar";
  const d = new Date(iso);
  const day = d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });
  const time = d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${time}`;
}

function formatShort(iso: string) {
  return new Date(iso).toLocaleString(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

const ESTADO_MENSAJE: Record<string, { title: string; text: string }> = {
  CERRADA: { title: "Las confirmaciones están cerradas", text: "Pasó la fecha límite para apuntarse a este partido." },
  CANCELADA: { title: "Este partido se canceló", text: "El organizador canceló la convocatoria." },
  CADUCADA: { title: "Este partido ya no admite confirmaciones", text: "Ya empezó o terminó." },
  NO_PUBLICADA: { title: "Todavía no está publicado", text: "Vuelve a abrir el enlace más tarde." },
  INACTIVA: { title: "Este enlace ya no está activo", text: "Pide un enlace nuevo a quien te invitó." },
};

export default function InvitacionPage() {
  const { token = "" } = useParams();
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const ids = useId();

  const [inv, setInv] = useState<InvitacionPublica | null>(null);
  const [loadError, setLoadError] = useState("");
  const [plaza, setPlaza] = useState<GuestPlaza | null>(() => getGuestPlaza(token));
  const [accepted, setAccepted] = useState<AceptarInvitacionResult | null>(null);
  const [joinGroup, setJoinGroup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [errors, setErrors] = useState<{ nombre?: string | null; telefono?: string | null }>({});

  const path = `/i/${token}`;

  const load = useCallback(() => {
    setLoadError("");
    api
      .get<InvitacionPublica>(`/api/invitaciones/${encodeURIComponent(token)}`)
      .then(({ data }) => setInv(data))
      .catch((err) => setLoadError(getApiErrorMessage(err) || "No pudimos abrir esta invitación."));
  }, [token]);

  useEffect(load, [load, isAuthenticated]);

  // Cuentas de Google a medio crear: completar perfil y volver aquí.
  useEffect(() => {
    if (isAuthenticated && user?.perfilCompleto === false) {
      setPendingInvite(path);
      navigate("/completar-perfil", { replace: true });
    }
  }, [isAuthenticated, user?.perfilCompleto, navigate, path]);

  function goToAuth(mode: "register" | "login") {
    setPendingInvite(path);
    navigate("/login", {
      state: {
        from: path,
        mode,
        invite: inv
          ? { titulo: inv.titulo, grupoNombre: inv.grupoNombre, unionDirecta: inv.unionDirecta }
          : undefined,
      },
    });
  }

  async function aceptar() {
    setBusy(true);
    setActionError("");
    try {
      const { data } = await api.post<AceptarInvitacionResult>(
        `/api/invitaciones/${encodeURIComponent(token)}/aceptar`,
        { unirseAlGrupo: joinGroup }
      );
      setAccepted(data);
      toast.success(data.estado === "LISTA_ESPERA" ? "Estás en lista de espera" : "¡Asistencia confirmada!");
    } catch (err) {
      setActionError(getApiErrorMessage(err) || "No pudimos confirmar tu asistencia.");
    } finally {
      setBusy(false);
    }
  }

  async function apuntarInvitado(e: FormEvent) {
    e.preventDefault();
    const next = {
      nombre: nombre.trim().length >= 2 ? null : "Escribe tu nombre (mínimo 2 caracteres).",
      telefono: /^[+0-9 ()-]{6,20}$/.test(telefono.trim()) ? null : "Escribe un teléfono válido.",
    };
    setErrors(next);
    if (next.nombre) return document.getElementById(`${ids}-nombre`)?.focus();
    if (next.telefono) return document.getElementById(`${ids}-telefono`)?.focus();

    setBusy(true);
    setActionError("");
    try {
      const { data } = await api.post<InvitadoExternoResult>(
        `/api/invitaciones/${encodeURIComponent(token)}/invitado`,
        { nombre: nombre.trim(), telefono: telefono.trim() }
      );
      const saved: GuestPlaza = {
        asistenciaId: data.asistenciaId,
        codigo: data.codigoCancelacion,
        nombre: nombre.trim(),
        estado: data.estado,
      };
      saveGuestPlaza(token, saved);
      setPlaza(saved);
      load();
    } catch (err) {
      setActionError(getApiErrorMessage(err) || "No pudimos apuntarte.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelarPlaza() {
    if (!plaza) return;
    const ok = await confirm({
      title: "¿Cancelar tu plaza?",
      description: "Dejarás tu sitio libre para otra persona.",
      confirmLabel: "Sí, cancelar",
      cancelLabel: "Mantener",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post(
        `/api/invitaciones/${encodeURIComponent(token)}/invitado/${plaza.asistenciaId}/cancelar`,
        { codigo: plaza.codigo }
      );
      toast.success("Plaza cancelada", "Gracias por avisar.");
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status !== 404) {
        toast.error("No se pudo cancelar", getApiErrorMessage(err));
        setBusy(false);
        return;
      }
    }
    removeGuestPlaza(token);
    setPlaza(null);
    setBusy(false);
    load();
  }

  function addToCalendar() {
    if (!inv?.fechaHora) return;
    downloadIcs({
      titulo: inv.titulo,
      fechaHora: inv.fechaHora,
      duracionMinutos: inv.duracionMinutos,
      lugar: inv.lugar,
      url: inviteUrl(token),
    });
  }

  // ── Render ──────────────────────────────────────────────────────────

  if (loadError) {
    return (
      <AuthShell>
        <SeoHead title="Invitación" noindex canonicalPath={path} />
        <div className="space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto text-warning" size={32} aria-hidden />
          <h1 className="text-xl font-bold text-foreground">No encontramos esta invitación</h1>
          <p className="text-sm text-muted-foreground">{loadError}</p>
          <Button asChild variant="outline">
            <Link to={isAuthenticated ? "/dashboard" : "/login"}>{isAuthenticated ? "Ir al inicio" : "Iniciar sesión"}</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!inv) {
    return (
      <AuthShell>
        <div className="space-y-4" aria-busy="true" aria-label="Cargando invitación">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </AuthShell>
    );
  }

  const cupoLibre = inv.cupoMaximo ? Math.max(0, inv.cupoMaximo - inv.confirmados) : null;
  const countdown = deadlineCountdown(inv.fechaLimiteInscripcion);
  const bloqueo = ESTADO_MENSAJE[inv.estado];
  const completa = inv.estado === "COMPLETA";
  const puedeResponder = inv.estado === "VALIDA" || (completa && inv.listaEspera);
  const grupoMsg = inv.grupoNombre
    ? inv.unionDirecta
      ? `Si te registras te unes al grupo «${inv.grupoNombre}» y te llegarán sus próximas convocatorias.`
      : `Si te registras, pediremos al organizador que te una al grupo «${inv.grupoNombre}» para sus próximas convocatorias.`
    : "Con una cuenta confirmas en un toque los próximos partidos y ves quién más va.";

  const eventCard = (
    <section
      aria-labelledby={`${ids}-titulo`}
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <div className="space-y-1 border-b border-border bg-primary/5 px-5 py-4">
        <p className="text-xs font-medium text-primary">
          {inv.invitadoPorNombre} te invita{inv.deporteNombre ? ` · ${inv.deporteNombre}` : ""}
        </p>
        <h1 id={`${ids}-titulo`} className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          {inv.titulo}
        </h1>
      </div>
      <ul className="space-y-2.5 px-5 py-4 text-sm">
        <li className="flex items-start gap-2.5">
          <Clock size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
          <span className="text-foreground">{formatEventDate(inv.fechaHora)}</span>
        </li>
        {inv.lugar && (
          <li className="flex items-start gap-2.5">
            <MapPin size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
            <a
              className="text-foreground underline-offset-2 hover:underline"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(inv.lugar)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {inv.lugar}
            </a>
          </li>
        )}
        <li className="flex items-start gap-2.5">
          <Users size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
          <span className="text-foreground">
            {inv.confirmados} confirmado{inv.confirmados === 1 ? "" : "s"}
            {inv.cupoMaximo ? (
              <span className="text-muted-foreground">
                {" "}· {cupoLibre === 0 ? "completo" : `quedan ${cupoLibre} plaza${cupoLibre === 1 ? "" : "s"}`}
              </span>
            ) : null}
          </span>
        </li>
        {inv.fechaLimiteInscripcion && (
          <li className="flex items-start gap-2.5">
            <Hourglass size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
            <span className="text-foreground">
              Confirma antes del {formatShort(inv.fechaLimiteInscripcion)}
              {countdown && (
                <span className="ml-2 inline-flex rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                  {countdown}
                </span>
              )}
            </span>
          </li>
        )}
      </ul>
      {inv.descripcion && (
        <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">{inv.descripcion}</p>
      )}
    </section>
  );

  // Invitado sin cuenta ya apuntado en este dispositivo.
  if (plaza && !isAuthenticated) {
    const enEspera = plaza.estado === "LISTA_ESPERA";
    return (
      <AuthShell>
        <SeoHead title={inv.titulo} noindex canonicalPath={path} />
        <div className="space-y-5">
          <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
            <CheckCircle2 className="mt-0.5 shrink-0 text-success" size={22} aria-hidden />
            <div>
              <p className="font-semibold text-foreground">
                {enEspera ? `Estás en lista de espera, ${plaza.nombre.split(" ")[0]}` : `¡Estás dentro, ${plaza.nombre.split(" ")[0]}!`}
              </p>
              <p className="text-sm text-muted-foreground">
                {enEspera
                  ? "Si se libera una plaza, entras automáticamente."
                  : `${inv.invitadoPorNombre} ya te ve en la lista.`}
              </p>
            </div>
          </div>
          {eventCard}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-11" onClick={addToCalendar} disabled={!inv.fechaHora}>
              <CalendarPlus size={16} aria-hidden /> Añadir al calendario
            </Button>
            <Button type="button" variant="ghost" className="h-11 text-destructive hover:text-destructive" onClick={cancelarPlaza} disabled={busy}>
              <CalendarX2 size={16} aria-hidden /> No puedo ir
            </Button>
          </div>
          <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <p className="text-sm font-semibold text-foreground">¿Te gustaría jugar más seguido?</p>
            <p className="text-sm text-muted-foreground">{grupoMsg}</p>
            <Button type="button" className="h-11 w-full" onClick={() => goToAuth("register")}>
              <UserPlus size={16} aria-hidden /> Crear mi cuenta
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  // Usuario con cuenta que acaba de confirmar o ya estaba confirmado.
  if (isAuthenticated && (accepted || inv.yaConfirmado)) {
    const enEspera = accepted?.estado === "LISTA_ESPERA";
    const grupoTexto =
      accepted?.grupo === "UNIDO"
        ? `Ahora eres parte de «${accepted.grupoNombre}». Te llegarán sus próximas convocatorias.`
        : accepted?.grupo === "SOLICITUD_ENVIADA"
          ? `Pedimos al organizador que te una a «${accepted.grupoNombre}». Te avisaremos al aprobarlo.`
          : null;
    return (
      <AuthShell>
        <SeoHead title={inv.titulo} noindex canonicalPath={path} />
        <div className="space-y-5">
          <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
            <CheckCircle2 className="mt-0.5 shrink-0 text-success" size={22} aria-hidden />
            <div>
              <p className="font-semibold text-foreground">
                {enEspera ? "Estás en lista de espera" : accepted ? "¡Asistencia confirmada!" : "Ya estás apuntado a este partido"}
              </p>
              {grupoTexto && <p className="text-sm text-muted-foreground">{grupoTexto}</p>}
            </div>
          </div>
          {eventCard}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild className="h-11">
              <Link to={`/convocatorias/${inv.convocatoriaId}`}>Ver el partido</Link>
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={addToCalendar} disabled={!inv.fechaHora}>
              <CalendarPlus size={16} aria-hidden /> Añadir al calendario
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <SeoHead title={inv.titulo} noindex canonicalPath={path} />
      <div className="space-y-5">
        {eventCard}

        {bloqueo ? (
          <div role="status" className="space-y-1 rounded-xl border border-warning/40 bg-warning/10 p-4">
            <p className="font-semibold text-foreground">{bloqueo.title}</p>
            <p className="text-sm text-muted-foreground">{bloqueo.text}</p>
          </div>
        ) : completa && !inv.listaEspera ? (
          <div role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-4">
            <p className="font-semibold text-foreground">El partido está completo</p>
            <p className="text-sm text-muted-foreground">No quedan plazas libres.</p>
          </div>
        ) : completa ? (
          <p role="status" className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
            El partido está completo: si te apuntas, entras en <strong className="text-foreground">lista de espera</strong>.
          </p>
        ) : null}

        {actionError && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {actionError}
          </p>
        )}

        {puedeResponder && isAuthenticated && (
          <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
            <p className="text-sm text-muted-foreground">
              Vas a confirmar como <strong className="text-foreground">{user?.nombre}</strong>.
            </p>
            {inv.grupoNombre && !inv.yaMiembroGrupo && (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                <input
                  type="checkbox"
                  checked={joinGroup}
                  onChange={(e) => setJoinGroup(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                />
                <span className="text-sm">
                  <span className="font-medium text-foreground">Unirme al grupo «{inv.grupoNombre}»</span>
                  <span className="block text-muted-foreground">
                    {inv.unionDirecta
                      ? "Recibirás sus próximas convocatorias."
                      : "El organizador recibirá tu solicitud."}
                  </span>
                </span>
              </label>
            )}
            <Button type="button" className="h-12 w-full text-base" onClick={aceptar} disabled={busy}>
              {busy ? <Spinner size="sm" /> : <CheckCircle2 size={18} aria-hidden />}
              {completa ? "Apuntarme a la lista de espera" : "Confirmar asistencia"}
            </Button>
          </div>
        )}

        {puedeResponder && !isAuthenticated && (
          <div className="space-y-3">
            <div className="space-y-3 rounded-xl border border-primary/40 bg-card p-5 shadow-sm">
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Crear cuenta y unirme</p>
                <p className="text-sm text-muted-foreground">{grupoMsg}</p>
              </div>
              <Button type="button" className="h-11 w-full" onClick={() => goToAuth("register")}>
                <UserPlus size={16} aria-hidden /> Crear cuenta gratis
              </Button>
              <button
                type="button"
                onClick={() => goToAuth("login")}
                className="flex w-full items-center justify-center gap-1.5 py-1 text-sm font-medium text-primary hover:underline"
              >
                <LogIn size={14} aria-hidden /> Ya tengo cuenta
              </button>
            </div>

            {inv.permiteSinRegistro && (
              <div className="rounded-xl border border-border bg-card shadow-sm">
                {!showGuestForm ? (
                  <button
                    type="button"
                    onClick={() => setShowGuestForm(true)}
                    aria-expanded={false}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-3 text-left"
                  >
                    <span>
                      <span className="block font-semibold text-foreground">Solo esta vez, sin registrarme</span>
                      <span className="block text-sm text-muted-foreground">Solo te pedimos nombre y teléfono.</span>
                    </span>
                    <span aria-hidden className="text-muted-foreground">›</span>
                  </button>
                ) : (
                  <form onSubmit={apuntarInvitado} noValidate className="space-y-4 p-5">
                    <p className="font-semibold text-foreground">Solo esta vez, sin registrarme</p>
                    <div className="space-y-1.5">
                      <label htmlFor={`${ids}-nombre`} className="text-sm font-medium text-foreground">
                        Tu nombre
                      </label>
                      <div className="relative">
                        <User size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id={`${ids}-nombre`}
                          autoComplete="name"
                          autoFocus
                          maxLength={80}
                          value={nombre}
                          onChange={(e) => setNombre(e.target.value)}
                          aria-invalid={!!errors.nombre}
                          aria-describedby={errors.nombre ? `${ids}-nombre-err` : undefined}
                          className={cn("pl-9", errors.nombre && "border-destructive")}
                        />
                      </div>
                      <FieldError id={`${ids}-nombre-err`} message={errors.nombre} />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor={`${ids}-telefono`} className="text-sm font-medium text-foreground">
                        Teléfono
                      </label>
                      <div className="relative">
                        <Phone size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id={`${ids}-telefono`}
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          maxLength={20}
                          value={telefono}
                          onChange={(e) => setTelefono(e.target.value)}
                          aria-invalid={!!errors.telefono}
                          aria-describedby={`${ids}-telefono-hint${errors.telefono ? ` ${ids}-telefono-err` : ""}`}
                          className={cn("pl-9", errors.telefono && "border-destructive")}
                        />
                      </div>
                      <p id={`${ids}-telefono-hint`} className="text-xs text-muted-foreground">
                        Solo lo verá {inv.invitadoPorNombre} por si necesita avisarte.
                      </p>
                      <FieldError id={`${ids}-telefono-err`} message={errors.telefono} />
                    </div>
                    <Button type="submit" className="h-11 w-full" disabled={busy}>
                      {busy ? <Spinner size="sm" /> : <CheckCircle2 size={16} aria-hidden />}
                      {completa ? "Apuntarme a la lista de espera" : "Confirmar que voy"}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AuthShell>
  );
}
