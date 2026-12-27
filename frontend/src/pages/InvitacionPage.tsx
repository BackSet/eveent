import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CalendarPlus, Check, CheckCircle2, HandCoins, Hourglass, MapPin, X } from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { AceptarInvitacionResult, InvitacionPublica, InvitadoExternoResult } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import {
  deadlineCountdown,
  downloadIcs,
  getGuestPlaza,
  getVotanteNombre,
  inviteUrl,
  removeGuestPlaza,
  saveGuestPlaza,
  saveVotanteNombre,
  setPendingInvite,
  type GuestPlaza,
} from "@/lib/invite";
import { AuthShell } from "@/components/auth/AuthShell";
import { SeoHead } from "@/components/SeoHead";
import { ElegirGrupo } from "@/components/partido/ElegirGrupo";
import { CampoTexto } from "@/components/crear/campos";
import { AvisosLista } from "@/components/reglas/AvisosLista";
import { ReglasLista } from "@/components/reglas/ReglasLista";
import { Cancha } from "@/components/partido/Cancha";
import { CupoMeter } from "@/components/partido/CupoMeter";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { DeporteIcon } from "@/components/ui/page-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDinero } from "@/lib/dinero";
import { formatDiaLargo, formatTime } from "@/lib/formatDate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { horaLlegada, resumenTexto } from "@/lib/reglas";
import { cn } from "@/lib/utils";

