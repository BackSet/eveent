import type { Asistencia, BandoConvocatoria, Convocatoria } from "@/types";
import { APP_NAME } from "@/lib/brand";
import { formatDiaLargo, formatTime } from "@/lib/formatDate";

export interface EquipoConJugadores {
  team: BandoConvocatoria;
  players: Asistencia[];
}

export function nombreJugador(a: Asistencia): string {
  return a.usuarioNombre || a.nombreExterno || a.usuarioUsername || "Sin nombre";
}

export function posicionesDe(a: Asistencia): string[] {
  if (a.posicionesPreferidasNombres?.length) return a.posicionesPreferidasNombres;
  return a.posicionPreferidaNombre ? [a.posicionPreferidaNombre] : [];
}

/** ¿Está en ese equipo y va al partido? */
export function esDelBando(a: Asistencia, bando: BandoConvocatoria): boolean {
  return a.estado === "ASISTIRE" && (a.bandoId === bando.id || a.bandoNombre === bando.nombre);
}

/** Texto de los equipos para pegar en el chat del grupo. Los asteriscos son negrita en WhatsApp. */
export function textoAlineacion(
  conv: Convocatoria,
  equipos: EquipoConJugadores[],
  sinEquipo: Asistencia[]
): string {
  const linea = (a: Asistencia) => {
    const posicion = a.posicionAsignadaNombre ?? posicionesDe(a)[0];
    return `- ${nombreJugador(a)}${posicion ? ` (${posicion})` : ""}`;
  };
  const bloque = (titulo: string, jugadores: Asistencia[]) =>
    [`*${titulo}* (${jugadores.length})`, ...jugadores.map(linea)].join("\n");

  return [
    [
      `*${conv.titulo}*`,
      conv.fechaHora && `${formatDiaLargo(conv.fechaHora)}, ${formatTime(conv.fechaHora)}`,
      conv.lugar,
    ]
      .filter(Boolean)
      .join("\n"),
    ...equipos.map(({ team, players }) => bloque(team.nombre, players)),
    ...(sinEquipo.length > 0 ? [bloque("Sin equipo", sinEquipo)] : []),
    `Equipos hechos con ${APP_NAME}`,
  ].join("\n\n");
}
