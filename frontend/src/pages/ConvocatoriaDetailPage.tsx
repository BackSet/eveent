import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { Pencil, Send, ShieldAlert, Timer, UserPlus, Zap } from "lucide-react";
import api from "@/services/api";
import type { Asistencia, BandoConvocatoria, Convocatoria, InformacionPartido, PosicionesDeporte, UsuarioPosicionDto } from "@/types";
import { Button } from "@/components/ui/button";
import { ConvocatoriaDetailSkeleton } from "@/components/ui/page-skeletons";
import { ConvocatoriaEstadoCell } from "@/components/ui/entity-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { SeoHead } from "@/components/SeoHead";
import { BandoDialog } from "@/components/partido/BandoDialog";
import { Cancha } from "@/components/partido/Cancha";
import { CupoMeter } from "@/components/partido/CupoMeter";
import { EquiposPanel } from "@/components/partido/EquiposPanel";
import { InvitadoDialog } from "@/components/partido/InvitadoDialog";
import { JugadoresPanel } from "@/components/partido/JugadoresPanel";
import { MisPosicionesDialog } from "@/components/partido/MisPosicionesDialog";
import { PartidoDetalles } from "@/components/partido/PartidoDetalles";
import { PartidoMenu } from "@/components/partido/PartidoMenu";
import { RivalPanel } from "@/components/partido/RivalPanel";
import { RsvpButtons, type Respuesta } from "@/components/partido/RsvpButtons";
import { AceptarReglasDialog } from "@/components/reglas/AceptarReglasDialog";
import { AntesDeIr } from "@/components/reglas/AntesDeIr";
import { CuentaDelPartido } from "@/components/cuentas/CuentaDelPartido";
import { useAuth } from "@/hooks/useAuth";
import { useConvocatoriaCapabilities } from "@/hooks/useConvocatoriaCapabilities";
import { usePartidoAcciones } from "@/hooks/usePartidoAcciones";
import { getApiErrorMessage } from "@/lib/constants";
import { MENSAJE_BORRADOR_FECHA_PASADA, puedePublicarBorrador } from "@/lib/convocatoriaDraft";
import { lugarPartido } from "@/lib/convocatoriaList";
import { isEventScheduleInPast } from "@/lib/convocatoriaSchedule";
import { formatDateTime, formatDia, formatDiaLargo, formatTime } from "@/lib/formatDate";
import { deadlineCountdown } from "@/lib/invite";
import { enfrentamiento, plazasTotales } from "@/lib/quienJuega";
import { horaLlegada } from "@/lib/reglas";
import { logError } from "@/lib/utils";

const InviteDialog = lazy(() => import("@/components/convocatoria/InviteDialog"));

/** Por qué no puede apuntarse, en palabras de quien lo lee. */
function motivoSinAcceso(conv: Convocatoria): string {
  if (conv.tipoInvitacion === "ABIERTA") return "No puedes apuntarte a este partido.";
  if (conv.tipoInvitacion === "GRUPO") return `Este partido es solo para ${conv.grupoNombre ? `el grupo ${conv.grupoNombre}` : "los grupos que juegan"}.`;
  return "Este partido es solo para quien reciba invitación.";
}