const ESTADO_MENSAJE: Record<string, { title: string; text: string }> = {
  CERRADA: { title: "Las confirmaciones están cerradas", text: "Ya pasó la fecha para apuntarse." },
  CANCELADA: { title: "Este partido se canceló", text: "Quien organiza lo canceló." },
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
  const [miGrupo, setMiGrupo] = useState<number | null>(null);
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [nombre, setNombre] = useState(getVotanteNombre);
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
        nombre: plaza?.nombre || nombre.trim(),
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
      toast.success(data.estado === "LISTA_ESPERA" ? "Estás en lista de espera" : "Vas al partido");
    } catch (err) {
      setActionError(getApiErrorMessage(err) || "No pudimos confirmar tu asistencia.");
    } finally {
      setBusy(false);
    }
  }

  async function aceptarReto(grupoId: number) {
    setBusy(true);
    setActionError("");
    try {
      await api.post(`/api/invitaciones/${encodeURIComponent(token)}/reto/${grupoId}`);
      toast.success("Tu grupo juega este partido", "Ya les aparece para que respondan.");
      navigate(`/convocatorias/${inv!.convocatoriaId}`, { replace: true });
    } catch (err) {
      setActionError(getApiErrorMessage(err) || "No pudimos aceptar el partido.");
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
      saveVotanteNombre(saved.nombre);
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
      title: "Dejar tu plaza",
      description: "Tu sitio queda libre para otra persona.",
      confirmLabel: "No voy",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post(
        `/api/invitaciones/${encodeURIComponent(token)}/invitado/${plaza.asistenciaId}/cancelar`,
        { codigo: plaza.codigo }
      );
      toast.success("Avisamos que no vas", "Gracias por avisar.");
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
      descripcion: resumenTexto(inv, inv.fechaHora),
      url: inviteUrl(token),
    });
  }

  // ── Render ──────────────────────────────────────────────────────────

  if (loadError) {
    return (
      <AuthShell>
        <SeoHead title="Invitación" noindex canonicalPath={path} />
        <EmptyState
          title="No encontramos esta invitación"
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

  if (!inv) {
    return (
      <AuthShell>
        <div className="space-y-4" aria-busy="true" aria-label="Cargando invitación">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-44 w-full rounded-lg" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </AuthShell>
    );
  }

  const countdown = deadlineCountdown(inv.fechaLimiteInscripcion);
  const bloqueo = ESTADO_MENSAJE[inv.estado];
  const completa = inv.estado === "COMPLETA";
  const puedeResponder = inv.estado === "VALIDA" || (completa && inv.listaEspera);
  const ventajaCuenta = inv.grupoNombre
    ? inv.unionDirecta
      ? `Entras al grupo ${inv.grupoNombre} y te enteras de sus próximos partidos.`
      : `Pedimos que te sumen al grupo ${inv.grupoNombre} para sus próximos partidos.`
    : inv.buscaRival
      ? "Aceptas el partido con tu grupo y cada quien confirma desde la app."
      : "Confirmas con un toque y ves quién más va.";
  const llegada = horaLlegada(inv.fechaHora, inv.minutosAntes);
  const nombreCorto = plaza?.nombre.split(" ")[0];

  const antesDeIr = (inv.reglas.length > 0 || inv.avisos.length > 0) && (
    <section aria-labelledby={`${ids}-antes`} className="space-y-3">
      <h2 id={`${ids}-antes`} className="titulo-seccion">
        Antes de ir
      </h2>
      <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
        {inv.avisos.length > 0 && <AvisosLista avisos={inv.avisos} />}
        {inv.reglas.length > 0 && <ReglasLista reglas={inv.reglas} fechaHora={inv.fechaHora} />}
      </div>
    </section>
  );
  const aceptaReglas = inv.reglas.length > 0 && (
    <p className="text-center text-sm text-muted-foreground">Al apuntarte aceptas las reglas de este partido.</p>
  );

  const tarjeta = (
    <Cancha aria-labelledby={`${ids}-titulo`} className="p-5">
      <p className="text-sm font-semibold">{inv.invitadoPorNombre} te invita</p>
      <p className="marcador mt-3 text-[3.25rem] leading-none">{inv.fechaHora ? formatTime(inv.fechaHora) : "--:--"}</p>
      <p className="mt-2 font-semibold">{formatDiaLargo(inv.fechaHora)}</p>
      {llegada && <p className="mt-1 text-sm font-semibold">Llega a las {llegada}</p>}
      <h1 id={`${ids}-titulo`} className="mt-4 break-words font-display text-2xl font-extrabold leading-tight">
        {inv.titulo}
      </h1>
      {!!inv.gruposEquipo?.length && (
        <p className="mt-1 break-words font-semibold">
          {inv.gruposEquipo.length > 1 ? inv.gruposEquipo.join(" contra ") : `${inv.gruposEquipo[0]} busca rival`}
        </p>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {inv.deporteNombre && (
          <li className="flex items-center gap-1.5">
            <DeporteIcon nombre={inv.deporteNombre} className="text-current" /> {inv.deporteNombre}
          </li>
        )}
        {inv.lugar && (
          <li>
            <a
              className="flex items-center gap-1.5 rounded-sm underline underline-offset-4"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(inv.lugar)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MapPin size={16} aria-hidden /> {inv.lugar}
            </a>
          </li>
        )}
      </ul>
      <CupoMeter confirmados={inv.confirmados} cupoMaximo={inv.cupoMaximo} sobreCancha className="mt-5" />
      {!!inv.cuota && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold">
          <HandCoins size={16} aria-hidden /> Cada persona paga {formatDinero(inv.cuota)}
        </p>
      )}
      {countdown && (
        <p className="mt-3 flex items-center gap-1.5 text-sm">
          <Hourglass size={16} aria-hidden /> {countdown}
        </p>
      )}
      {inv.descripcion && <p className="mt-4 whitespace-pre-line break-words text-sm">{inv.descripcion}</p>}
    </Cancha>
  );

  const calendario = (
    <Button type="button" variant="outline" onClick={addToCalendar} disabled={!inv.fechaHora}>
      <CalendarPlus aria-hidden /> Al calendario
    </Button>
  );

  // Invitado sin cuenta ya apuntado en este dispositivo.
  if (plaza && !isAuthenticated) {
    const enEspera = plaza.estado === "LISTA_ESPERA";
    return (
      <AuthShell>
        <SeoHead title={inv.titulo} noindex canonicalPath={path} />
        <div className="space-y-4">
          <div role="status" className={cn("callout", enEspera ? "tone-info" : "tone-success")}>
            <CheckCircle2 size={20} className="callout-icon" aria-hidden />
            <p>
              <strong>{enEspera ? `Estás en lista de espera, ${nombreCorto}.` : `Vas al partido, ${nombreCorto}.`}</strong>{" "}
              {enEspera ? "Si alguien se baja, entras tú." : `${inv.invitadoPorNombre} ya te ve en la lista.`}
            </p>
          </div>
          {tarjeta}
          {antesDeIr}
          <div className="grid grid-cols-2 gap-2 [&>*]:px-3">
            {calendario}
            <Button type="button" variant="outline" onClick={cancelarPlaza} disabled={busy}>
              <X aria-hidden /> Ya no voy
            </Button>
          </div>
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div>
              <p className="font-semibold">¿Juegas seguido?</p>
              <p className="text-sm text-muted-foreground">Con una cuenta: {ventajaCuenta.charAt(0).toLowerCase() + ventajaCuenta.slice(1)}</p>
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={() => goToAuth("register")}>
              Crear cuenta
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  // Usuario con cuenta que acaba de confirmar o ya estaba confirmado.
  if (isAuthenticated && (accepted || inv.yaConfirmado)) {
    const enEspera = accepted?.estado === "LISTA_ESPERA";
    return (
      <AuthShell>
        <SeoHead title={inv.titulo} noindex canonicalPath={path} />
        <div className="space-y-4">
          <div role="status" className={cn("callout", enEspera ? "tone-info" : "tone-success")}>
            <CheckCircle2 size={20} className="callout-icon" aria-hidden />
            <p>
              <strong>{enEspera ? "Estás en lista de espera." : "Vas al partido."}</strong>
              {accepted?.grupo === "UNIDO" && ` Ya estás en el grupo ${accepted.grupoNombre}.`}
              {accepted?.grupo === "SOLICITUD_ENVIADA" && ` Pedimos que te sumen al grupo ${accepted.grupoNombre}.`}
            </p>
          </div>
          {tarjeta}
          {antesDeIr}
          <div className="grid grid-cols-2 gap-2 [&>*]:px-3">
            <Button asChild>
              <Link to={`/convocatorias/${inv.convocatoriaId}`}>Ver el partido</Link>
            </Button>
            {calendario}
          </div>
        </div>
      </AuthShell>
    );
  }

  const textoVoy = completa ? "Entrar en espera" : "Voy";
  const misGrupos = inv.puedoAceptarCon ?? [];
  const conGrupo = misGrupos.find((g) => g.id === miGrupo) ?? misGrupos[0];

  return (
    <AuthShell>
      <SeoHead title={inv.titulo} noindex canonicalPath={path} />
      <div className="space-y-4">
        {tarjeta}
        {antesDeIr}

        {(bloqueo || completa) && (
          <p role="status" className="callout tone-warning">
            <span>
              <strong>{bloqueo ? `${bloqueo.title}.` : "El partido está completo."}</strong>{" "}
              {bloqueo ? bloqueo.text : inv.listaEspera ? "Si te apuntas, quedas en lista de espera." : "No quedan plazas."}
            </span>
          </p>
        )}

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {puedeResponder && aceptaReglas}

        {puedeResponder && isAuthenticated && (
          <>
            {inv.grupoNombre && !inv.yaMiembroGrupo && (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <Checkbox checked={joinGroup} onCheckedChange={(v) => setJoinGroup(v === true)} />
                <span>
                  <span className="block font-semibold">Entrar también al grupo {inv.grupoNombre}</span>
                  <span className="block text-muted-foreground">
                    {inv.unionDirecta ? "Te enteras de sus próximos partidos." : "Quien organiza tiene que aprobarlo."}
                  </span>
                </span>
              </label>
            )}
            {conGrupo && (
              <>
                <ElegirGrupo grupos={misGrupos} valor={conGrupo.id} onChange={setMiGrupo} />
                <Button type="button" size="lg" className="w-full" onClick={() => aceptarReto(conGrupo.id)} disabled={busy}>
                  {busy ? <Spinner /> : <Check aria-hidden />} <span className="truncate">Jugar con {conGrupo.nombre}</span>
                </Button>
              </>
            )}
            {inv.buscaRival && !conGrupo && (
              <p className="text-sm">
                Para jugar contra ellos, abre este enlace con la cuenta de quien organiza tu grupo.{" "}
                <Link to="/mis-grupos" className="font-semibold underline underline-offset-4">
                  Crear un grupo
                </Link>
              </p>
            )}
            <Button type="button" size="lg" variant={inv.buscaRival ? "outline" : "default"} className="w-full" onClick={aceptar} disabled={busy}>
              {busy ? <Spinner /> : <Check aria-hidden />} {inv.buscaRival && !completa ? "Voy por mi cuenta" : textoVoy}
            </Button>
            <p className="text-center text-sm text-muted-foreground">Confirmas como {user?.nombre}.</p>
          </>
        )}

        {puedeResponder && !isAuthenticated && (
          <>
            {inv.permiteSinRegistro &&
              (showGuestForm ? (
                <form onSubmit={apuntarInvitado} noValidate className="space-y-4 rounded-lg border border-border bg-card p-4">
                  <CampoTexto id={`${ids}-nombre`} label="Tu nombre">
                    <Input
                      id={`${ids}-nombre`}
                      autoComplete="name"
                      autoFocus
                      maxLength={80}
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      aria-invalid={!!errors.nombre}
                      aria-describedby={errors.nombre ? `${ids}-nombre-err` : undefined}
                    />
                    <FieldError id={`${ids}-nombre-err`} message={errors.nombre} />
                  </CampoTexto>
                  <CampoTexto id={`${ids}-telefono`} label="Tu teléfono">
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
                    />
                    <p id={`${ids}-telefono-hint`} className="text-sm text-muted-foreground">
                      Solo lo ve {inv.invitadoPorNombre}, por si hay cambios.
                    </p>
                    <FieldError id={`${ids}-telefono-err`} message={errors.telefono} />
                  </CampoTexto>
                  <Button type="submit" size="lg" className="w-full" disabled={busy}>
                    {busy ? <Spinner /> : <Check aria-hidden />} {textoVoy}
                  </Button>
                </form>
              ) : (
                <Button type="button" size="lg" className="w-full" onClick={() => setShowGuestForm(true)}>
                  <Check aria-hidden /> {completa ? textoVoy : "Voy, sin crear cuenta"}
                </Button>
              ))}
            <div className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div>
                <p className="font-semibold">{inv.permiteSinRegistro ? "O con una cuenta" : "Necesitas una cuenta"}</p>
                <p className="text-sm text-muted-foreground">{ventajaCuenta}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 [&>*]:px-3">
                <Button type="button" variant={inv.permiteSinRegistro ? "outline" : "default"} onClick={() => goToAuth("register")}>
                  Crear cuenta
                </Button>
                <Button type="button" variant="outline" onClick={() => goToAuth("login")}>
                  Ya tengo
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </AuthShell>
  );
}
