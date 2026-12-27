import type { Aviso, Regla, ReglaEditable, TipoRegla } from "@/types";
import { formatTime } from "@/lib/formatDate";

/** «Pupillos» → «pupillos» para ir dentro de una frase; las siglas se quedan igual. */
function enFrase(texto: string): string {
  return /^\p{Lu}\p{Lu}/u.test(texto) ? texto : texto.charAt(0).toLowerCase() + texto.slice(1);
}

export function textoRegla(r: Pick<Regla, "tipo" | "texto" | "minutosAntes">): string {
  if (r.tipo === "LLEGADA") return r.minutosAntes === 1 ? "Llega 1 minuto antes" : `Llega ${r.minutosAntes} minutos antes`;
  if (r.tipo === "TRAER") return `Trae ${enFrase(r.texto ?? "")}`;
  if (r.tipo === "NO_TRAER") return `No traigas ${enFrase(r.texto ?? "")}`;
  return r.texto ?? "";
}

/** A qué hora hay que estar: la del partido menos la antelación pedida. */
export function horaLlegada(fechaHora?: string | null, minutosAntes?: number | null): string | null {
  if (!fechaHora || !minutosAntes) return null;
  return formatTime(new Date(new Date(fechaHora).getTime() - minutosAntes * 60_000));
}

/** Reglas y avisos como texto, para el calendario o un chat. */
export function resumenTexto(info: { reglas: Regla[]; avisos: Aviso[] }, fechaHora?: string | null): string {
  const reglas = info.reglas.map((r) => {
    const hora = r.tipo === "LLEGADA" ? horaLlegada(fechaHora, r.minutosAntes) : null;
    const extra = [hora && `a las ${hora}`, r.obligatoria && "obligatorio"].filter(Boolean).join(", ");
    return `- ${textoRegla(r)}${extra ? ` (${extra})` : ""}${r.motivo ? `. ${r.motivo}` : ""}`;
  });
  return [...info.avisos.map((a) => a.texto), reglas.length > 0 && ["Reglas:", ...reglas].join("\n")].filter(Boolean).join("\n\n");
}

export function reglaVacia(tipo: TipoRegla = "TRAER", texto = ""): ReglaEditable {
  return { tipo, texto, motivo: "", minutosAntes: null, obligatoria: false };
}

export function aEditable(r: Regla): ReglaEditable {
  return {
    id: r.id,
    tipo: r.tipo,
    texto: r.texto ?? "",
    motivo: r.motivo ?? "",
    minutosAntes: r.minutosAntes ?? null,
    obligatoria: r.obligatoria,
  };
}

/** Lo que se envía al guardar: sin las filas que se quedaron en blanco. */
export function reglasParaGuardar(reglas: ReglaEditable[]): ReglaEditable[] {
  return reglas.filter((r) => r.tipo === "LLEGADA" || r.texto.trim());
}

export interface Sugerencia {
  label: string;
  reglas: { tipo: TipoRegla; texto: string }[];
}

const GENERALES: Sugerencia[] = [
  { label: "Peto claro y oscuro", reglas: [{ tipo: "TRAER", texto: "peto claro y oscuro" }] },
  { label: "Pagar antes de jugar", reglas: [{ tipo: "OTRA", texto: "Paga tu parte antes de jugar" }] },
  { label: "Avisar si no vas", reglas: [{ tipo: "OTRA", texto: "Avisa con tiempo si no puedes ir" }] },
];

export function sugerenciasPara(deporteNombre?: string | null): Sugerencia[] {
  const nombre = (deporteNombre ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // Sin deporte (las reglas de un grupo) también se ofrece el calzado de fútbol.
  if (nombre && !/futbol|soccer|futsal/.test(nombre)) return GENERALES;
  return [
    {
      label: "Pupillos, no pupos",
      reglas: [
        { tipo: "TRAER", texto: "pupillos" },
        { tipo: "NO_TRAER", texto: "pupos" },
      ],
    },
    { label: "Canilleras", reglas: [{ tipo: "TRAER", texto: "canilleras" }] },
    ...GENERALES,
  ];
}

export const AVISOS_HABITUALES: { label: string; texto: string }[] = [
  { label: "El dueño no espera", texto: "Sé puntual: el dueño de la cancha reservó la hora y dijo que no puede esperar." },
  { label: "Trae efectivo", texto: "Trae efectivo para pagar la cancha." },
  { label: "Empezamos más tarde", texto: "Vamos con retraso: empezamos un poco más tarde." },
];
