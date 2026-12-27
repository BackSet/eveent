import { useId, useState } from "react";
import { CampoTexto, Pregunta } from "@/components/crear/campos";
import { DuracionPicker } from "@/components/convocatoria/DuracionPicker";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import { validateHorarioDia } from "@/lib/convocatoriaSchedule";
import {
  aperturaDe,
  aperturaPara,
  coincide,
  conHoraEvento,
  MAX_DIAS_ANTES,
  textoDiasAntes,
  type Apertura,
} from "@/lib/horarioFijo";
import type { HorarioDia } from "@/types";

const ATAJOS: { id: Exclude<Apertura, "otra">; label: string }[] = [
  { id: "1h", label: "1 h antes" },
  { id: "3h", label: "3 h antes" },
  { id: "mismoDia", label: "Ese día, 9:00" },
  { id: "diaAntes", label: "Un día antes, 9:00" },
];

/** A qué hora se juega y desde cuándo puede confirmar el grupo. */
export function HorarioFijoCard({
  titulo,
  horario,
  onChange,
}: {
  titulo?: string;
  horario: HorarioDia;
  onChange: (horario: HorarioDia) => void;
}) {
  const id = useId();
  const [elegida, setElegida] = useState<Apertura>(() => aperturaDe(horario));
  // Una hora puede encajar en dos atajos; manda el que se tocó mientras siga siendo cierto.
  const apertura = coincide(horario, elegida) ? elegida : aperturaDe(horario);
  const dias = horario.diasAntes ?? 0;

  return (
    <fieldset className="space-y-5 rounded-lg border border-border bg-card p-4">
      {titulo && <legend className="contents"><span className="mb-4 block font-semibold first-letter:uppercase">{titulo}</span></legend>}
      <div className="grid gap-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <CampoTexto id={`${id}-hora`} label="Hora del partido">
          <Input
            id={`${id}-hora`}
            type="time"
            required
            value={horario.horaEvento}
            onChange={(e) => onChange(conHoraEvento(horario, e.target.value, apertura))}
            className="max-w-40"
          />
        </CampoTexto>
        <div className="grid gap-1.5">
          <p className="text-sm font-semibold leading-5">Cuánto dura</p>
          <DuracionPicker value={horario.duracionMinutos} onChange={(duracionMinutos) => onChange({ ...horario, duracionMinutos })} />
        </div>
      </div>

      <Pregunta titulo="¿Desde cuándo se puede confirmar?" ayuda="En ese momento empieza la convocatoria: el grupo ve el partido y dice si va.">
        <PresetChips
          label="Desde cuándo se puede confirmar"
          activeId={apertura}
          options={[
            ...ATAJOS.filter((a) => a.id !== "mismoDia" || horario.horaEvento > "09:00").map((a) => ({
              ...a,
              onClick: () => {
                setElegida(a.id);
                onChange({ ...horario, ...aperturaPara(a.id, horario.horaEvento) });
              },
            })),
            { id: "otra", label: "Otro momento", onClick: () => setElegida("otra") },
          ]}
        />
        {apertura === "otra" && (
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3 sm:max-w-sm">
            <CampoTexto id={`${id}-dia`} label="Día">
              <select
                id={`${id}-dia`}
                value={dias}
                onChange={(e) => onChange({ ...horario, diasAntes: Number(e.target.value) })}
                className="select-native h-11 w-full rounded-md border border-input pl-3 text-base"
              >
                {Array.from({ length: MAX_DIAS_ANTES + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {textoDiasAntes(n)}
                  </option>
                ))}
              </select>
            </CampoTexto>
            <CampoTexto id={`${id}-abre`} label="Hora">
              <Input
                id={`${id}-abre`}
                type="time"
                required
                value={horario.horaApertura}
                onChange={(e) => onChange({ ...horario, horaApertura: e.target.value })}
              />
            </CampoTexto>
          </div>
        )}
        <FieldError message={validateHorarioDia(horario)} />
      </Pregunta>
    </fieldset>
  );
}
