import type { HorarioDia } from "@/types";
import { parseRrule } from "@/lib/constants";

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function matches(date: Date, freq: string, byday: string[], bymonthday: number | null, bysetpos: number | null): boolean {
  const code = DAY_CODES[date.getDay()];
  if (freq === "DAILY") return true;
  if (freq === "WEEKLY") return byday.includes(code);
  if (freq === "MONTHLY") {
    if (bysetpos !== null) {
      if (!byday.includes(code)) return false;
      const nth = Math.floor((date.getDate() - 1) / 7) + 1;
      if (bysetpos > 0) return nth === bysetpos;
      const next = new Date(date);
      next.setDate(date.getDate() + 7);
      return next.getMonth() !== date.getMonth(); // último del mes
    }
    return date.getDate() === (bymonthday ?? 1);
  }
  return false;
}

/** Próximas fechas de partido que generará una regla (cálculo local, aproximado al del servidor). */
export function nextOccurrences(
  rrule: string,
  horarios: Record<string, HorarioDia>,
  count = 5,
  from: Date = new Date()
): Date[] {
  const { freq, byday, bymonthday, bysetpos } = parseRrule(rrule || "FREQ=WEEKLY");
  const result: Date[] = [];
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < 400 && result.length < count; i++) {
    if (matches(day, freq, byday, bymonthday, bysetpos)) {
      const code = DAY_CODES[day.getDay()];
      const horario = horarios[code] ?? horarios.DEFAULT;
      const [h, m] = (horario?.horaEvento ?? "20:00").split(":").map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0);
      if (at > from) result.push(at);
    }
    day.setDate(day.getDate() + 1);
  }
  return result;
}
