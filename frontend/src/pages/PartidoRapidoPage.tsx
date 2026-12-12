import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarClock, Hourglass, MapPin, Minus, Plus, Users, Vote, X, Zap } from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { Convocatoria, Deporte, Grupo, ModoCierreVotacion, Votacion } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { toDateTimeLocalValue } from "@/lib/dateUtils";
import { getDeporteIcon } from "@/lib/iconography";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/components/ui/toast";
import { SeoHead } from "@/components/SeoHead";
import { InviteDialog } from "@/components/convocatoria/InviteDialog";
import { VotacionShareDialog } from "@/components/votacion/VotacionShareDialog";
import { cn } from "@/lib/utils";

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

/** Dentro de 2 h, redondeado al siguiente cuarto de hora. */
function inTwoHours(): Date {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return d;
}

function shortWhen(d: Date): string {
  const day = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });
  const time = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time}`;
}

const chip =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9";
const chipOn = "border-primary bg-primary text-primary-foreground shadow-sm";
const chipOff = "border-border bg-card text-foreground hover:bg-muted";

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
  const hoyDisponible = at(0, 20).getTime() > Date.now() + 30 * 60 * 1000;
  const [cuando, setCuando] = useState<CuandoId>(hoyDisponible ? "hoy" : "manana");
  const [otraFecha, setOtraFecha] = useState(() => toDateTimeLocalValue(at(1, 20)));
  const [lugar, setLugar] = useState("");
  const [cupo, setCupo] = useState(10);
  const [limite, setLimite] = useState<LimiteId>("none");
  const [grupoId, setGrupoId] = useState<number | null>(null);
  const [titulo, setTitulo] = useState("");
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
    api.get<Deporte[]>("/api/deportes").then(({ data }) => {
      setDeportes(data);
      setDeporteId((cur) => (cur && data.some((d) => d.id === cur) ? cur : data[0]?.id ?? null));
    }).catch(() => setError("No pudimos cargar los deportes."));

    // Lugares usados antes por esta persona, para sugerirlos.
    api.get<Convocatoria[]>("/api/convocatorias").then(({ data }) => {
      const mine = data
        .filter((c) => c.creadoPorId === user?.id && c.lugar)
        .sort((a, b) => (b.fechaHora ?? "").localeCompare(a.fechaHora ?? ""))
        .map((c) => c.lugar!.trim());
      setLugares([...new Set(mine)].slice(0, 8));
    }).catch(() => {});

    if (hasPermission("ver_grupos")) {
      api.get<Grupo[]>("/api/grupos").then(({ data }) => {
        setGrupos(data.filter((g) => g.puedeGestionar || g.creadoPorId === user?.id));
      }).catch(() => {});
    }
  }, [user?.id, hasPermission]);

  const fecha: Date | null = useMemo(() => {
    if (cuando === "hoy") return at(0, 20);
    if (cuando === "manana") return at(1, 20);
    if (cuando === "en2h") return inTwoHours();
    const d = new Date(otraFecha.length === 16 ? `${otraFecha}:00` : otraFecha);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [cuando, otraFecha]);

  const deporte = deportes.find((d) => d.id === deporteId);
  const tituloSugerido = votar
    ? deporte ? `${deporte.nombre} · ¿qué horario?` : "Partido"
    : deporte && fecha ? `${deporte.nombre} · ${shortWhen(fecha)}` : "Partido";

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
    if (fechaError || limiteError || !fecha) return;

    setSaving(true);
    try {
      const { data } = await api.post<Convocatoria>("/api/convocatorias", {
        titulo: (titulo.trim() || tituloSugerido).slice(0, 150),
        deporteId,
        fechaHora: toDateTimeLocalValue(fecha) + ":00",
        fechaLimiteInscripcion: limiteFecha ? toDateTimeLocalValue(limiteFecha) + ":00" : null,
        lugar: lugar.trim() || null,
        cupoMaximo: cupo,
        duracionEstimadaMinutos: 90,
        manejoExcedente: "LISTA_ESPERA",
        estado: "ABIERTA",
        tipoInvitacion: grupoId ? "GRUPO" : "ABIERTA",
        grupoId,
        modoFormacion: "BALANCEADO",
      });
      localStorage.setItem(LAST_SPORT_KEY, String(deporteId));
      setCreated(data);
      toast.success("¡Partido publicado!", "Ahora invita a tu gente.");
    } catch (err) {
      setError(getApiErrorMessage(err) || "No pudimos publicar el partido.");
    } finally {
      setSaving(false);
    }
  }

  async function crearVotacion() {
    if (horariosError || cierreError || grupoError) return;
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
      toast.success("¡Votación creada!", "Comparte el enlace con el grupo.");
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
    { label: "Pasado 20:00", date: at(2, 20) },
  ].filter((s) => s.date.getTime() > Date.now() + 60 * 60 * 1000 && !horarios.includes(toDateTimeLocalValue(s.date)));

  const cuandoOptions: { id: CuandoId; label: string; hidden?: boolean }[] = [
    { id: "hoy", label: "Hoy 20:00", hidden: !hoyDisponible },
    { id: "manana", label: "Mañana 20:00" },
    { id: "en2h", label: "En 2 horas" },
    { id: "otro", label: "Elegir…" },
  ];

  return (
    <div className="page-shell mx-auto max-w-2xl px-4 sm:px-0">
      <SeoHead title="Partido rápido" noindex canonicalPath="/convocatorias/rapido" />
      <PageHeader
        icon={Zap}
        title="Partido rápido"
        description="Cuatro datos y listo: se publica al momento, o deja que el grupo vote el horario."
      />

      <form onSubmit={publicar} noValidate className="mt-5 space-y-6">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-foreground">Deporte</legend>
          <div className="flex flex-wrap gap-2">
            {deportes.map((d) => {
              const Icon = getDeporteIcon(d.nombre);
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={deporteId === d.id}
                  onClick={() => setDeporteId(d.id)}
                  className={cn(chip, deporteId === d.id ? chipOn : chipOff)}
                >
                  <Icon size={15} aria-hidden /> {d.nombre}
                </button>
              );
            })}
            {deportes.length === 0 && <Spinner size="sm" />}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-foreground">¿Cuándo?</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Cómo se decide la hora">
            {([
              ["fija", "Fijo la hora", CalendarClock],
              ["votar", "Que vote el grupo", Vote],
            ] as [ModoHora, string, typeof Vote][]).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={modoHora === id}
                onClick={() => {
                  setModoHora(id);
                  if (id === "votar" && !grupoId && grupos.length === 1) setGrupoId(grupos[0].id);
                }}
                className={cn(
                  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  modoHora === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon size={15} aria-hidden /> {label}
              </button>
            ))}
          </div>
          {votar ? (
            <div className="space-y-3 pt-1">
              <p className="text-xs text-muted-foreground">
                Propón varios horarios; cada miembro marca los que le sirven y gana el más votado.
              </p>
              <ul className="space-y-2">
                {horarios.map((h, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Input
                      type="datetime-local"
                      aria-label={`Horario ${i + 1}`}
                      value={h}
                      min={toDateTimeLocalValue(new Date())}
                      onChange={(e) => setHorarios((hs) => hs.map((x, j) => (j === i ? e.target.value : x)))}
                      className="h-11 flex-1 sm:max-w-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0"
                      aria-label={`Quitar horario ${i + 1}`}
                      disabled={horarios.length <= 2}
                      onClick={() => setHorarios((hs) => hs.filter((_, j) => j !== i))}
                    >
                      <X size={16} aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
              {horarios.length < MAX_HORARIOS && (
                <div className="flex flex-wrap gap-1.5">
                  {sugerenciasHorario.slice(0, 4).map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => addHorario(s.date)}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                    >
                      <Plus size={12} aria-hidden /> {s.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => addHorario()}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                  >
                    <Plus size={12} aria-hidden /> Otro horario
                  </button>
                </div>
              )}
              <FieldError message={horariosError} />
            </div>
          ) : (
          <>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {cuandoOptions.filter((o) => !o.hidden).map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={cuando === o.id}
                onClick={() => setCuando(o.id)}
                className={cn(chip, cuando === o.id ? chipOn : chipOff)}
              >
                {o.label}
              </button>
            ))}
          </div>
          {cuando === "otro" && (
            <Input
              type="datetime-local"
              aria-label="Fecha y hora del partido"
              value={otraFecha}
              min={toDateTimeLocalValue(new Date())}
              onChange={(e) => setOtraFecha(e.target.value)}
              aria-invalid={!!fechaError}
              className="h-11 sm:max-w-xs"
            />
          )}
          {fecha && !fechaError && (
            <p className="text-xs text-muted-foreground">
              {fecha.toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false })}
            </p>
          )}
          <FieldError message={fechaError} />
          </>
          )}
        </fieldset>

        {votar && (
          <fieldset className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
            <legend className="px-1 text-sm font-semibold text-foreground">Cierre de la votación</legend>
            <div className="space-y-2">
              <span id="rapido-cierre-modo" className="text-xs font-medium text-muted-foreground">Al cerrar…</span>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-labelledby="rapido-cierre-modo">
                {([
                  ["AUTOMATICO", "Se crea el partido", "Con el horario más votado. Si hay empate, eliges tú."],
                  ["MANUAL", "Decido yo", "Ves los resultados y eliges el horario."],
                ] as [ModoCierreVotacion, string, string][]).map(([id, label, hint]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={modoCierre === id}
                    onClick={() => {
                      setModoCierre(id);
                      if (id === "AUTOMATICO" && cierre === "yo") setCierre("6h");
                    }}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      modoCierre === id ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted"
                    )}
                  >
                    <span className="block text-sm font-medium text-foreground">{label}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <span id="rapido-cierre-cuando" className="text-xs font-medium text-muted-foreground">Se cierra</span>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-labelledby="rapido-cierre-cuando">
                {([
                  ["2h", "En 2 horas"],
                  ["6h", "En 6 horas"],
                  ["manana12", "Mañana 12:00"],
                  ["otro", "Elegir…"],
                  ...(modoCierre === "MANUAL" ? [["yo", "Cuando yo diga"]] : []),
                ] as [CierreId, string][]).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={cierre === id} onClick={() => setCierre(id)} className={cn(chip, cierre === id ? chipOn : chipOff)}>
                    {label}
                  </button>
                ))}
              </div>
              {cierre === "otro" && (
                <Input
                  type="datetime-local"
                  aria-label="Cierre de la votación"
                  value={otroCierre}
                  min={toDateTimeLocalValue(new Date())}
                  onChange={(e) => setOtroCierre(e.target.value)}
                  className="h-11 sm:max-w-xs"
                />
              )}
              {cierreFecha && !cierreError && (
                <p className="text-xs text-muted-foreground">
                  Cierra el {cierreFecha.toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false })}
                </p>
              )}
              <FieldError message={cierreError} />
            </div>
          </fieldset>
        )}

        <div className="space-y-2">
          <label htmlFor="rapido-lugar" className="text-sm font-semibold text-foreground">
            ¿Dónde? <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <div className="relative">
            <MapPin size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="rapido-lugar"
              list="rapido-lugares"
              autoComplete="off"
              maxLength={200}
              placeholder="Ej: Cancha del parque"
              value={lugar}
              onChange={(e) => setLugar(e.target.value)}
              className="h-11 pl-9"
            />
            <datalist id="rapido-lugares">
              {lugares.map((l) => <option key={l} value={l} />)}
            </datalist>
          </div>
          {lugares.length > 0 && !lugar && (
            <div className="flex flex-wrap gap-1.5">
              {lugares.slice(0, 3).map((l) => (
                <button key={l} type="button" onClick={() => setLugar(l)} className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs text-foreground hover:bg-muted">
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <span id="rapido-cupo-label" className="text-sm font-semibold text-foreground">Plazas</span>
            <div className="flex items-center gap-2" role="group" aria-labelledby="rapido-cupo-label">
              <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Una plaza menos" onClick={() => setCupo((c) => Math.max(0, c - 1))}>
                <Minus size={16} aria-hidden />
              </Button>
              <output aria-live="polite" className="min-w-16 text-center text-lg font-bold tabular-nums">
                {cupo === 0 ? "Sin límite" : cupo}
              </output>
              <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Una plaza más" onClick={() => setCupo((c) => Math.min(99, c + 1))}>
                <Plus size={16} aria-hidden />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Si se llena, los siguientes quedan en lista de espera.</p>
          </div>

          <fieldset className="space-y-2">
            <legend className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Hourglass size={14} aria-hidden /> Confirmar hasta
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["none", "Sin límite"],
                ["1", "1 h antes"],
                ["3", "3 h antes"],
              ] as [LimiteId, string][]).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={limite === id} onClick={() => setLimite(id)} className={cn(chip, "px-2", limite === id ? chipOn : chipOff)}>
                  {label}
                </button>
              ))}
            </div>
            <FieldError message={limiteError} />
          </fieldset>
        </div>

        {votar && grupos.length === 0 && (
          <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
            Para votar el horario necesitas un grupo.{" "}
            <Link to="/mis-grupos" className="font-medium text-primary underline-offset-2 hover:underline">Crea uno en Mis grupos</Link>.
          </p>
        )}

        {grupos.length > 0 && (
          <div className="space-y-2">
            <label htmlFor="rapido-grupo" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Users size={14} aria-hidden /> Grupo{" "}
              {!votar && <span className="font-normal text-muted-foreground">(opcional)</span>}
            </label>
            <select
              id="rapido-grupo"
              value={grupoId ?? ""}
              onChange={(e) => setGrupoId(e.target.value ? Number(e.target.value) : null)}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">{votar ? "Elige el grupo que votará" : "Abierto a cualquiera con el enlace"}</option>
              {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
            </select>
            {votar && <FieldError message={grupoError} />}
            <p className="text-xs text-muted-foreground">
              {votar
                ? "Los miembros votan desde la app; también puedes compartir un enlace para votar sin cuenta."
                : grupoId
                ? "Lo verán los miembros del grupo, y quien se registre desde tu enlace entrará al grupo."
                : "Solo lo verá quien reciba el enlace o lo encuentre en la lista de partidos abiertos."}
            </p>
          </div>
        )}

        <details className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-foreground">Nombre del partido</summary>
          <Input
            aria-label="Nombre del partido"
            className="mt-3 h-11"
            maxLength={150}
            placeholder={tituloSugerido}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </details>

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="sticky bottom-[calc(var(--tabbar-height,0px)+env(safe-area-inset-bottom)+0.5rem)] z-10 lg:static">
          <Button type="submit" className="h-12 w-full text-base shadow-lg lg:shadow-none" disabled={saving || !deporteId || (votar && grupos.length === 0)}>
            {saving ? <Spinner size="sm" /> : votar ? <Vote size={18} aria-hidden /> : <Zap size={18} aria-hidden />}
            {votar ? "Crear votación" : "Publicar e invitar"}
          </Button>
        </div>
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
          intro="¡Votación creada! Los miembros del grupo ya pueden votar en la app. Comparte también el enlace en el chat."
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
          intro="¡Partido publicado! Comparte el enlace por WhatsApp o enseña el QR. Pueden apuntarse sin cuenta."
        />
      )}
    </div>
  );
}
