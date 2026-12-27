import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import { toDateTimeLocalValue } from "@/lib/dateUtils";
import { formatDateTime } from "@/lib/formatDate";
import { validateInscripcionDeadline } from "@/lib/formValidation";

interface InscripcionDeadlinePickerProps {
  value: string;
  onChange: (value: string) => void;
  fechaEvento: string;
}

const ANTELACIONES = [
  { horas: 1, label: "1 h antes" },
  { horas: 3, label: "3 h antes" },
  { horas: 24, label: "1 día antes" },
];

/** Hasta cuándo se puede confirmar. */
export function InscripcionDeadlinePicker({ value, onChange, fechaEvento }: InscripcionDeadlinePickerProps) {
  const [manual, setManual] = useState(false);
  const evento = new Date(fechaEvento);
  const hayEvento = !Number.isNaN(evento.getTime());
  const error = value && fechaEvento ? validateInscripcionDeadline(value, fechaEvento) : null;

  const opciones = ANTELACIONES.map(({ horas, label }) => ({
    id: hayEvento ? toDateTimeLocalValue(new Date(evento.getTime() - horas * 3_600_000)) : label,
    label,
  }));
  const coincide = opciones.some((o) => o.id === value);
  const otra = manual || (!!value && !coincide);

  return (
    <div className="space-y-3">
      <PresetChips
        label="Cierre de confirmaciones"
        activeId={otra ? "otra" : value || "nunca"}
        options={[
          { id: "nunca", label: "Hasta que empiece", onClick: () => { setManual(false); onChange(""); } },
          ...(hayEvento ? opciones.map((o) => ({ ...o, onClick: () => { setManual(false); onChange(o.id); } })) : []),
          { id: "otra", label: "Otra fecha", onClick: () => { setManual(true); if (!value && hayEvento) onChange(opciones[1].id); } },
        ]}
      />
      {otra && (
        <Input
          type="datetime-local"
          aria-label="Fecha y hora de cierre"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          className="sm:max-w-xs"
        />
      )}
      <FieldError message={error} />
      {!error && value && (
        <p className="text-sm text-muted-foreground">
          Se puede confirmar hasta: {formatDateTime(value)}. Después solo se puede avisar que no se va.
        </p>
      )}
    </div>
  );
}
