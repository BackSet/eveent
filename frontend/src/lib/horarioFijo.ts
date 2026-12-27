import type { HorarioDia } from "@/types";

/** Cuándo se abren las confirmaciones respecto al partido. */
export type Apertura = "1h" | "3h" | "mismoDia" | "diaAntes" | "otra";

/** El servidor crea los partidos hasta con esta antelación. */
export const MAX_DIAS_ANTES = 7;

const HORA_HABITUAL = "09:00";

const enMinutos = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
};

const enHora = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

type Abre = Pick<HorarioDia, "horaApertura" | "diasAntes">;

/** Hora de apertura para cada atajo. Restar horas a un partido de madrugada lleva al día anterior. */
export function aperturaPara(id: Exclude<Apertura, "otra">, horaEvento: string): Abre {
  if (id === "mismoDia") return { horaApertura: HORA_HABITUAL, diasAntes: 0 };
  if (id === "diaAntes") return { horaApertura: HORA_HABITUAL, diasAntes: 1 };
  const minutos = enMinutos(horaEvento) - (id === "1h" ? 60 : 180);
  return minutos < 0 ? { horaApertura: enHora(minutos + 1440), diasAntes: 1 } : { horaApertura: enHora(minutos), diasAntes: 0 };
}

/** Qué atajo describe un horario ya guardado. */
export function aperturaDe(h: HorarioDia): Apertura {
  const opciones = ["mismoDia", "diaAntes", "1h", "3h"] as const;
  return opciones.find((id) => coincide(h, id)) ?? "otra";
}

export function coincide(h: HorarioDia, id: Apertura): boolean {
  if (id === "otra") return true;
  const { horaApertura, diasAntes } = aperturaPara(id, h.horaEvento);
  return h.horaApertura === horaApertura && (h.diasAntes ?? 0) === diasAntes;
}

/** Horario de partida: se abre a las 9:00 de ese día, o del anterior si el partido es temprano. */
export function horarioInicial(horaEvento = "20:00"): HorarioDia {
  return { horaEvento, duracionMinutos: 90, ...aperturaPara(horaEvento > HORA_HABITUAL ? "mismoDia" : "diaAntes", horaEvento) };
}

/** Si se cambia la hora del partido, "1 h antes" sigue siendo 1 h antes. */
export function conHoraEvento(h: HorarioDia, horaEvento: string, apertura: Apertura): HorarioDia {
  const relativa = apertura === "1h" || apertura === "3h";
  return { ...h, horaEvento, ...(relativa && horaEvento ? aperturaPara(apertura, horaEvento) : {}) };
}

/** Momento en que se abren las confirmaciones de un partido concreto. */
export function fechaApertura(partido: Date, h: HorarioDia): Date {
  const [hora, minuto] = h.horaApertura.split(":").map(Number);
  return new Date(partido.getFullYear(), partido.getMonth(), partido.getDate() - (h.diasAntes ?? 0), hora || 0, minuto || 0);
}

export function textoDiasAntes(dias: number): string {
  if (dias === 0) return "El mismo día";
  if (dias === 1) return "El día anterior";
  if (dias === 7) return "Una semana antes";
  return `${dias} días antes`;
}

/** "9:00", como en el resto de la app. */
export const horaCorta = (hora: string) => hora.slice(0, 5).replace(/^0(?=\d)/, "");

/** "1 h antes", "las 9:00 del mismo día"… para completar "Se puede confirmar desde". */
export function textoApertura(h: HorarioDia): string {
  const id = aperturaDe(h);
  if (id === "1h" || id === "3h") return id === "1h" ? "1 h antes" : "3 h antes";
  const hora = horaCorta(h.horaApertura);
  const articulo = hora.startsWith("1:") ? "la" : "las";
  const dias = h.diasAntes ?? 0;
  if (dias <= 1) return `${articulo} ${hora} del ${dias === 0 ? "mismo día" : "día anterior"}`;
  return `${articulo} ${hora}, ${textoDiasAntes(dias).toLowerCase()}`;
}

/** Horas entre que se abren las confirmaciones y empieza el partido. */
export function horasAbierto(h: HorarioDia): number {
  return (enMinutos(h.horaEvento) - enMinutos(h.horaApertura)) / 60 + (h.diasAntes ?? 0) * 24;
}

/** "1 h 30" */
export function textoDuracion(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const resto = minutos % 60;
  return `${Math.floor(minutos / 60)} h${resto ? ` ${resto}` : ""}`;
}
