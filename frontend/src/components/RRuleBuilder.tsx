import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { RRULE_DAYS, parseRrule, buildRrule, SETPOS_LABELS } from "@/lib/constants";
import { validateHorarioDia } from "@/lib/convocatoriaSchedule";
import { formatDia, formatTime } from "@/lib/formatDate";
import { humanizeRRule } from "@/lib/rruleHumanizer";
import { nextOccurrences } from "@/lib/rruleOccurrences";
import type { HorarioDia } from "@/types";

interface RRuleBuilderProps {
  value: string;
  horariosPorDia: Record<string, HorarioDia>;
  onRruleChange: (rrule: string) => void;
  onHorariosChange: (horarios: Record<string, HorarioDia>) => void;
}

const FREQ_OPTIONS = [
  { value: "DAILY", label: "Todos los días" },
  { value: "WEEKLY", label: "Cada semana" },
  { value: "MONTHLY", label: "Cada mes" },
];

const DEFAULT_HORARIO: HorarioDia = { horaApertura: "08:00", horaEvento: "20:00", duracionMinutos: 90 };

const DAY_NAMES: Record<string, string> = {
  MO: "lunes", TU: "martes", WE: "miércoles", TH: "jueves", FR: "viernes", SA: "sábado", SU: "domingo",
};

