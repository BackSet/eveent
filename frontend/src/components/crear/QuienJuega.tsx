import { X } from "lucide-react";
import type { Grupo } from "@/types";
import { BuscadorRival } from "@/components/crear/BuscadorRival";
import { SelectorPersonas } from "@/components/crear/SelectorPersonas";
import { Pregunta } from "@/components/crear/campos";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { esEntreGrupos, esPublico, type QuienJuega } from "@/lib/quienJuega";

/** El grupo de quien crea el partido. */
export function CampoGrupo({
  titulo,
  valor,
  grupos,
  vacio,
  disabled,
  onChange,
}: {
  titulo: string;
  valor: QuienJuega["grupo"];
  grupos: Grupo[];
  /** Texto de la opción sin grupo. */
  vacio: string;
  disabled?: boolean;
  onChange: (grupo: QuienJuega["grupo"]) => void;
}) {
  // Al editar puede ser un grupo que ya no organiza quien edita.
  const opciones = valor && !grupos.some((g) => g.id === valor.id) ? [valor, ...grupos] : grupos;
  if (opciones.length === 0) return null;
  return (
    <Pregunta titulo={titulo}>
      <select
        aria-label={titulo}
        value={valor?.id ?? ""}
        disabled={disabled}
        onChange={(e) => {
          const g = opciones.find((o) => o.id === Number(e.target.value));
          onChange(g ? { id: g.id, nombre: g.nombre } : null);
        }}
        className="select-native h-11 w-full rounded-md border border-input pl-3 text-base disabled:opacity-60"
      >
        <option value="">{vacio}</option>
        {opciones.map((g) => (
          <option key={g.id} value={g.id}>
            {g.nombre}
          </option>
        ))}
      </select>
    </Pregunta>
  );
}

function quienEntra(q: QuienJuega): string {
  if (esPublico(q)) {
    if (!q.grupo) return "Lo ve y se apunta cualquiera.";
    return esEntreGrupos(q)
      ? "Se apunta cualquiera, pero cada grupo tiene prioridad en su equipo."
      : `Se apunta cualquiera, pero si se llena tienen prioridad los de ${q.grupo.nombre}.`;
  }
  if (!q.grupo) return "Solo entra quien reciba tu invitación.";
  return esEntreGrupos(q) ? "Solo entran los grupos que juegan y quien reciba el enlace." : `Solo entran los de ${q.grupo.nombre} y quien reciba el enlace.`;
}

interface CampoQuienJuegaProps {
  valor: QuienJuega;
  /** Los que organiza quien crea el partido. */
  grupos: Grupo[];
  onChange: (valor: QuienJuega) => void;
  /** Partido que ya existe: el grupo que lo organiza no se cambia y la gente se invita desde el partido. */
  editando?: boolean;
  seRepite?: boolean;
}

/** De qué grupo es el partido, contra quién juega y si es público o privado. */
export function CampoQuienJuega({ valor, grupos, onChange, editando, seRepite }: CampoQuienJuegaProps) {
  const cambiar = (cambios: Partial<QuienJuega>) => onChange({ ...valor, ...cambios });
  const publico = esPublico(valor);
  const entreGrupos = esEntreGrupos(valor);

  return (
    <>
      <CampoGrupo
        titulo="¿Qué grupo juega?"
        valor={valor.grupo}
        grupos={grupos}
        vacio="Sin grupo"
        disabled={editando && entreGrupos}
        onChange={(grupo) => cambiar({ grupo, rivales: valor.rivales.filter((r) => r.id !== grupo?.id) })}
      />

      {valor.grupo && (
        <Pregunta titulo="¿Contra quién?">
          <PresetChips
            label="Contra quién"
            activeId={valor.contraOtro ? "otro" : "nosotros"}
            options={[
              { id: "nosotros", label: "Entre nosotros", onClick: () => cambiar({ contraOtro: false }) },
              { id: "otro", label: "Otro grupo", onClick: () => cambiar({ contraOtro: true }) },
            ]}
          />
          {entreGrupos && valor.rivales.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Rival">
              {valor.rivales.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => cambiar({ rivales: valor.rivales.filter((x) => x.id !== r.id) })}
                    aria-label={`Quitar a ${r.nombre}`}
                    className={chipClass(false, "min-h-11 max-w-full bg-primary-soft")}
                  >
                    <span className="truncate">{r.nombre}</span> <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {entreGrupos && valor.rivales.length === 0 && (
            <BuscadorRival excluir={[valor.grupo.id]} onElegir={(r) => cambiar({ rivales: [{ id: r.id, nombre: r.nombre }] })} />
          )}
          {entreGrupos && (
            <p className="text-sm text-muted-foreground">
              {valor.rivales.length > 0
                ? seRepite ? "Tienen que aceptar la primera vez." : "Tienen que aceptar para jugar."
                : publico
                  ? "Si lo dejas vacío, puede aceptar cualquier grupo."
                  : "Si lo dejas vacío, le mandas el enlace al rival."}
            </p>
          )}
        </Pregunta>
      )}

      <Pregunta titulo="¿Quién puede ir?">
        <PresetChips
          label="Quién puede ir"
          activeId={publico ? "publico" : "privado"}
          options={[
            { id: "publico", label: "Público", onClick: () => cambiar({ publico: true }) },
            { id: "privado", label: "Privado", onClick: () => cambiar({ publico: false }) },
          ]}
        />
        <p className="text-sm text-muted-foreground">{quienEntra(valor)}</p>
        {!publico && !valor.grupo && (!editando || seRepite) && (
          <SelectorPersonas elegidas={valor.invitados} onChange={(invitados) => cambiar({ invitados })} />
        )}
      </Pregunta>
    </>
  );
}
