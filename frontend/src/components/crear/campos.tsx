import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import type { Deporte } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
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

export function CampoDeporte({ deportes, valor, onChange }: { deportes: Deporte[]; valor: number | null; onChange: (id: number) => void }) {
  return (
    <Pregunta titulo="¿A qué juegan?">
      <div className="flex flex-wrap gap-2">
        {deportes.map((d) => (
          <button key={d.id} type="button" aria-pressed={valor === d.id} onClick={() => onChange(d.id)} className={chipClass(valor === d.id, "min-h-11")}>
            {d.nombre}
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
      <Input
        aria-label="Lugar"
        autoComplete="off"
        maxLength={200}
        placeholder="Cancha del parque"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
      {!valor && sugerencias.length > 0 && (
        <PresetChips label="Lugares que ya usaste" options={sugerencias.slice(0, 3).map((l) => ({ id: l, label: l, onClick: () => onChange(l) }))} />
      )}
    </Pregunta>
  );
}

export function CampoPlazas({ valor, onChange, equipos = 1 }: { valor: number; onChange: (n: number) => void; equipos?: number }) {
  const cambiar = (n: number) => onChange(Math.min(999, Math.max(0, n)));
  const habitual = 5 * Math.max(2, equipos);
  const porEquipo = Math.floor(valor / equipos);
  return (
    <Pregunta titulo="¿Cuántos juegan?">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label={equipos > 1 ? "Una plaza menos por grupo" : "Una plaza menos"} disabled={valor === 0} onClick={() => cambiar(valor - (valor % equipos || equipos))}>
          <Minus aria-hidden />
        </Button>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label="Plazas"
          value={valor || ""}
          placeholder="–"
          onChange={(e) => cambiar(parseInt(e.target.value) || 0)}
          className="marcador w-20 text-center"
        />
        <Button type="button" variant="outline" size="icon" aria-label={equipos > 1 ? "Una plaza más por grupo" : "Una plaza más"} onClick={() => cambiar(valor === 0 ? habitual : (porEquipo + 1) * equipos)}>
          <Plus aria-hidden />
        </Button>
        <button
          type="button"
          aria-pressed={valor === 0}
          onClick={() => onChange(valor === 0 ? habitual : 0)}
          className={chipClass(valor === 0, "min-h-11")}
        >
          Sin límite
        </button>
      </div>
      {equipos > 1 && valor > 0 && (
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{Math.max(1, porEquipo)} por grupo</span>
          {valor % equipos > 0 && porEquipo > 0 && `. Con ${valor} no quedan parejos.`}
        </p>
      )}
    </Pregunta>
  );
}

export function CampoTexto({ id, label, opcional, children }: { id: string; label: string; opcional?: boolean; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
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