export function RRuleBuilder({ value, horariosPorDia, onRruleChange, onHorariosChange }: RRuleBuilderProps) {
  const parsed = parseRrule(value || "FREQ=WEEKLY");
  const [freq, setFreq] = useState(parsed.freq);
  const [byday, setByday] = useState<string[]>(parsed.byday);
  const [monthlyMode, setMonthlyMode] = useState<"bysetpos" | "bymonthday">(
    parsed.bysetpos !== null ? "bysetpos" : "bymonthday"
  );
  const [bysetpos, setBysetpos] = useState<number>(parsed.bysetpos ?? 1);
  const [bymonthday, setBymonthday] = useState<number>(parsed.bymonthday ?? 1);
  const [monthlyDay, setMonthlyDay] = useState<string>(parsed.byday.length > 0 ? parsed.byday[0] : "MO");

  const [porDia, setPorDia] = useState(false);

  useEffect(() => {
    const p = parseRrule(value || "FREQ=WEEKLY");
    setFreq(p.freq);
    setByday(p.byday);
    setBysetpos(p.bysetpos ?? 1);
    setBymonthday(p.bymonthday ?? 1);
    setMonthlyDay(p.byday.length > 0 ? p.byday[0] : "MO");
    setMonthlyMode(p.bysetpos !== null ? "bysetpos" : "bymonthday");
  }, [value]);

  /** Un día nuevo empieza con el horario que ya se puso. */
  const horarioBase = () => horariosPorDia[byday[0]] ?? Object.values(horariosPorDia)[0] ?? DEFAULT_HORARIO;

  const emitRrule = (newFreq: string, newByday: string[], newBymonthday: number | null, newBysetpos: number | null) => {
    onRruleChange(buildRrule(newFreq, newByday, newBymonthday, newBysetpos));
  };

  const handleFreqChange = (newFreq: string) => {
    setFreq(newFreq);
    const newByday = newFreq === "WEEKLY" ? byday : [];
    setByday(newByday);

    if (newFreq === "DAILY") {
      const days = RRULE_DAYS.map(d => d.value);
      const newHorarios = { ...horariosPorDia };
      for (const d of days) {
        if (!newHorarios[d]) newHorarios[d] = { ...horarioBase() };
      }
      onHorariosChange(newHorarios);
      emitRrule(newFreq, [], null, null);
    } else if (newFreq === "WEEKLY") {
      if (byday.length === 0) {
        const today = RRULE_DAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1].value;
        setByday([today]);
        const newHorarios = { ...horariosPorDia };
        if (!newHorarios[today]) newHorarios[today] = { ...horarioBase() };
        onHorariosChange(newHorarios);
        emitRrule(newFreq, [today], null, null);
      } else {
        emitRrule(newFreq, byday, null, null);
      }
    } else if (newFreq === "MONTHLY") {
      const newHorarios = { ...horariosPorDia };
      if (!newHorarios["DEFAULT"]) newHorarios["DEFAULT"] = { ...horarioBase() };
      onHorariosChange(newHorarios);
      emitRrule(newFreq, [monthlyDay], bymonthday, monthlyMode === "bysetpos" ? bysetpos : null);
    }
  };

  const toggleDay = (day: string) => {
    const newByday = byday.includes(day) ? byday.filter(d => d !== day) : [...byday, day];
    setByday(newByday);

    const newHorarios = { ...horariosPorDia };
    if (!newByday.includes(day)) {
      delete newHorarios[day];
    } else if (!newHorarios[day]) {
      newHorarios[day] = { ...horarioBase() };
    }
    onHorariosChange(newHorarios);
    emitRrule(freq, newByday, null, null);
  };

  const updateHorario = (key: string, field: keyof HorarioDia, value: string | number) => {
    const newHorarios = { ...horariosPorDia };
    for (const dia of mismoHorario ? dayKeys : [key]) {
      newHorarios[dia] = { ...(newHorarios[dia] || DEFAULT_HORARIO), [field]: value };
    }
    onHorariosChange(newHorarios);
  };

  const handleMonthlyModeChange = (mode: "bysetpos" | "bymonthday") => {
    setMonthlyMode(mode);
    if (mode === "bysetpos") {
      emitRrule(freq, [monthlyDay], null, bysetpos);
    } else {
      emitRrule(freq, [], bymonthday, null);
    }
  };

  const getDaysForHorarios = (): string[] => {
    if (freq === "WEEKLY") return byday;
    if (freq === "DAILY") return RRULE_DAYS.map(d => d.value);
    return ["DEFAULT"];
  };

  const dayKeys = getDaysForHorarios();
  // Si todos los días van igual, el horario se pide una sola vez.
  const iguales = new Set(dayKeys.map((d) => JSON.stringify(Object.entries(horariosPorDia[d] ?? DEFAULT_HORARIO).sort()))).size <= 1;
  const mismoHorario = iguales && !porDia;
  const proximas = nextOccurrences(value, horariosPorDia, 3);

  /** Atajos habituales: fija los días y conserva el horario del primer día configurado. */
  const applyWeeklyPreset = (days: string[]) => {
    const base = horariosPorDia[dayKeys[0]] ?? DEFAULT_HORARIO;
    const newHorarios: Record<string, HorarioDia> = {};
    for (const d of days) newHorarios[d] = { ...(horariosPorDia[d] ?? base) };
    setFreq("WEEKLY");
    setByday(days);
    onHorariosChange(newHorarios);
    emitRrule("WEEKLY", days, null, null);
  };
  const todayCode = RRULE_DAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1].value;
  const sameDays = (days: string[]) =>
    freq === "WEEKLY" && byday.length === days.length && days.every((d) => byday.includes(d));
  const presets = [
    { id: "hoy", days: [todayCode], label: `Cada ${DAY_NAMES[todayCode] ?? "semana"}` },
    { id: "mj", days: ["TU", "TH"], label: "Martes y jueves" },
    { id: "lmv", days: ["MO", "WE", "FR"], label: "Lunes, miércoles y viernes" },
    { id: "finde", days: ["SA", "SU"], label: "Fines de semana" },
  ];

  const copyFirstScheduleToAll = () => {
    if (dayKeys.length < 2) return;
    const source = horariosPorDia[dayKeys[0]] || DEFAULT_HORARIO;
    const newHorarios = { ...horariosPorDia };
    for (const key of dayKeys) {
      newHorarios[key] = { ...source };
    }
    setPorDia(false);
    onHorariosChange(newHorarios);
  };

  const opcionesDia = dayKeys.length;

  return (
    <div className="space-y-4">
      <PresetChips
        label="Días habituales"
        options={presets.map((p) => ({ id: p.id, label: p.label, onClick: () => applyWeeklyPreset(p.days) }))}
        activeId={presets.find((p) => sameDays(p.days))?.id}
      />
      <PresetChips
        label="Frecuencia"
        activeId={freq}
        options={FREQ_OPTIONS.map((o) => ({ id: o.value, label: o.label, onClick: () => handleFreqChange(o.value) }))}
      />

      {freq === "WEEKLY" && (
        <div role="group" aria-label="Días de la semana" className="grid grid-cols-7 gap-1 sm:flex sm:gap-2">
          {RRULE_DAYS.map((day) => (
            <button
              key={day.value}
              type="button"
              aria-pressed={byday.includes(day.value)}
              aria-label={DAY_NAMES[day.value]}
              onClick={() => toggleDay(day.value)}
              className={chipClass(byday.includes(day.value), "min-h-11 px-0 sm:w-13")}
            >
              {day.label}
            </button>
          ))}
        </div>
      )}

      {freq === "MONTHLY" && (
        <div className="space-y-3">
          <PresetChips
            label="Qué día del mes"
            activeId={monthlyMode}
            options={[
              { id: "bymonthday", label: "Un número de día", onClick: () => handleMonthlyModeChange("bymonthday") },
              { id: "bysetpos", label: "Un día de la semana", onClick: () => handleMonthlyModeChange("bysetpos") },
            ]}
          />
          {monthlyMode === "bysetpos" ? (
            <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
              <select
                aria-label="Cuál del mes"
                value={bysetpos}
                onChange={(e) => { const n = Number(e.target.value); setBysetpos(n); emitRrule(freq, [monthlyDay], null, n); }}
                className="select-native h-11 rounded-md border border-input pl-3"
              >
                {[1, 2, 3, 4, -1].map((n) => <option key={n} value={n}>{SETPOS_LABELS[n]}</option>)}
              </select>
              <select
                aria-label="Día de la semana"
                value={monthlyDay}
                onChange={(e) => { setMonthlyDay(e.target.value); emitRrule(freq, [e.target.value], null, bysetpos); }}
                className="select-native h-11 rounded-md border border-input pl-3"
              >
                {RRULE_DAYS.map((d) => <option key={d.value} value={d.value}>{DAY_NAMES[d.value]}</option>)}
              </select>
            </div>
          ) : (
            <label className="flex items-center gap-2 text-sm">
              Día
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={bymonthday}
                onChange={(e) => { const v = Math.min(31, parseInt(e.target.value) || 1); setBymonthday(v); emitRrule(freq, [], v, null); }}
                className="w-20"
              />
              de cada mes
            </label>
          )}
        </div>
      )}

      {opcionesDia > 0 && (
        <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
          {(mismoHorario ? dayKeys.slice(0, 1) : dayKeys).map((dayKey) => {
            const h = horariosPorDia[dayKey] || DEFAULT_HORARIO;
            const nombre = mismoHorario && dayKeys.length > 1 ? "Todos esos días" : DAY_NAMES[dayKey];
            return (
              <fieldset key={dayKey} className="py-4">
                <legend className="contents">
                  <span className="mb-2 block text-sm font-semibold first-letter:uppercase">{nombre ?? "Cada partido"}</span>
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>label]:min-w-0">
                  <label className="grid gap-1 text-sm text-muted-foreground">
                    Empieza
                    <Input type="time" value={h.horaEvento} onChange={(e) => updateHorario(dayKey, "horaEvento", e.target.value)} />
                  </label>
                  <label className="grid gap-1 text-sm text-muted-foreground">
                    Dura (min)
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={15}
                      value={h.duracionMinutos}
                      onChange={(e) => updateHorario(dayKey, "duracionMinutos", parseInt(e.target.value, 10) || 60)}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-muted-foreground">
                    Se abre
                    <Input type="time" value={h.horaApertura} onChange={(e) => updateHorario(dayKey, "horaApertura", e.target.value)} />
                  </label>
                </div>
                <FieldError message={validateHorarioDia(h)} />
              </fieldset>
            );
          })}
        </div>
      )}
      {opcionesDia > 1 && (
        <Button type="button" variant="outline" size="sm" onClick={mismoHorario ? () => setPorDia(true) : copyFirstScheduleToAll}>
          {mismoHorario ? "Un horario distinto cada día" : "Usar el mismo horario todos los días"}
        </Button>
      )}

      {proximas.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{humanizeRRule(value)}.</span> Próximos:{" "}
          {proximas.map((d) => `${formatDia(d)}, ${formatTime(d)}`).join("; ")}.
        </p>
      ) : (
        <FieldError message="Elige al menos un día." />
      )}
    </div>
  );
}
