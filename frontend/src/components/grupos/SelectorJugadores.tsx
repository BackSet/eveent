import { useState } from "react";
import { Buscador } from "@/components/ui/buscador";
import { Checkbox } from "@/components/ui/checkbox";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { MIN_BUSQUEDA_USUARIOS, useUsuarioDirectory } from "@/hooks/useUsuarioDirectory";
import type { GrupoMiembro } from "@/types";

interface SelectorJugadoresProps {
  /** Quienes ya están, para poder mostrarlos aunque no salgan en la búsqueda. */
  actuales?: GrupoMiembro[];
  elegidos: number[];
  onChange: (ids: number[]) => void;
}

/** Buscar jugadores y marcarlos. Los elegidos se quedan arriba. */
export function SelectorJugadores({ actuales = [], elegidos, onChange }: SelectorJugadoresProps) {
  const [busqueda, setBusqueda] = useState("");
  const { resultados, searching, getUsuario, needsMoreChars } = useUsuarioDirectory(busqueda);
  const marcados = elegidos.map((id) => getUsuario(id) ?? actuales.find((m) => m.id === id)).filter((u) => u !== undefined);
  const lista = [...marcados, ...resultados.filter((u) => !elegidos.includes(u.id))];

  return (
    <div className="space-y-3">
      <Buscador label="Buscar jugadores" placeholder="Nombre o usuario" value={busqueda} onChange={setBusqueda} />
      {lista.length > 0 && (
        <ul aria-label="Jugadores" className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
          {lista.map((u) => (
            <li key={u.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent">
                <Checkbox
                  checked={elegidos.includes(u.id)}
                  onCheckedChange={(v) => onChange(v === true ? [...elegidos, u.id] : elegidos.filter((id) => id !== u.id))}
                />
                <PlayerIdentity nombre={u.nombre} username={u.username} variant="list" className="min-w-0 flex-1" />
              </label>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {needsMoreChars
          ? `Escribe al menos ${MIN_BUSQUEDA_USUARIOS} letras para buscar.`
          : searching
            ? "Buscando…"
            : resultados.length === 0 && "Nadie con ese nombre."}
      </p>
    </div>
  );
}
