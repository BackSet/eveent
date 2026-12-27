import type { MotivoCelebracion } from "@/types";
import { fechaLocal } from "@/lib/dinero";

export const MOTIVOS: Record<MotivoCelebracion, string> = {
  CUMPLEANOS: "Cumpleaños",
  CASAMIENTO: "Casamiento",
  GRADUACION: "Graduación",
  OTRO: "Otra",
};

const dos = (n: number) => String(n).padStart(2, "0");

/** Día local como "2027-01-31". */
export const aDia = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

export function sumarDias(dia: string, n: number): string {
  const d = fechaLocal(dia);
  d.setDate(d.getDate() + n);
  return aDia(d);
}

/** El sábado y el domingo que siguen a un día entre semana; vacío si ya cae en fin de semana. */
export function finDeSemanaSiguiente(dia: string): string[] {
  const semana = fechaLocal(dia).getDay();
  return semana === 0 || semana === 6 ? [] : [sumarDias(dia, 6 - semana), sumarDias(dia, 7 - semana)];
}

/** Próxima vez que cae un cumpleaños "MM-dd". El 29 de febrero se celebra el 28 si el año no es bisiesto. */
export function proximoCumpleanos(mesDia: string, hoy = new Date()): string {
  const [mes, dia] = mesDia.split("-").map(Number);
  const en = (ano: number) => {
    const ultimo = new Date(ano, mes, 0).getDate();
    return aDia(new Date(ano, mes - 1, Math.min(dia, ultimo)));
  };
  const este = en(hoy.getFullYear());
  return este >= aDia(hoy) ? este : en(hoy.getFullYear() + 1);
}
