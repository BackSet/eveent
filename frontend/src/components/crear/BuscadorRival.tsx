import { useEffect, useState } from "react";
import api from "@/services/api";
import type { Rival } from "@/types";
import { Buscador } from "@/components/ui/buscador";
import { useDebounce } from "@/hooks/useDebounce";

const MIN_LETRAS = 3;

/** Busca el grupo contra el que se juega. De los ajenos solo se ve el nombre, quién los lleva y cuántos son. */
export function BuscadorRival({ excluir, onElegir }: { excluir: number[]; onElegir: (rival: Rival) => void }) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<Rival[] | null>(null);
  const q = useDebounce(texto.trim(), 300);

  useEffect(() => {
    setResultados(null);
    if (q.length < MIN_LETRAS) return;
    let cancelado = false;
    api
      .get<Rival[]>(`/api/retos/rivales?q=${encodeURIComponent(q)}`)
      .then(({ data }) => !cancelado && setResultados(data))
      .catch(() => !cancelado && setResultados([]));
    return () => {
      cancelado = true;
    };
  }, [q]);

  const visibles = resultados?.filter((r) => !excluir.includes(r.id));

  return (
    <div className="space-y-2">
      <Buscador label="Buscar el grupo rival" placeholder="Nombre del grupo rival" value={texto} onChange={setTexto} />
      {visibles && (
        <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-input bg-card">
          {visibles.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  setTexto("");
                  onElegir(r);
                }}
                className="flex min-h-13 w-full flex-col justify-center px-4 py-2 text-left hover:bg-accent focus-visible:outline-offset-[-2px]"
              >
                <span className="block max-w-full truncate font-semibold">{r.nombre}</span>
                <span className="block text-sm text-muted-foreground">
                  {r.personas === 1 ? "1 persona" : `${r.personas} personas`} · Organiza {r.organiza}
                </span>
              </button>
            </li>
          ))}
          {visibles.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Ningún grupo se llama así.</li>}
        </ul>
      )}
    </div>
  );
}
