import type { Convocatoria, Grupo } from "@/types";
import { esPublico, plazasTotales, quienDePartido, SIN_NADIE, type QuienJuega } from "@/lib/quienJuega";

/** Lo que ya se sabe de un partido nuevo: lo escrito en otra forma de crearlo o lo del último partido. */
export interface DatosPartido {
  deporteId?: number;
  lugar?: string;
  /** Las de toda la cancha, también entre grupos. */
  cupoMaximo?: number;
  quien?: QuienJuega;
  titulo?: string;
  /** Solo si ya se eligió día. */
  fechaHora?: string;
  /** Hora habitual, "HH:mm". */
  hora?: string;
}

/** Los datos del último partido que creó esta persona, para no volver a pedirlos. */
export function datosDelUltimo(partidos: Convocatoria[], usuarioId?: number): DatosPartido | null {
  const ultimo = partidos
    .filter((c) => c.creadoPorId === usuarioId)
    .reduce<Convocatoria | null>((a, b) => (a && a.id > b.id ? a : b), null);
  if (!ultimo) return null;
  return {
    deporteId: ultimo.deporteId,
    lugar: ultimo.lugar && ultimo.lugar !== "Por definir" ? ultimo.lugar : "",
    cupoMaximo: plazasTotales(ultimo),
    quien: quienDePartido(ultimo),
    hora: ultimo.fechaHora?.slice(11, 16),
  };
}

/** Quita el grupo si quien crea el partido ya no lo organiza. */
export function conMisGrupos(quien: QuienJuega | undefined, organizo: Grupo[]): QuienJuega {
  if (!quien) return SIN_NADIE;
  return quien.grupo && !organizo.some((g) => g.id === quien.grupo!.id) ? { ...SIN_NADIE, publico: esPublico(quien) } : quien;
}

/** Hoy a esa hora o, si ya no da tiempo, mañana. */
export function proximaVez(hora: string, dias = 0): Date {
  const [h, m] = hora.split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(h, m, 0, 0);
  return dias === 0 && d.getTime() < Date.now() + 30 * 60 * 1000 ? proximaVez(hora, 1) : d;
}
