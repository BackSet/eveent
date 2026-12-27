import { useEffect, useState } from "react";
import { AtSign, Hash, Shuffle } from "lucide-react";
import api from "@/services/api";
import { logError } from "@/lib/utils";
import { chipClass } from "@/components/ui/preset-chips";
import { Input } from "@/components/ui/input";
import { InlineListSkeleton } from "@/components/ui/page-skeletons";
import { cn } from "@/lib/utils";

interface Deporte {
  id: number;
  nombre: string;
}

interface Posicion {
  id: number;
  nombre: string;
  abreviatura: string;
}

export interface SelectedPosition {
  id: number;
  nombre: string;
  deporteNombre: string;
}

export interface PlayerProfileErrors {
  username?: string | null;
  numeroCamiseta?: string | null;
}

interface PlayerProfileFieldsProps {
  username: string;
  onUsernameChange: (value: string) => void;
  numeroCamiseta: string;
  onNumeroCamisetaChange: (value: string) => void;
  selectedPositions: SelectedPosition[];
  onSelectedPositionsChange: (value: SelectedPosition[]) => void;
  /** Organizadores: dorsal opcional y sin posiciones. */
  organizer?: boolean;
  errors?: PlayerProfileErrors;
}

const fieldLabel = "text-sm font-medium text-foreground";
const hintText = "text-sm text-muted-foreground";

/**
 * Datos de ficha deportiva: usuario, dorsal y posiciones por deporte.
 * Compartido por el registro (paso 2) y la pantalla "Completar perfil" de cuentas Google.
 */
