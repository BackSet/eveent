import { useEffect, useState } from "react";
import { AtSign, Check, Hash, Shuffle, Star, X } from "lucide-react";
import api from "@/services/api";
import { logError } from "@/lib/utils";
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
const hintText = "text-xs text-muted-foreground";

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
              placeholder="messi10"
            />
          </div>
          <p id="profile-username-hint" className={hintText}>
            Letras, números, punto, guion o guion bajo.
          </p>
          {errors.username && (
            <p id="profile-username-error" className="text-xs font-medium text-destructive">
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
              className="inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Shuffle size={12} aria-hidden /> Aleatorio
            </button>
          )}
          {errors.numeroCamiseta && (
            <p id="profile-dorsal-error" className="text-xs font-medium text-destructive">
              {errors.numeroCamiseta}
            </p>
          )}
        </div>
      </div>

      {!organizer && (
        <fieldset className="space-y-3 rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium text-foreground">
            Posiciones <span className="font-normal text-muted-foreground">(opcional)</span>
          </legend>
          <p className={hintText}>
            El orden importa: la primera que marques en cada deporte será tu posición principal.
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
                      className={cn(
                        "min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-secondary"
                      )}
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
                  <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3" role="group" aria-label={`Posiciones de ${activeSport.nombre}`}>
                    {[...posiciones]
                      .sort((a, b) => a.nombre.localeCompare(b.nombre))
                      .map((pos) => {
                        const isSelected = selectedPositions.some((p) => p.id === pos.id);
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => togglePosition(pos)}
                            className={cn(
                              "flex min-h-10 items-center justify-between gap-2 rounded-md border px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                              isSelected
                                ? "border-primary bg-primary/10 font-semibold text-foreground"
                                : "border-border bg-background text-foreground hover:bg-secondary"
                            )}
                          >
                            <span className="truncate">{pos.nombre}</span>
                            {isSelected && <Check size={14} className="shrink-0 text-primary" aria-hidden />}
                          </button>
                        );
                      })}
                  </div>
                ))}
            </>
          )}

          {selectedPositions.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Posiciones elegidas">
              {selectedPositions.map((pos) => {
                const sameSport = selectedPositions.filter((p) => p.deporteNombre === pos.deporteNombre);
                const rank = sameSport.findIndex((p) => p.id === pos.id) + 1;
                return (
                  <li
                    key={pos.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border py-1 pl-3 pr-1 text-xs",
                      rank === 1 ? "border-primary/40 bg-primary/10 font-semibold" : "border-border bg-background"
                    )}
                  >
                    {rank === 1 ? <Star size={12} className="text-primary" aria-label="Principal" /> : <span>{rank}ª</span>}
                    <span>
                      {pos.nombre} · {pos.deporteNombre}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectedPositionsChange(selectedPositions.filter((p) => p.id !== pos.id))}
                      className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
                      aria-label={`Quitar ${pos.nombre}`}
                    >
                      <X size={12} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      )}
    </div>
  );
}
