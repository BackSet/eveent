import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Hourglass, MapPin, Minus, Plus, Users, Zap } from "lucide-react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import type { Convocatoria, Deporte, Grupo } from "@/types";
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
import { cn } from "@/lib/utils";

const LAST_SPORT_KEY = "event:quickMatch:deporteId";

type CuandoId = "hoy" | "manana" | "en2h" | "otro";
type LimiteId = "none" | "1" | "3";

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
  const tituloSugerido = deporte && fecha ? `${deporte.nombre} · ${shortWhen(fecha)}` : "Partido";
  const fechaError =
    !fecha ? "Elige fecha y hora." : fecha.getTime() <= Date.now() ? "La fecha debe ser futura." : null;
  const limiteHoras = limite === "none" ? 0 : Number(limite);
  const limiteFecha = fecha && limiteHoras ? new Date(fecha.getTime() - limiteHoras * 3_600_000) : null;
  const limiteError = limiteFecha && limiteFecha.getTime() <= Date.now() ? "Con esa fecha límite ya no daría tiempo a confirmar." : null;

  async function publicar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!deporteId) return setError("Elige un deporte.");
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
        description="Cuatro datos y listo: se publica al momento y compartes el enlace o el QR."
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
        </fieldset>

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

        {grupos.length > 0 && (
          <div className="space-y-2">
            <label htmlFor="rapido-grupo" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Users size={14} aria-hidden /> Grupo <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <select
              id="rapido-grupo"
              value={grupoId ?? ""}
              onChange={(e) => setGrupoId(e.target.value ? Number(e.target.value) : null)}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Abierto a cualquiera con el enlace</option>
              {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">
              {grupoId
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
          <Button type="submit" className="h-12 w-full text-base shadow-lg lg:shadow-none" disabled={saving || !deporteId}>
            {saving ? <Spinner size="sm" /> : <Zap size={18} aria-hidden />}
            Publicar e invitar
          </Button>
        </div>
      </form>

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
