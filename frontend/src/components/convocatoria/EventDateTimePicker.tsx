import { useMemo } from "react";
import { CampoTexto } from "@/components/crear/campos";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { PresetChips } from "@/components/ui/preset-chips";
import {
  combineDateAndTime,
  getMinTimeForDate,
  splitDateTimeLocal,
  toLocalDateValue,
  validateIndividualEventDateTime,
} from "@/lib/convocatoriaSchedule";
import { formatDiaLargo, formatTime } from "@/lib/formatDate";

interface EventDateTimePickerProps {
  value: string;
  onChange: (fechaHora: string) => void;
}

/** Fecha y hora con atajos. Se avisa si no es válida, pero no se cambia lo que escribiste. */
export function EventDateTimePicker({ value, onChange }: EventDateTimePickerProps) {
  const now = useMemo(() => new Date(), []);
  const { date, time } = splitDateTimeLocal(value);
  const error = validateIndividualEventDateTime(value, now);

  const atajos = [0, 1, 2]
    .map((dias) => {
      const d = new Date(now);
      d.setDate(d.getDate() + dias);
      const fechaHora = combineDateAndTime(toLocalDateValue(d), "20:00");
      const dia = dias === 0 ? "Hoy" : dias === 1 ? "Mañana" : formatDiaLargo(d).split(" ")[0];
      return { id: fechaHora, label: `${dia} 20:00`, onClick: () => onChange(fechaHora) };
    })
    .filter((a) => !validateIndividualEventDateTime(a.id, now));

  return (
    <div className="space-y-3">
      <PresetChips label="Fechas habituales" options={atajos} activeId={value} />
      <div className="grid grid-cols-2 gap-3">
        <CampoTexto id="event-date" label="Día">
          <Input
            id="event-date"
            type="date"
            min={toLocalDateValue(now)}
            value={date}
            onChange={(e) => e.target.value && onChange(combineDateAndTime(e.target.value, time || "20:00"))}
            aria-invalid={!!error}
            required
          />
        </CampoTexto>
        <CampoTexto id="event-time" label="Hora">
          <Input
            id="event-time"
            type="time"
            min={getMinTimeForDate(date, now)}
            value={time}
            onChange={(e) => onChange(combineDateAndTime(date, e.target.value))}
            aria-invalid={!!error}
            required
          />
        </CampoTexto>
      </div>
      <FieldError message={error} />
      {!error && value && (
        <p className="text-sm text-muted-foreground">
          {formatDiaLargo(value)}, {formatTime(value)}
        </p>
      )}
    </div>
  );
}