export default function ConvocatoriaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [conv, setConv] = useState<Convocatoria | null>(null);
  const [asistencias, setAsistencias] = useState<Asistencia[]>([]);
  const [bandos, setBandos] = useState<BandoConvocatoria[]>([]);
  const [misPosiciones, setMisPosiciones] = useState<UsuarioPosicionDto[]>([]);
  const [posiciones, setPosiciones] = useState<PosicionesDeporte[]>([]);
  const [info, setInfo] = useState<InformacionPartido | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ mensaje: string; restringido: boolean } | null>(null);

  const [respondiendo, setRespondiendo] = useState<Respuesta | null>(null);
  // Recién creado y privado: lo siguiente es mandar el enlace.
  const reciente = (useLocation().state as { invitar?: boolean } | null)?.invitar;
  const [invitarAbierto, setInvitarAbierto] = useState(!!reciente);
  const [posicionesAbierto, setPosicionesAbierto] = useState(false);
  const [reglasAbierto, setReglasAbierto] = useState(false);
  const [invitadoDialog, setInvitadoDialog] = useState<{ abierto: boolean; invitado: Asistencia | null }>({ abierto: false, invitado: null });
  const [bandoDialog, setBandoDialog] = useState<{ abierto: boolean; bando: BandoConvocatoria | null }>({ abierto: false, bando: null });

  const montado = useRef(true);
  const userId = user?.id;

  const cargar = useCallback(async () => {
    if (!userId) return;
    try {
      const { data: partido } = await api.get<Convocatoria>(`/api/convocatorias/${id}`);
      const [asis, equipos, mias, delDeporte, antesDeIr] = await Promise.all([
        api.get<Asistencia[]>(`/api/convocatorias/${id}/asistencias`),
        api.get<BandoConvocatoria[]>(`/api/convocatorias/${id}/bandos`),
        api.get<UsuarioPosicionDto[]>("/api/usuarios/me/posiciones"),
        partido.deporteId
          ? api.get<PosicionesDeporte[]>(`/api/deportes/${partido.deporteId}/posiciones`).catch(() => ({ data: [] }))
          : { data: [] },
        api.get<InformacionPartido>(`/api/convocatorias/${id}/informacion`).catch(() => ({ data: null })),
      ]);
      if (!montado.current) return;
      setConv(partido);
      setAsistencias(asis.data);
      setBandos(equipos.data);
      setMisPosiciones(mias.data ?? []);
      setPosiciones(delDeporte.data);
      setInfo(antesDeIr.data);
      setError(null);
    } catch (err) {
      logError("Error al cargar el partido", err);
      if (!montado.current) return;
      const status = (err as { response?: { status?: number } })?.response?.status;
      setError({ mensaje: getApiErrorMessage(err), restringido: status === 403 });
    } finally {
      if (montado.current) setLoading(false);
    }
  }, [id, userId]);

  useEffect(() => {
    montado.current = true;
    void cargar();
    return () => {
      montado.current = false;
    };
  }, [cargar]);

  const acciones = usePartidoAcciones({ onCambio: cargar, onEliminado: () => navigate("/convocatorias") });
  const caps = useConvocatoriaCapabilities(conv);

  const miAsistencia = asistencias.find((a) => a.usuarioId === userId);
  const suspendido = !!user?.fechaFinSuspension && new Date(user.fechaFinSuspension).getTime() > Date.now();
  const soloLectura = useMemo(() => {
    if (!conv) return false;
    if (["EN_PROGRESO", "FINALIZADA", "CANCELADA"].includes(conv.estado)) return true;
    return conv.fechaEventoPasada === true || isEventScheduleInPast(conv.fechaHora);
  }, [conv]);

  async function guardarRespuesta(estado: Respuesta) {
    setRespondiendo(estado);
    try {
      const { data } = miAsistencia
        ? await api.put<Asistencia>(`/api/asistencias/${miAsistencia.id}`, { estado })
        : await api.post<Asistencia>(`/api/convocatorias/${id}/asistencias`, { convocatoriaId: Number(id), estado });
      await cargar();
      if (data.estado === "LISTA_ESPERA") toast.info("Estás en lista de espera", "Si alguien se baja, entras tú.");
      else if (data.estado === "ASISTIRE") toast.success("Vas al partido");
      else toast.info("Avisamos que no vas");
    } catch (err) {
      logError("Error al responder", err);
      toast.error("No se guardó tu respuesta", getApiErrorMessage(err));
    } finally {
      setRespondiendo(null);
    }
  }

  function responder(estado: Respuesta) {
    if (estado === "ASISTIRE" && info?.pendiente) setReglasAbierto(true);
    else confirmar(estado);
  }

  async function aceptarReglas() {
    // Si falla, el partido sigue apareciendo con avisos sin leer; no impide apuntarse.
    await api.post(`/api/convocatorias/${id}/enterado`, { hasta: info?.ultimoCambio }).catch((err) => logError("Error al marcar como leído", err));
    confirmar("ASISTIRE");
  }

  function confirmar(estado: Respuesta) {
    const sinPosiciones = posiciones.length > 0 && !misPosiciones.some((p) => p.deporteId === conv?.deporteId);
    if (estado === "ASISTIRE" && sinPosiciones) setPosicionesAbierto(true);
    else void guardarRespuesta(estado);
  }

  // En el teléfono, la respuesta queda fija abajo cuando la de la cabecera sale de la pantalla.
  const [respuestaVisible, setRespuestaVisible] = useState(true);
  const observador = useRef<IntersectionObserver | null>(null);
  const respuestaRef = useCallback((nodo: HTMLDivElement | null) => {
    observador.current?.disconnect();
    if (!nodo) return;
    observador.current = new IntersectionObserver(([entrada]) => setRespuestaVisible(entrada.isIntersecting));
    observador.current.observe(nodo);
  }, []);

  if (loading) return <ConvocatoriaDetailSkeleton />;

  if (!conv) {
    return (
      <div className="page-shell">
        <EmptyState
          title={error?.restringido ? "No puedes ver este partido" : "No encontramos este partido"}
          description={
            error?.restringido
              ? "Es solo para un grupo o para quien recibió invitación. Pide a quien organiza que te invite."
              : error?.mensaje ?? "Puede que lo hayan eliminado."
          }
          action={
            <Button asChild variant="outline">
              <Link to="/convocatorias">Ver partidos</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const confirmados = asistencias.filter((a) => a.estado === "ASISTIRE").length;
  const enEspera = asistencias.filter((a) => a.estado === "LISTA_ESPERA").length;
  const porGrupos = conv.modoFormacion === "EQUIPOS_POR_GRUPO";
  const plazas = plazasTotales(conv);
  const completo = plazas > 0 && confirmados >= plazas;
  const contra = enfrentamiento(conv);
  const abierto = conv.estado === "ABIERTA" && !soloLectura;
  const puedeContestar = abierto && !suspendido && conv.puedeInscribirse !== false && caps.canRespondSelf;
  // Entre grupos no se apunta a gente sin cuenta: no se sabría en qué equipo juega.
  const puedeLlevarInvitado = puedeContestar && caps.canInviteGuests && !porGrupos;
  // Enlace o QR: quien organiza, o quien va y tiene permiso para invitar.
  const puedeInvitar = abierto && (caps.canManageConvocatoria || (caps.canInviteGuests && miAsistencia?.estado === "ASISTIRE"));
  const publicable = puedePublicarBorrador(conv);
  const organizaEquipos = caps.showMatchmakingTools && !soloLectura;
  const muestraEquipos = organizaEquipos || bandos.length > 0;
  const dia = formatDia(conv.fechaHora);
  const llegada = horaLlegada(conv.fechaHora, info?.minutosAntes);
  const cierre = deadlineCountdown(conv.fechaLimiteInscripcion);

  const rsvp = (
    <RsvpButtons
      size="lg"
      estado={miAsistencia?.estado}
      completo={completo}
      cerrado={conv.inscripcionCerrada}
      guardando={respondiendo}
      onResponder={responder}
    />
  );

  return (
    <div className="page-shell aparecer space-y-6">
      <SeoHead title={conv.titulo} noindex canonicalPath={`/convocatorias/${conv.id}`} />

      <Cancha aria-labelledby="partido-titulo">
        <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-end lg:p-8">
          <div className="min-w-0">
            {/* La fecha de cierre ya va junto a la respuesta. */}
            <ConvocatoriaEstadoCell conv={{ ...conv, fechaLimiteInscripcion: null }} ocultarAbierto className="mb-4 pr-12" />
            <p className="marcador text-[3.25rem] leading-none sm:text-6xl">{conv.fechaHora ? formatTime(conv.fechaHora) : "--:--"}</p>
            <p className="mt-2 text-base font-semibold">
              {dia === "Hoy" || dia === "Mañana" ? `${dia}, ${formatDiaLargo(conv.fechaHora).toLowerCase()}` : formatDiaLargo(conv.fechaHora)}
            </p>
            {llegada && <p className="mt-1 text-sm font-semibold">Llega a las {llegada}</p>}
            <h1 id="partido-titulo" className="mt-4 break-words font-display text-2xl font-extrabold leading-tight">
              {conv.titulo}
            </h1>
            {contra && <p className="mt-1 break-words font-semibold">{contra}</p>}
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <li>{conv.deporteNombre}</li>
              {lugarPartido(conv) && (
                <li>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(conv.lugar!)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-sm underline underline-offset-4"
                  >
                    {conv.lugar}
                  </a>
                </li>
              )}
            </ul>
          </div>

          <div className="grid gap-4">
            {conv.estado !== "BORRADOR" && !porGrupos && (
              <CupoMeter confirmados={confirmados} cupoMaximo={conv.cupoMaximo} enEspera={enEspera} sobreCancha />
            )}
            {conv.estado !== "BORRADOR" &&
              porGrupos &&
              conv.gruposEquipo?.map((g) => {
                const suyos = asistencias.filter((a) => a.bandoId === g.equipoId);
                return (
                  <div key={g.id} className="grid gap-1.5">
                    <p className="break-words text-sm font-semibold">{g.grupoNombre}</p>
                    <CupoMeter
                      confirmados={suyos.filter((a) => a.estado === "ASISTIRE").length}
                      cupoMaximo={conv.cupoMaximo}
                      enEspera={suyos.filter((a) => a.estado === "LISTA_ESPERA").length}
                      sobreCancha
                    />
                  </div>
                );
              })}
            {puedeContestar && <div ref={respuestaRef}>{rsvp}</div>}
            {puedeContestar && conv.inscripcionCerrada && (
              <p className="text-sm">
                Las confirmaciones cerraron el {formatDateTime(conv.fechaLimiteInscripcion ?? null)}. Aún puedes avisar si no vas.
              </p>
            )}
            {puedeContestar && !conv.inscripcionCerrada && cierre && (
              <p className="text-sm">{cierre}</p>
            )}
            {abierto && !suspendido && conv.puedeInscribirse === false && <p className="text-sm">{motivoSinAcceso(conv)}</p>}
            {conv.estado === "BORRADOR" && caps.canPublish && publicable && (
              <>
                <p className="text-sm">Solo tú lo ves. Publícalo para que la gente pueda responder.</p>
                <Button size="lg" onClick={() => acciones.publicar(conv)}>
                  <Send aria-hidden /> Publicar partido
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="absolute right-2 top-2">
          <PartidoMenu conv={conv} acciones={acciones} className="text-cal hover:bg-cal/10" />
        </div>
      </Cancha>

      {suspendido && (
        <div className="callout tone-danger">
          <ShieldAlert size={20} className="callout-icon" aria-hidden />
          <p>
            <strong>Tu cuenta está suspendida hasta el {formatDateTime(user!.fechaFinSuspension!)}.</strong>{" "}
            {user!.motivoSuspension && `Motivo: ${user!.motivoSuspension}. `}
            Hasta entonces no puedes apuntarte a partidos.
          </p>
        </div>
      )}

      {conv.estado === "BORRADOR" && !publicable && (
        <div className="callout tone-warning flex-wrap items-center">
          <Timer size={20} className="callout-icon" aria-hidden />
          <p className="min-w-0 flex-1 basis-56">{MENSAJE_BORRADOR_FECHA_PASADA}</p>
          {caps.canEdit && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/convocatorias/${conv.id}/edit`}>
                <Pencil aria-hidden /> Cambiar la fecha
              </Link>
            </Button>
          )}
        </div>
      )}

      {miAsistencia?.autoAceptada && user?.autoAceptacionActiva && user.autoAceptacionResumen && (
        <div className="callout tone-info">
          <Zap size={20} className="callout-icon" aria-hidden />
          <p>
            Te apuntamos solos por tu disponibilidad ({user.autoAceptacionResumen}).{" "}
            <Link to="/perfil" className="font-semibold underline underline-offset-4">
              Cambiarla
            </Link>
          </p>
        </div>
      )}

      {porGrupos && !soloLectura && (
        <RivalPanel
          conv={conv}
          version={`${conv.estado}:${conv.gruposEquipo?.map((g) => g.grupoId).join()}`}
          onCambio={cargar}
          onEnlace={abierto && caps.canManageConvocatoria ? () => setInvitarAbierto(true) : undefined}
        />
      )}

      {info && (
        <AntesDeIr
          conv={conv}
          info={info}
          voy={miAsistencia?.estado === "ASISTIRE" || miAsistencia?.estado === "LISTA_ESPERA"}
          onCambio={setInfo}
        />
      )}

      <CuentaDelPartido
        conv={conv}
        version={asistencias.map((a) => `${a.id}:${a.estado}`).join()}
      />

      {(puedeInvitar || puedeLlevarInvitado) && (
        <div className="flex gap-2">
          {puedeInvitar && (
            <Button variant="outline" onClick={() => setInvitarAbierto(true)} className="max-sm:flex-1">
              <UserPlus aria-hidden /> Invitar
            </Button>
          )}
          {puedeLlevarInvitado && (
            <Button
              variant={puedeInvitar ? "ghost" : "outline"}
              onClick={() => setInvitadoDialog({ abierto: true, invitado: null })}
              className="px-3 max-sm:flex-1"
            >
              Llevar invitado
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
        <Tabs defaultValue="jugadores" className="min-w-0">
          <TabsList>
            <TabsTrigger value="jugadores">Quiénes van</TabsTrigger>
            {muestraEquipos && <TabsTrigger value="equipos">Equipos</TabsTrigger>}
            <TabsTrigger value="detalles" className="lg:hidden">
              Detalles
            </TabsTrigger>
          </TabsList>
          <TabsContent value="jugadores">
            <JugadoresPanel
              asistencias={asistencias}
              caps={caps}
              soloLectura={soloLectura}
              onCambio={cargar}
              onEditar={(invitado) => setInvitadoDialog({ abierto: true, invitado })}
              onInvitar={puedeInvitar ? () => setInvitarAbierto(true) : undefined}
            />
          </TabsContent>
          {muestraEquipos && (
            <TabsContent value="equipos">
              <EquiposPanel
                conv={conv}
                asistencias={asistencias}
                bandos={bandos}
                puedeOrganizar={organizaEquipos}
                onCambio={cargar}
                onNuevoEquipo={() => setBandoDialog({ abierto: true, bando: null })}
                onEditarEquipo={(bando) => setBandoDialog({ abierto: true, bando })}
              />
            </TabsContent>
          )}
          <TabsContent value="detalles" className="lg:hidden">
            <PartidoDetalles conv={conv} info={info} conCalendario={abierto} />
          </TabsContent>
        </Tabs>

        <aside aria-label="Detalles del partido" className="hidden lg:block">
          <h2 className="flex min-h-11 items-center border-b border-border text-sm font-semibold">Detalles</h2>
          <div className="pt-4">
            <PartidoDetalles conv={conv} info={info} conCalendario={abierto} />
          </div>
        </aside>
      </div>

      {puedeContestar && !respuestaVisible && (
        <div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 md:hidden">{rsvp}</div>
      )}

      {puedeInvitar && invitarAbierto && (
        <Suspense fallback={null}>
          <InviteDialog open onOpenChange={setInvitarAbierto} convocatoriaId={conv.id} titulo={conv.titulo} />
        </Suspense>
      )}
      <InvitadoDialog
        open={invitadoDialog.abierto}
        onOpenChange={(abierto) => setInvitadoDialog((d) => ({ ...d, abierto }))}
        convocatoriaId={conv.id}
        posiciones={posiciones}
        invitado={invitadoDialog.invitado}
        onGuardado={cargar}
      />
      <BandoDialog
        open={bandoDialog.abierto}
        onOpenChange={(abierto) => setBandoDialog((d) => ({ ...d, abierto }))}
        convocatoriaId={conv.id}
        bando={bandoDialog.bando}
        existentes={bandos}
        onGuardado={cargar}
      />
      {info && (
        <AceptarReglasDialog open={reglasAbierto} onOpenChange={setReglasAbierto} info={info} fechaHora={conv.fechaHora} onAceptar={aceptarReglas} />
      )}
      {conv.deporteId && (
        <MisPosicionesDialog
          open={posicionesAbierto}
          onOpenChange={setPosicionesAbierto}
          deporteId={conv.deporteId}
          deporteNombre={conv.deporteNombre}
          posiciones={posiciones}
          misPosiciones={misPosiciones}
          onGuardadas={(p) => {
            setMisPosiciones(p);
            void guardarRespuesta("ASISTIRE");
          }}
        />
      )}
    </div>
  );
}
