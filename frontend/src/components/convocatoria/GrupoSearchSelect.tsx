import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Grupo } from "@/types";
import { cn } from "@/lib/utils";

interface GrupoSearchSelectProps {
  grupos: Grupo[];
  selectedIds: number[];
  onToggle: (grupoId: number) => void;
  multiple?: boolean;
  onClear?: () => void;
}

/** Con pocos grupos se ven todos; el buscador solo aparece cuando hace falta. */
const MIN_PARA_BUSCAR = 6;

/** Lista de grupos para elegir uno, o varios con `multiple`. */
export function GrupoSearchSelect({ grupos, selectedIds, onToggle, multiple = false, onClear }: GrupoSearchSelectProps) {
  const [query, setQuery] = useState("");
  const filtrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? grupos.filter((g) => g.nombre.toLowerCase().includes(q)) : grupos;
  }, [grupos, query]);

  if (grupos.length === 0) {
    return (
      <p className="callout">
        <span>
          Todavía no tienes grupos.{" "}
          <Link to="/mis-grupos" className="font-semibold text-primary-text underline underline-offset-4">
            Crear uno
          </Link>
        </span>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {grupos.length >= MIN_PARA_BUSCAR && (
        <div className="relative">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar grupo" aria-label="Buscar grupo" className="pl-10" />
        </div>
      )}
      <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-input bg-card">
        {filtrados.map((grupo) => {
          const elegido = selectedIds.includes(grupo.id);
          const personas = grupo.miembroIds?.length ?? 0;
          return (
            <li key={grupo.id}>
              <button
                type="button"
                onClick={() => onToggle(grupo.id)}
                aria-pressed={elegido}
                className={cn(
                  "flex min-h-13 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-offset-[-2px]",
                  elegido ? "bg-primary-soft" : "hover:bg-accent"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{grupo.nombre}</span>
                  <span className="block text-sm text-muted-foreground">{personas === 1 ? "1 persona" : `${personas} personas`}</span>
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "grid size-[22px] shrink-0 place-items-center border",
                    multiple ? "rounded-sm" : "rounded-full",
                    elegido ? "border-primary bg-primary text-primary-foreground" : "border-input"
                  )}
                >
                  {elegido && <Check size={16} />}
                </span>
              </button>
            </li>
          );
        })}
        {filtrados.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Ningún grupo se llama así.</li>}
      </ul>
      {multiple && selectedIds.length > 1 && onClear && (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          Quitar todos
        </Button>
      )}
    </div>
  );
}
