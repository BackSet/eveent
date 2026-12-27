import { useState } from "react";
import { Check, X } from "lucide-react";
import type { Opcion } from "@/types";
import { Buscador } from "@/components/ui/buscador";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { chipClass } from "@/components/ui/preset-chips";
import { MIN_BUSQUEDA_USUARIOS, useUsuarioDirectory } from "@/hooks/useUsuarioDirectory";
import { cn } from "@/lib/utils";

/** Elegir a gente que ya tiene cuenta. La lista solo sale al buscar. */
export function SelectorPersonas({ elegidas, onChange }: { elegidas: Opcion[]; onChange: (personas: Opcion[]) => void }) {
  const [texto, setTexto] = useState("");
  const { resultados, searching } = useUsuarioDirectory(texto);
  const alternar = (p: Opcion) =>
    onChange(elegidas.some((e) => e.id === p.id) ? elegidas.filter((e) => e.id !== p.id) : [...elegidas, { id: p.id, nombre: p.nombre }]);

  return (
    <div className="space-y-2">
      {elegidas.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Personas elegidas">
          {elegidas.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => alternar(p)} aria-label={`Quitar a ${p.nombre}`} className={chipClass(true)}>
                {p.nombre} <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Buscador label="Buscar personas" placeholder="Nombre o usuario (opcional)" value={texto} onChange={setTexto} />
      {texto.trim().length >= MIN_BUSQUEDA_USUARIOS && (
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-input bg-card">
          {resultados.map((u) => {
            const elegida = elegidas.some((e) => e.id === u.id);
            return (
              <li key={u.id}>
                <button
                  type="button"
                  aria-pressed={elegida}
                  onClick={() => alternar(u)}
                  className={cn(
                    "flex min-h-13 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-offset-[-2px]",
                    elegida ? "bg-primary-soft" : "hover:bg-accent"
                  )}
                >
                  <PlayerIdentity nombre={u.nombre} username={u.username} variant="list" className="flex-1" />
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-[22px] shrink-0 place-items-center rounded-sm border",
                      elegida ? "border-primary bg-primary text-primary-foreground" : "border-input"
                    )}
                  >
                    {elegida && <Check size={16} />}
                  </span>
                </button>
              </li>
            );
          })}
          {resultados.length === 0 && (
            <li className="px-4 py-3 text-sm text-muted-foreground">{searching ? "Buscando…" : "No encontramos a nadie con ese nombre."}</li>
          )}
        </ul>
      )}
    </div>
  );
}
