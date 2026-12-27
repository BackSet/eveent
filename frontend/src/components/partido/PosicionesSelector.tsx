import type { PosicionesDeporte } from "@/types";
import { chipClass } from "@/components/ui/preset-chips";

interface PosicionesSelectorProps {
  posiciones: PosicionesDeporte[];
  /** Ids en orden de preferencia. */
  elegidas: number[];
  onChange: (ids: number[]) => void;
}

/** Elegir posiciones tocándolas; el número indica el orden de preferencia. */
export function PosicionesSelector({ posiciones, elegidas, onChange }: PosicionesSelectorProps) {
  return (
    <div role="group" aria-label="Posiciones, en orden de preferencia" className="flex flex-wrap gap-2">
      {posiciones.map((pos) => {
        const orden = elegidas.indexOf(pos.id) + 1;
        return (
          <button
            key={pos.id}
            type="button"
            aria-pressed={orden > 0}
            className={chipClass(orden > 0)}
            onClick={() => onChange(orden > 0 ? elegidas.filter((id) => id !== pos.id) : [...elegidas, pos.id])}
          >
            {orden > 0 && <span className="marcador">{orden}</span>}
            {pos.nombre}
          </button>
        );
      })}
    </div>
  );
}
