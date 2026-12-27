import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Plus, Send, Vote, X } from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { Convocatoria, Deporte, Grupo, ModoCierreVotacion, ReglaEditable, Votacion } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { toDateTimeLocalValue } from "@/lib/dateUtils";
import { formatDia, formatDiaLargo, formatTime } from "@/lib/formatDate";
import { conMisGrupos, datosDelUltimo, type DatosPartido } from "@/lib/datosPartido";
import { enfrentamiento, equiposDe, esPublico, hayQueInvitar, quienParaGuardar, SIN_NADIE } from "@/lib/quienJuega";
import { sugerirTitulo } from "@/lib/tituloPartido";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { FieldError } from "@/components/ui/field-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { SeoHead } from "@/components/SeoHead";
import { InviteDialog } from "@/components/convocatoria/InviteDialog";
import { VotacionShareDialog } from "@/components/votacion/VotacionShareDialog";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { BarraEnviar, CampoDeporte, CampoLugar, CampoPlazas, CampoTexto, Pregunta } from "@/components/crear/campos";
import { ModosCrear } from "@/components/crear/ModosCrear";
import { CampoGrupo, CampoQuienJuega } from "@/components/crear/QuienJuega";
import { ReglasEditor } from "@/components/reglas/ReglasEditor";
import { reglasParaGuardar } from "@/lib/reglas";

const LAST_SPORT_KEY = "event:quickMatch:deporteId";

type CuandoId = "hoy" | "manana" | "en2h" | "otro";
type LimiteId = "none" | "1" | "3";
type ModoHora = "fija" | "votar";
type CierreId = "2h" | "6h" | "manana12" | "otro" | "yo";

const MAX_HORARIOS = 8;

