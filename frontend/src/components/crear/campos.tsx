import type { ReactNode } from "react";
import { MapPin, Minus, Plus } from "lucide-react";
import type { Deporte } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { DeporteIcon } from "@/components/ui/page-icon";
import { cn } from "@/lib/utils";

/** Pregunta del formulario con su respuesta debajo. */
export function Pregunta({
  titulo,
  opcional,
  ayuda,
  children,
  className,
}: {
  titulo: string;
  opcional?: boolean;
  ayuda?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="text-base font-semibold">
        {titulo} {opcional && <span className="text-sm font-normal text-muted-foreground">(opcional)</span>}
      </legend>
      {ayuda && <p className="mt-0.5 text-sm text-muted-foreground">{ayuda}</p>}
      <div className="mt-2 space-y-3">{children}</div>
    </fieldset>
  );
}

/** Una de varias opciones que necesitan explicación. */
export function OpcionTarjeta({
  activa,
  titulo,
  texto,
  onClick,
}: {
  activa: boolean;
  titulo: string;
  texto: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      onClick={onClick}
      className={cn(
        "flex min-h-14 items-start gap-3 rounded-md border p-3 text-left text-sm transition-colors",
        activa ? "border-primary-text bg-primary-soft" : "border-input bg-card hover:bg-accent"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 size-[18px] shrink-0 rounded-full bg-card",
          activa ? "border-[5px] border-primary-text" : "border-2 border-input"
        )}
      />
      <span>
        <span className="block font-semibold">{titulo}</span>
        <span className="block text-muted-foreground">{texto}</span>
      </span>
    </button>
  );
}

export function OpcionesTarjeta({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2 sm:grid-cols-2", className)}>
      {children}
    </div>
  );
}

export function CampoDeporte({ deportes, valor, onChange }: { deportes: Deporte[]; valor: number | null; onChange: (id: number) => void }) {
  return (
    <Pregunta titulo="¿A qué juegan?">
      <div className="flex flex-wrap gap-2">
        {deportes.map((d) => (
          <button key={d.id} type="button" aria-pressed={valor === d.id} onClick={() => onChange(d.id)} className={chipClass(valor === d.id, "min-h-11")}>
            <DeporteIcon nombre={d.nombre} className="text-current" /> {d.nombre}
          </button>
        ))}
        {deportes.length === 0 && <Skeleton className="h-11 w-40 rounded-md" />}
      </div>
    </Pregunta>
  );
}

export function CampoLugar({ valor, onChange, sugerencias = [] }: { valor: string; onChange: (v: string) => void; sugerencias?: string[] }) {
  return (
    <Pregunta titulo="¿Dónde?" opcional>
      <div className="relative">
        <MapPin size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Lugar"
          autoComplete="off"
          maxLength={200}
          placeholder="Cancha del parque"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          className="pl-10"
        />
      </div>
      {!valor && sugerencias.length > 0 && (
        <PresetChips label="Lugares que ya usaste" options={sugerencias.slice(0, 3).map((l) => ({ id: l, label: l, onClick: () => onChange(l) }))} />
      )}
    </Pregunta>
  );
}

const CUPOS = [10, 12, 14, 22];

export function CampoPlazas({ valor, onChange, porEquipo }: { valor: number; onChange: (n: number) => void; porEquipo?: boolean }) {
  const cambiar = (n: number) => onChange(Math.min(999, Math.max(0, n)));
  return (
    <Pregunta
      titulo={porEquipo ? "¿Cuántos por equipo?" : "¿Cuántos juegan?"}
      ayuda={valor === 0 ? "Puede apuntarse quien quiera." : "Cuando se llene, el resto queda en espera."}
    >
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Una plaza menos" disabled={valor === 0} onClick={() => cambiar(valor - 1)}>
          <Minus aria-hidden />
        </Button>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label="Plazas"
          value={valor || ""}
          placeholder="Sin límite"
          onChange={(e) => cambiar(parseInt(e.target.value) || 0)}
          className="marcador w-28 text-center placeholder:font-sans placeholder:text-sm placeholder:font-normal"
        />
        <Button type="button" variant="outline" size="icon" aria-label="Una plaza más" onClick={() => cambiar(valor + 1)}>
          <Plus aria-hidden />
        </Button>
      </div>
      <PresetChips
        label="Plazas habituales"
        activeId={String(valor)}
        options={[
          ...(porEquipo ? [5, 7, 11] : CUPOS).map((n) => ({ id: String(n), label: String(n), onClick: () => onChange(n) })),
          { id: "0", label: "Sin límite", onClick: () => onChange(0) },
        ]}
      />
    </Pregunta>
  );
}

export function CampoTexto({ id, label, opcional, children }: { id: string; label: string; opcional?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        {label} {opcional && <span className="font-normal text-muted-foreground">(opcional)</span>}
      </Label>
      {children}
    </div>
  );
}

/** Botones del formulario: fijos abajo en el teléfono, siempre a mano. El error sale junto a ellos. */
export function BarraEnviar({ children, error }: { children: ReactNode; error?: string }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 md:static md:mx-0 md:border-0 md:px-0">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:px-3 max-sm:[&>*]:text-sm">{children}</div>
    </div>
  );
}
