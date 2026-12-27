import type { Grupo } from "@/types";
import { GrupoSearchSelect } from "@/components/convocatoria/GrupoSearchSelect";
import { Pregunta } from "@/components/crear/campos";
import { PresetChips } from "@/components/ui/preset-chips";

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
      <PresetChips
        label="Cómo se arman los equipos"
        activeId={porGrupo ? "EQUIPOS_POR_GRUPO" : "BALANCEADO"}
        options={[
          { id: "BALANCEADO", label: "Parejos", onClick: () => onModoFormacionChange("BALANCEADO") },
          { id: "EQUIPOS_POR_GRUPO", label: "Un equipo por grupo", onClick: () => onModoFormacionChange("EQUIPOS_POR_GRUPO") },
        ]}
      />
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
