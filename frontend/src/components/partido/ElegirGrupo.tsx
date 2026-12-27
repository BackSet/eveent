import type { Opcion } from "@/types";

/** Con qué grupo se acepta un reto. Con uno solo no se pregunta. */
export function ElegirGrupo({ grupos, valor, onChange }: { grupos: Opcion[]; valor: number; onChange: (id: number) => void }) {
  if (grupos.length < 2) return null;
  return (
    <select
      aria-label="Con qué grupo juegas"
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
      className="select-native h-11 w-full rounded-md border border-input pl-3 text-base"
    >
      {grupos.map((g) => (
        <option key={g.id} value={g.id}>
          {g.nombre}
        </option>
      ))}
    </select>
  );
}
