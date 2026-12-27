import type { Grupo } from "@/types";
import { GrupoSearchSelect } from "@/components/convocatoria/GrupoSearchSelect";
import { OpcionTarjeta, OpcionesTarjeta, Pregunta } from "@/components/crear/campos";

export type ModoFormacion = "BALANCEADO" | "EQUIPOS_POR_GRUPO";

interface TeamFormationFieldsProps {
  modoFormacion: string;
  onModoFormacionChange: (modo: ModoFormacion) => void;
  grupos: Grupo[];
  selectedGrupoIds: number[];
  onToggleGrupo: (grupoId: number) => void;
  onClearGrupos: () => void;
}

/**
 * Cómo se arman los equipos, igual para partidos sueltos y fijos. Con un equipo por grupo, los
 * grupos elegidos definen también quién puede entrar.
 */
export function TeamFormationFields({
  modoFormacion,
  onModoFormacionChange,
  grupos,
  selectedGrupoIds,
  onToggleGrupo,
  onClearGrupos,
}: TeamFormationFieldsProps) {
  const porGrupo = modoFormacion === "EQUIPOS_POR_GRUPO";
  return (
    <Pregunta titulo="¿Cómo se arman los equipos?">
      <OpcionesTarjeta label="Cómo se arman los equipos">
        <OpcionTarjeta
          activa={!porGrupo}
          titulo="Parejos"
          texto="Mezclamos a quienes van según sus posiciones."
          onClick={() => onModoFormacionChange("BALANCEADO")}
        />
        <OpcionTarjeta
          activa={porGrupo}
          titulo="Un equipo por grupo"
          texto="Grupo contra grupo. Solo entra quien es de esos grupos."
          onClick={() => onModoFormacionChange("EQUIPOS_POR_GRUPO")}
        />
      </OpcionesTarjeta>
      {porGrupo && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">
            Elige al menos dos grupos{selectedGrupoIds.length > 0 && ` (${selectedGrupoIds.length})`}
          </p>
          <GrupoSearchSelect
            grupos={grupos}
            selectedIds={selectedGrupoIds}
            onToggle={onToggleGrupo}
            onClear={onClearGrupos}
            multiple
          />
        </div>
      )}
    </Pregunta>
  );
}