function parseLocal(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value.length === 16 ? `${value}:00` : value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function inHours(h: number): Date {
  const d = new Date(Date.now() + h * 60 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return d;
}

function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/**
 * Partido rápido: deporte, cuándo, dónde y cupo. Se publica al instante y abre el diálogo
 * para invitar por enlace o QR.
 */
export default function PartidoRapidoPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, hasPermission } = useAuth();

  const [deportes, setDeportes] = useState<Deporte[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [lugares, setLugares] = useState<string[]>([]);

  const [deporteId, setDeporteId] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(LAST_SPORT_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  });
  // Lo escrito en «A medida» o «Se repite», si se viene de ahí.
  const escrito = (useLocation().state as { datos?: DatosPartido } | null)?.datos;
  const [listo, setListo] = useState(false);
  /** Deporte, lugar, plazas y quién se toman del último partido y solo se despliegan para cambiarlos. */
  const [desplegado, setDesplegado] = useState(true);
  const [hora, setHora] = useState("20:00");
  const aLaHora = (dias: number) => at(dias, ...(hora.split(":").map(Number) as [number, number]));
  const hoyDisponible = aLaHora(0).getTime() > Date.now() + 30 * 60 * 1000;
  const [cuandoElegido, setCuando] = useState<CuandoId | null>(null);
  const cuando = cuandoElegido ?? (hoyDisponible ? "hoy" : "manana");
  const [otraFecha, setOtraFecha] = useState(() => toDateTimeLocalValue(at(1, 20)));
  const [lugar, setLugar] = useState("");
  const [cupo, setCupo] = useState(10);
  const [limite, setLimite] = useState<LimiteId>("none");
  const [quien, setQuien] = useState(SIN_NADIE);
  const grupoId = quien.grupo?.id ?? null;
  const [titulo, setTitulo] = useState("");
  const [reglas, setReglas] = useState<ReglaEditable[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Convocatoria | null>(null);

  // Votación de horarios
  const [modoHora, setModoHora] = useState<ModoHora>("fija");
  const [horarios, setHorarios] = useState<string[]>(() => [
    toDateTimeLocalValue(at(1, 20)),
    toDateTimeLocalValue(at(2, 20)),
  ]);
  const [cierre, setCierre] = useState<CierreId>("6h");
  const [otroCierre, setOtroCierre] = useState(() => toDateTimeLocalValue(at(1, 12)));
  const [modoCierre, setModoCierre] = useState<ModoCierreVotacion>("AUTOMATICO");
  const [createdVotacion, setCreatedVotacion] = useState<Votacion | null>(null);
  const votar = modoHora === "votar";

  useEffect(() => {
    const partidos = api.get<Convocatoria[]>("/api/convocatorias").then(({ data }) => {
      // Lugares usados antes por esta persona, para sugerirlos.
      const mine = data
        .filter((c) => c.creadoPorId === user?.id && c.lugar && c.lugar !== "Por definir")
        .sort((a, b) => (b.fechaHora ?? "").localeCompare(a.fechaHora ?? ""))
        .map((c) => c.lugar!.trim());
      setLugares([...new Set(mine)].slice(0, 8));
      return datosDelUltimo(data, user?.id);
    }).catch(() => null);

    const misGrupos = hasPermission("ver_grupos")
      ? api.get<Grupo[]>("/api/grupos").then(({ data }) => {
          const suyos = data.filter((g) => g.puedeGestionar || g.creadoPorId === user?.id);
          setGrupos(suyos);
          return suyos;
        }).catch((): Grupo[] => [])
      : Promise.resolve<Grupo[]>([]);

    Promise.all([api.get<Deporte[]>("/api/deportes"), partidos, misGrupos]).then(([{ data }, ultimo, suyos]) => {
      setDeportes(data);
      const datos = { ...ultimo, ...escrito };
      const conocido = data.find((d) => d.id === datos.deporteId);
      setDeporteId((cur) => conocido?.id ?? (cur && data.some((d) => d.id === cur) ? cur : data[0]?.id ?? null));
      setLugar(datos.lugar ?? "");
      if (datos.cupoMaximo != null) setCupo(datos.cupoMaximo);
      setQuien(conMisGrupos(datos.quien, suyos));
      setTitulo(datos.titulo ?? "");
      if (datos.hora) {
        const [h, m] = datos.hora.split(":").map(Number);
        setHora(datos.hora);
        setOtraFecha(toDateTimeLocalValue(at(1, h, m)));
        setHorarios([toDateTimeLocalValue(at(1, h, m)), toDateTimeLocalValue(at(2, h, m))]);
      }
      if (escrito?.fechaHora) {
        setCuando("otro");
        setOtraFecha(escrito.fechaHora);
      }
      setDesplegado(!conocido || !datos.lugar);
      setListo(true);
    }).catch(() => setError("No pudimos cargar los deportes."));
    // Solo al entrar: después manda lo que se escriba.
  }, [user?.id, hasPermission]);

  const fecha: Date | null = useMemo(() => {
    if (cuando === "hoy") return aLaHora(0);
    if (cuando === "manana") return aLaHora(1);
    if (cuando === "en2h") return inHours(2);
    const d = new Date(otraFecha.length === 16 ? `${otraFecha}:00` : otraFecha);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [cuando, otraFecha, hora]);

  const deporte = deportes.find((d) => d.id === deporteId);
  const tituloSugerido = votar
    ? `${deporte?.nombre ?? "Partido"}: ¿cuándo jugamos?`
    : sugerirTitulo(deporte?.nombre, fecha);

  const horariosFechas = horarios.map(parseLocal);
  const horariosValidos = horariosFechas.filter((d): d is Date => !!d && d.getTime() > Date.now());
  const distintos = new Set(horariosValidos.map((d) => d.getTime())).size;
  const primerHorario = horariosValidos.length ? new Date(Math.min(...horariosValidos.map((d) => d.getTime()))) : null;
  const horariosError = !votar
    ? null
    : horariosFechas.some((d) => !d)
      ? "Completa la fecha y hora de cada horario."
      : horariosValidos.length < horariosFechas.length
        ? "Todos los horarios deben ser futuros."
        : distintos < horariosValidos.length
          ? "Hay horarios repetidos."
          : distintos < 2
            ? "Propón al menos dos horarios."
            : null;

  const cierreFecha: Date | null = useMemo(() => {
    if (cierre === "yo") return null;
    if (cierre === "2h") return inHours(2);
    if (cierre === "6h") return inHours(6);
    if (cierre === "manana12") return at(1, 12);
    return parseLocal(otroCierre);
  }, [cierre, otroCierre]);
  const cierreError = !votar
    ? null
    : cierre === "yo"
      ? null
      : !cierreFecha
        ? "Elige cuándo se cierra la votación."
        : cierreFecha.getTime() <= Date.now()
          ? "El cierre debe ser en el futuro."
          : primerHorario && cierreFecha.getTime() > primerHorario.getTime()
            ? "La votación debe cerrarse antes del primer horario."
            : null;

  function addHorario(d?: Date) {
    setHorarios((hs) => {
      if (hs.length >= MAX_HORARIOS) return hs;
      const value = toDateTimeLocalValue(d ?? at(1, 21));
      return hs.includes(value) ? hs : [...hs, value];
    });
  }
  const fechaError = votar
    ? null
    : !fecha ? "Elige fecha y hora." : fecha.getTime() <= Date.now() ? "La fecha debe ser futura." : null;
  const limiteHoras = limite === "none" ? 0 : Number(limite);
  const limiteFecha = !votar && fecha && limiteHoras ? new Date(fecha.getTime() - limiteHoras * 3_600_000) : null;
  const limiteError = limiteFecha && limiteFecha.getTime() <= Date.now() ? "Con esa fecha límite ya no daría tiempo a confirmar." : null;
  const grupoError = votar && !grupoId ? "Elige el grupo que votará." : null;

  async function publicar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!deporteId) return setError("Elige un deporte.");
    if (votar) return crearVotacion();
    if (fechaError || limiteError || !fecha) return setError(fechaError ?? limiteError ?? "Elige fecha y hora.");

    setSaving(true);
    try {
      const { data } = await api.post<Convocatoria>("/api/convocatorias", {
        titulo: (titulo.trim() || tituloSugerido).slice(0, 150),
        deporteId,
        fechaHora: toDateTimeLocalValue(fecha) + ":00",
        fechaLimiteInscripcion: limiteFecha ? toDateTimeLocalValue(limiteFecha) + ":00" : null,
        lugar: lugar.trim() || null,
        duracionEstimadaMinutos: 90,
        manejoExcedente: "LISTA_ESPERA",
        estado: "ABIERTA",
        ...quienParaGuardar(quien, cupo),
        reglas: reglasParaGuardar(reglas),
      });
      localStorage.setItem(LAST_SPORT_KEY, String(deporteId));
      setCreated(data);
    } catch (err) {
      setError(getApiErrorMessage(err) || "No pudimos publicar el partido.");
    } finally {
      setSaving(false);
    }
  }

  async function crearVotacion() {
    const aviso = horariosError ?? cierreError ?? grupoError;
    if (aviso) return setError(aviso);
    setSaving(true);
    try {
      const { data } = await api.post<Votacion>("/api/votaciones", {
        titulo: (titulo.trim() || tituloSugerido).slice(0, 150),
        deporteId,
        grupoId,
        lugar: lugar.trim() || null,
        cupoMaximo: cupo,
        duracionMinutos: 90,
        horasLimiteAntes: limiteHoras || null,
        horarios: horariosValidos
          .sort((a, b) => a.getTime() - b.getTime())
          .map((d) => toDateTimeLocalValue(d) + ":00"),
        modoCierre,
        cierraEn: cierreFecha ? toDateTimeLocalValue(cierreFecha) + ":00" : null,
      });
      localStorage.setItem(LAST_SPORT_KEY, String(deporteId));
      setCreatedVotacion(data);
      toast.success("Votación creada", "Comparte el enlace con el grupo.");
    } catch (err) {
      setError(getApiErrorMessage(err) || "No pudimos crear la votación.");
    } finally {
      setSaving(false);
    }
  }

  const sugerenciasHorario: { label: string; date: Date }[] = [
    { label: "Hoy 20:00", date: at(0, 20) },
    { label: "Mañana 19:00", date: at(1, 19) },
    { label: "Mañana 20:00", date: at(1, 20) },
    { label: "Mañana 21:00", date: at(1, 21) },
    { label: `${formatDiaLargo(at(2, 20)).split(" ")[0]} 20:00`, date: at(2, 20) },
  ].filter((s) => s.date.getTime() > Date.now() + 60 * 60 * 1000 && !horarios.includes(toDateTimeLocalValue(s.date)));

  const cuandoOptions: { id: CuandoId; label: string; hidden?: boolean }[] = [
    { id: "hoy", label: `Hoy ${hora}`, hidden: !hoyDisponible },
    { id: "manana", label: `Mañana ${hora}` },
    { id: "en2h", label: "En 2 horas", hidden: hoyDisponible },
    { id: "otro", label: "Otra fecha" },
  ];

  const elegirModoHora = (modo: ModoHora) => {
    setModoHora(modo);
    if (modo === "votar" && !grupoId && grupos.length === 1) setQuien((q) => ({ ...q, grupo: { id: grupos[0].id, nombre: grupos[0].nombre } }));
  };

  const contra = enfrentamiento({
    modoFormacion: quien.grupo && quien.contraOtro ? "EQUIPOS_POR_GRUPO" : "BALANCEADO",
    gruposEquipo: quien.grupo ? [quien.grupo, ...quien.rivales] : [],
  });

  const cierreOptions: { id: CierreId; label: string }[] = [
    { id: "2h", label: "En 2 horas" },
    { id: "6h", label: "En 6 horas" },
    { id: "manana12", label: "Mañana 12:00" },
    { id: "otro", label: "Otra fecha" },
    ...(modoCierre === "MANUAL" ? [{ id: "yo" as const, label: "Cuando yo diga" }] : []),
  ];

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <SeoHead title="Crear partido" noindex canonicalPath="/convocatorias/rapido" />
      <PageHeader title="Crear partido" />
      <ModosCrear datos={{ deporteId: deporteId ?? undefined, lugar, cupoMaximo: cupo, quien, titulo, fechaHora: cuandoElegido && fecha && !votar ? toDateTimeLocalValue(fecha) : undefined, hora }} />

      {!listo && !error && <Skeleton className="h-72 w-full rounded-lg" />}
      <form onSubmit={publicar} noValidate className={listo || error ? "space-y-8" : "hidden"}>
        {desplegado && <CampoDeporte deportes={deportes} valor={deporteId} onChange={setDeporteId} />}

        <Pregunta titulo="¿Cuándo?">
          <PresetChips
            label="Cuándo se juega"
            activeId={votar ? "votar" : cuando}
            className="flex-wrap"
            options={[
              ...cuandoOptions
                .filter((o) => !o.hidden)
                .map((o) => ({
                  id: o.id as string,
                  label: o.label,
                  onClick: () => {
                    elegirModoHora("fija");
                    setCuando(o.id);
                  },
                })),
              { id: "votar", label: "Que vote el grupo", onClick: () => elegirModoHora("votar") },
            ]}
          />

          {votar ? (
            <>
              {grupos.length === 0 ? (
                <p role="alert" className="callout tone-warning">
                  <span>
                    Para votar necesitas un grupo.{" "}
                    <Link to="/mis-grupos" className="font-semibold underline underline-offset-4">
                      Crear uno
                    </Link>
                  </span>
                </p>
              ) : (
                <ul className="space-y-2" aria-label="Horarios propuestos">
                  {horarios.map((h, i) => (
                    <li key={i} className="flex items-center gap-1">
                      <Input
                        type="datetime-local"
                        aria-label={`Horario ${i + 1}`}
                        value={h}
                        min={toDateTimeLocalValue(new Date())}
                        onChange={(e) => setHorarios((hs) => hs.map((x, j) => (j === i ? e.target.value : x)))}
                        className="flex-1 sm:max-w-xs"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Quitar horario ${i + 1}`}
                        disabled={horarios.length <= 2}
                        onClick={() => setHorarios((hs) => hs.filter((_, j) => j !== i))}
                      >
                        <X aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {grupos.length > 0 && horarios.length < MAX_HORARIOS && (
                <div className="flex flex-wrap gap-2">
                  {sugerenciasHorario.slice(0, 3).map((s) => (
                    <button key={s.label} type="button" onClick={() => addHorario(s.date)} className={chipClass(false)}>
                      <Plus size={16} aria-hidden /> {s.label}
                    </button>
                  ))}
                  <button type="button" onClick={() => addHorario()} className={chipClass(false, "border-dashed")}>
                    <Plus size={16} aria-hidden /> Otro
                  </button>
                </div>
              )}
              <FieldError message={horariosError} />
            </>
          ) : (
            <>
              {cuando === "otro" && (
                <Input
                  type="datetime-local"
                  aria-label="Fecha y hora del partido"
                  value={otraFecha}
                  min={toDateTimeLocalValue(new Date())}
                  onChange={(e) => setOtraFecha(e.target.value)}
                  aria-invalid={!!fechaError}
                  className="sm:max-w-xs"
                />
              )}
              {fecha && !fechaError && (
                <p className="text-sm text-muted-foreground">
                  {formatDiaLargo(fecha)}, {formatTime(fecha)}
                </p>
              )}
              <FieldError message={fechaError} />
            </>
          )}
        </Pregunta>

        {votar && grupos.length > 0 && (
          <Pregunta titulo="¿Cuándo termina la votación?">
            <PresetChips
              label="Cierre de la votación"
              activeId={cierre}
              options={cierreOptions.map((o) => ({ ...o, onClick: () => setCierre(o.id) }))}
            />
            {cierre === "otro" && (
              <Input
                type="datetime-local"
                aria-label="Cierre de la votación"
                value={otroCierre}
                min={toDateTimeLocalValue(new Date())}
                onChange={(e) => setOtroCierre(e.target.value)}
                className="sm:max-w-xs"
              />
            )}
            {cierreFecha && !cierreError && (
              <p className="text-sm text-muted-foreground">
                Termina: {formatDia(cierreFecha)}, {formatTime(cierreFecha)}
              </p>
            )}
            <FieldError message={cierreError} />
          </Pregunta>
        )}

        {votar && grupos.length > 0 && (
          <Pregunta titulo="¿Quién decide el horario?">
            <PresetChips
              label="Quién decide el horario"
              activeId={modoCierre}
              options={[
                {
                  id: "AUTOMATICO",
                  label: "El más votado",
                  onClick: () => {
                    setModoCierre("AUTOMATICO");
                    if (cierre === "yo") setCierre("6h");
                  },
                },
                { id: "MANUAL", label: "Elijo yo", onClick: () => setModoCierre("MANUAL") },
              ]}
            />
          </Pregunta>
        )}

        {desplegado ? (
          <>
            <CampoLugar valor={lugar} onChange={setLugar} sugerencias={lugares} />
            {!votar && <CampoQuienJuega valor={quien} grupos={grupos} onChange={setQuien} />}
            <CampoPlazas valor={cupo} onChange={setCupo} equipos={votar ? 1 : equiposDe(quien)} />
          </>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold">{escrito ? "El partido" : "Como tu último partido"}</h2>
              <p className="mt-0.5 break-words text-muted-foreground">
                {[deporte?.nombre, lugar, cupo > 0 ? `${cupo} jugadores` : "Sin límite", ...(votar ? [quien.grupo?.nombre] : [contra ?? quien.grupo?.nombre, esPublico(quien) ? "Público" : "Privado"])]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setDesplegado(true)}>
              Cambiar
            </Button>
          </div>
        )}

        {votar && grupos.length > 0 && (desplegado || !grupoId) && (
          <div className="space-y-2">
            <CampoGrupo
              titulo="¿Qué grupo vota?"
              valor={quien.grupo}
              grupos={grupos}
              vacio="Elige un grupo"
              onChange={(grupo) => setQuien((q) => ({ ...q, grupo }))}
            />
            <FieldError message={grupoError} />
          </div>
        )}

        {!votar && (
          <details className="rounded-lg border border-border bg-card">
            <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">Reglas: hora de llegada y qué traer</summary>
            <div className="border-t border-border p-4">
              <ReglasEditor reglas={reglas} onChange={setReglas} deporteNombre={deporte?.nombre} grupoId={grupoId} />
            </div>
          </details>
        )}

        <details className="group rounded-lg border border-border bg-card">
          <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">Más opciones</summary>
          <div className="space-y-6 border-t border-border p-4">
            <Pregunta titulo="¿Hasta cuándo se puede confirmar?">
              <PresetChips
                label="Cierre de confirmaciones"
                activeId={limite}
                options={[
                  { id: "none", label: "Hasta que empiece", onClick: () => setLimite("none") },
                  { id: "1", label: "1 h antes", onClick: () => setLimite("1") },
                  { id: "3", label: "3 h antes", onClick: () => setLimite("3") },
                ]}
              />
              <FieldError message={limiteError} />
            </Pregunta>
            <CampoTexto id="rapido-titulo" label="Nombre del partido" opcional>
              <Input id="rapido-titulo" maxLength={150} placeholder={tituloSugerido} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </CampoTexto>
          </div>
        </details>

        <BarraEnviar error={error}>
          <Button type="submit" size="lg" disabled={saving || !deporteId || (votar && grupos.length === 0)}>
            {saving ? <Spinner /> : votar ? <Vote aria-hidden /> : <Send aria-hidden />}
            {votar ? "Crear votación" : "Publicar e invitar"}
          </Button>
        </BarraEnviar>
      </form>

      {createdVotacion?.token && (
        <VotacionShareDialog
          open
          onOpenChange={(open) => {
            if (!open) navigate(`/votaciones/${createdVotacion.id}`, { replace: true });
          }}
          token={createdVotacion.token}
          titulo={createdVotacion.titulo}
          grupoNombre={createdVotacion.grupoNombre}
          intro="El grupo ya puede votar en la app. Comparte también el enlace en el chat."
        />
      )}

      {created && (
        <InviteDialog
          open
          onOpenChange={(open) => {
            if (!open) navigate(`/convocatorias/${created.id}`, { replace: true });
          }}
          convocatoriaId={created.id}
          titulo={created.titulo}
          intro={
            hayQueInvitar(quien)
              ? quien.grupo ? "Tu partido ya está publicado. Mándale este enlace al rival." : "Tu partido ya está publicado. Solo entra quien reciba este enlace."
              : "Tu partido ya está publicado. Comparte el enlace o enseña el QR."
          }
        />
      )}
    </div>
  );
}