export function PlayerProfileFields({
  username,
  onUsernameChange,
  numeroCamiseta,
  onNumeroCamisetaChange,
  selectedPositions,
  onSelectedPositionsChange,
  organizer = false,
  errors = {},
}: PlayerProfileFieldsProps) {
  const [deportes, setDeportes] = useState<Deporte[]>([]);
  const [selectedDeporteId, setSelectedDeporteId] = useState<number | null>(null);
  const [posiciones, setPosiciones] = useState<Posicion[]>([]);
  const [loadingSports, setLoadingSports] = useState(false);
  const [loadingPositions, setLoadingPositions] = useState(false);

  useEffect(() => {
    if (organizer) return;
    const controller = new AbortController();
    setLoadingSports(true);
    api
      .get<Deporte[]>("/api/deportes", controller.signal)
      .then((res) => {
        setDeportes(res.data);
        if (res.data.length > 0) setSelectedDeporteId(res.data[0].id);
      })
      .catch((err) => {
        if (!controller.signal.aborted) logError("Error al cargar deportes", err);
      })
      .finally(() => setLoadingSports(false));
    return () => controller.abort();
  }, [organizer]);

  useEffect(() => {
    if (selectedDeporteId === null) {
      setPosiciones([]);
      return;
    }
    const controller = new AbortController();
    setLoadingPositions(true);
    api
      .get<Posicion[]>(`/api/deportes/${selectedDeporteId}/posiciones`, controller.signal)
      .then((res) => setPosiciones(res.data))
      .catch((err) => {
        if (!controller.signal.aborted) logError("Error al cargar posiciones", err);
      })
      .finally(() => setLoadingPositions(false));
    return () => controller.abort();
  }, [selectedDeporteId]);

  const activeSport = deportes.find((d) => d.id === selectedDeporteId);

  const togglePosition = (pos: Posicion) => {
    if (!activeSport) return;
    onSelectedPositionsChange(
      selectedPositions.some((p) => p.id === pos.id)
        ? selectedPositions.filter((p) => p.id !== pos.id)
        : [...selectedPositions, { id: pos.id, nombre: pos.nombre, deporteNombre: activeSport.nombre }]
    );
  };

  return (
    <div className="space-y-5">
      <div className={cn("grid gap-4", !organizer && "sm:grid-cols-[1fr_8rem]")}>
        <div className="space-y-1.5">
          <label htmlFor="profile-username" className={fieldLabel}>
            Nombre de usuario
          </label>
          <div className="relative">
            <AtSign size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="profile-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              {...({ autocorrect: "off" } as Record<string, string>)}
              enterKeyHint="next"
              value={username}
              onChange={(e) => onUsernameChange(e.target.value)}
              required
              minLength={2}
              maxLength={50}
              pattern="[A-Za-z0-9._\-]+"
              aria-invalid={errors.username ? true : undefined}
              aria-describedby={errors.username ? "profile-username-hint profile-username-error" : "profile-username-hint"}
              className="pl-9"
              placeholder="ana.perez"
            />
          </div>
          <p id="profile-username-hint" className={hintText}>
            Letras, números, punto, guion o guion bajo.
          </p>
          {errors.username && (
            <p id="profile-username-error" className="text-sm font-medium text-destructive">
              {errors.username}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-dorsal" className={fieldLabel}>
            Dorsal{organizer && <span className="font-normal text-muted-foreground"> (opcional)</span>}
          </label>
          <div className="relative">
            <Hash size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="profile-dorsal"
              name="dorsal"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              min={1}
              max={99}
              value={numeroCamiseta}
              onChange={(e) => onNumeroCamisetaChange(e.target.value)}
              required={!organizer}
              aria-invalid={errors.numeroCamiseta ? true : undefined}
              aria-describedby={errors.numeroCamiseta ? "profile-dorsal-error" : undefined}
              className="pl-9"
              placeholder="10"
            />
          </div>
          {!organizer && (
            <button
              type="button"
              onClick={() => onNumeroCamisetaChange(String(Math.floor(Math.random() * 99) + 1))}
              className="inline-flex min-h-8 items-center gap-1 rounded-sm text-sm font-semibold text-primary-text hover:underline"
            >
              <Shuffle size={12} aria-hidden /> Aleatorio
            </button>
          )}
          {errors.numeroCamiseta && (
            <p id="profile-dorsal-error" className="text-sm font-medium text-destructive">
              {errors.numeroCamiseta}
            </p>
          )}
        </div>
      </div>

      {!organizer && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-foreground">
            ¿De qué juegas? <span className="font-normal text-muted-foreground">(opcional)</span>
          </legend>
          <p className={hintText}>
            Toca de qué juegas, empezando por tu favorita.
          </p>

          {loadingSports ? (
            <InlineListSkeleton rows={3} />
          ) : deportes.length === 0 ? (
            <p className={hintText}>Aún no hay deportes configurados. Podrás elegir posiciones luego en tu perfil.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Deporte">
                {deportes.map((d) => {
                  const active = d.id === selectedDeporteId;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedDeporteId(d.id)}
                      className={chipClass(active)}
                    >
                      {d.nombre}
                    </button>
                  );
                })}
              </div>

              {activeSport &&
                (loadingPositions ? (
                  <InlineListSkeleton rows={4} />
                ) : posiciones.length === 0 ? (
                  <p className={hintText}>Sin posiciones para {activeSport.nombre}.</p>
                ) : (
                  <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-0.5" role="group" aria-label={`Posiciones de ${activeSport.nombre}`}>
                    {[...posiciones]
                      .sort((a, b) => a.nombre.localeCompare(b.nombre))
                      .map((pos) => {
                        const orden =
                          selectedPositions.filter((p) => p.deporteNombre === activeSport.nombre).findIndex((p) => p.id === pos.id) + 1;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            aria-pressed={orden > 0}
                            onClick={() => togglePosition(pos)}
                            className={chipClass(orden > 0)}
                          >
                            {orden > 0 && <span className="marcador">{orden}</span>}
                            {pos.nombre}
                          </button>
                        );
                      })}
                  </div>
                ))}
            </>
          )}

          {selectedPositions.some((p) => p.deporteNombre !== activeSport?.nombre) && (
            <p className={hintText}>
              También elegiste: {selectedPositions.filter((p) => p.deporteNombre !== activeSport?.nombre).map((p) => `${p.nombre} (${p.deporteNombre})`).join(", ")}.
            </p>
          )}
        </fieldset>
      )}
    </div>
  );
}
