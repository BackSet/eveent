import type { Convocatoria } from "@/types";

/** Lo que ya se sabe de un partido nuevo: lo escrito en otra forma de crearlo o lo del último partido. */
export interface DatosPartido {
  deporteId?: number;
  lugar?: string;
  cupoMaximo?: number;
  grupoId?: number | null;
  titulo?: string;
  /** Solo si ya se eligió día. */
  fechaHora?: string;
  /** Hora habitual, "HH:mm". */
  hora?: string;
}

/** Los datos del último partido que creó esta persona, para no volver a pedirlos. */
export function datosDelUltimo(partidos: Convocatoria[], usuarioId?: number): DatosPartido | null {
  const ultimo = partidos
    // Con equipos por grupo las plazas son de cada equipo: no valen para un partido normal.
    .filter((c) => c.creadoPorId === usuarioId && c.modoFormacion !== "EQUIPOS_POR_GRUPO")
    .reduce<Convocatoria | null>((a, b) => (a && a.id > b.id ? a : b), null);
  if (!ultimo) return null;
  return {
    deporteId: ultimo.deporteId,
    lugar: ultimo.lugar && ultimo.lugar !== "Por definir" ? ultimo.lugar : "",
    cupoMaximo: ultimo.cupoMaximo ?? 0,
    grupoId: ultimo.tipoInvitacion === "GRUPO" ? ultimo.grupoId : null,
    hora: ultimo.fechaHora?.slice(11, 16),
  };
}

/** Hoy a esa hora o, si ya no da tiempo, mañana. */
export function proximaVez(hora: string, dias = 0): Date {
  const [h, m] = hora.split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(h, m, 0, 0);
  return dias === 0 && d.getTime() < Date.now() + 30 * 60 * 1000 ? proximaVez(hora, 1) : d;
}
