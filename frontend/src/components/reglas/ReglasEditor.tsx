import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import api from "@/services/api";
import type { Regla, ReglaEditable, TipoRegla } from "@/types";
import { Pregunta } from "@/components/crear/campos";
import { ReglasLista } from "@/components/reglas/ReglasLista";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { reglaVacia, sugerenciasPara, textoRegla, type Sugerencia } from "@/lib/reglas";

const MAX_REGLAS = 20;
const MINUTOS = [5, 10, 15, 30];

const TIPOS: { value: TipoRegla; label: string; ejemplo: string }[] = [
  { value: "TRAER", label: "Trae", ejemplo: "pupillos" },
  { value: "NO_TRAER", label: "No traigas", ejemplo: "pupos" },
  { value: "OTRA", label: "Norma", ejemplo: "No se fuma en la cancha" },
];

interface ReglasEditorProps {
  reglas: ReglaEditable[];
  onChange: (reglas: ReglaEditable[]) => void;
  deporteNombre?: string;
  /** Grupo del que el partido hereda reglas: se enseñan para no repetirlas. */
  grupoId?: number | null;
}

/** Hora de llegada, qué traer y normas. Se usa en partidos, partidos fijos y grupos. */
export function ReglasEditor({ reglas, onChange, deporteNombre, grupoId }: ReglasEditorProps) {
  const [usadas, setUsadas] = useState<Regla[]>([]);
  const [heredadas, setHeredadas] = useState<Regla[]>([]);

  useEffect(() => {
    let cancelado = false;
    api.get<Regla[]>("/api/reglas/usadas").then(({ data }) => !cancelado && setUsadas(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    let cancelado = false;
    setHeredadas([]);
    if (grupoId) {
      api.get<Regla[]>(`/api/grupos/${grupoId}/reglas`).then(({ data }) => !cancelado && setHeredadas(data)).catch(() => {});
    }
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  const llegada = reglas.find((r) => r.tipo === "LLEGADA");
  const cambiar = (regla: ReglaEditable, cambios: Partial<ReglaEditable>) =>
    onChange(reglas.map((r) => (r === regla ? { ...r, ...cambios } : r)));

  function elegirMinutos(minutosAntes: number | null) {
    if (minutosAntes === null) onChange(reglas.filter((r) => r !== llegada));
    else if (llegada) cambiar(llegada, { minutosAntes });
    else onChange([{ ...reglaVacia("LLEGADA"), minutosAntes }, ...reglas]);
  }

  // La hora de llegada del partido sustituye a la del grupo.
  const delGrupo = llegada ? heredadas.filter((r) => r.tipo !== "LLEGADA") : heredadas;
  const llegadaDelGrupo = heredadas.some((r) => r.tipo === "LLEGADA");

  const clave = (r: { tipo: TipoRegla; texto?: string | null }) => `${r.tipo}:${(r.texto ?? "").trim().toLowerCase()}`;
  const puestas = new Set([...reglas, ...heredadas].map(clave));
  const deCatalogo = sugerenciasPara(deporteNombre);
  const enCatalogo = new Set(deCatalogo.flatMap((s) => s.reglas.map(clave)));
  const sugerencias: Sugerencia[] = [
    ...usadas.filter((r) => !enCatalogo.has(clave(r))).map((r) => ({ label: textoRegla(r), reglas: [{ tipo: r.tipo, texto: r.texto ?? "" }] })),
    ...deCatalogo,
  ].filter((s) => s.reglas.some((r) => !puestas.has(clave(r))));

  const lleno = reglas.length >= MAX_REGLAS;
  const minutos = llegada?.minutosAntes ?? null;
  const opcionesMinutos = minutos && !MINUTOS.includes(minutos) ? [...MINUTOS, minutos].sort((a, b) => a - b) : MINUTOS;

  return (
    <div className="space-y-6">
      {delGrupo.length > 0 && (
        <div className="rounded-md bg-muted px-4 py-3">
          <p className="text-sm font-semibold">Ya se aplican las del grupo</p>
          <ReglasLista reglas={delGrupo} />
        </div>
      )}

      <Pregunta titulo="¿Hay que llegar antes?">
        <PresetChips
          label="Antelación para llegar"
          activeId={String(minutos)}
          options={[
            { id: "null", label: llegadaDelGrupo ? "Como dice el grupo" : "No hace falta", onClick: () => elegirMinutos(null) },
            ...opcionesMinutos.map((m) => ({ id: String(m), label: `${m} min antes`, onClick: () => elegirMinutos(m) })),
          ]}
        />
        {llegada && (
          <Input
            aria-label="Por qué hay que llegar antes"
            maxLength={200}
            placeholder="¿Por qué? El dueño de la cancha no puede esperar"
            value={llegada.motivo}
            onChange={(e) => cambiar(llegada, { motivo: e.target.value })}
          />
        )}
      </Pregunta>

      <Pregunta titulo="Qué traer y normas">
        {reglas.some((r) => r !== llegada) && (
          <ul className="space-y-3">
            {reglas.map((r, i) => {
              if (r === llegada) return null;
              const tipo = TIPOS.find((t) => t.value === r.tipo)!;
              const nombre = r.texto.trim() ? textoRegla(r) : "la regla nueva";
              return (
                <li key={r.id ?? `nueva-${i}`} className="rounded-md border border-border bg-card p-2">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Tipo de regla"
                      value={r.tipo}
                      onChange={(e) => cambiar(r, { tipo: e.target.value as TipoRegla })}
                      className="select-native h-11 w-[7.75rem] shrink-0 rounded-md border border-input pl-3 text-base"
                    >
                      {TIPOS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label="Regla"
                      autoFocus={!r.id && !r.texto}
                      maxLength={200}
                      placeholder={tipo.ejemplo}
                      value={r.texto}
                      onChange={(e) => cambiar(r, { texto: e.target.value })}
                      className="min-w-0 flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ${nombre}`} onClick={() => onChange(reglas.filter((x) => x !== r))}>
                      <X aria-hidden />
                    </Button>
                  </div>
                  <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-2 px-1 text-sm">
                    <Checkbox checked={r.obligatoria} onCheckedChange={(v) => cambiar(r, { obligatoria: v === true })} />
                    Obligatorio para jugar
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {!lleno && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Añadir reglas">
            {sugerencias.slice(0, 6).map((s) => (
              <button
                key={s.label}
                type="button"
                className={chipClass(false, "max-w-full")}
                onClick={() =>
                  onChange([...reglas, ...s.reglas.filter((r) => !puestas.has(clave(r))).map((r) => reglaVacia(r.tipo, r.texto))].slice(0, MAX_REGLAS))
                }
              >
                <Plus size={16} className="shrink-0" aria-hidden /> <span className="truncate">{s.label}</span>
              </button>
            ))}
            <button type="button" className={chipClass(false, "border-dashed")} onClick={() => onChange([...reglas, reglaVacia()])}>
              <Plus size={16} aria-hidden /> Escribir otra
            </button>
          </div>
        )}
      </Pregunta>
    </div>
  );
}
